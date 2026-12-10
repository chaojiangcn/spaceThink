'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Canvas from '@/features/workspace/Canvas';
import Landing from '@/features/landing/Landing';
import SettingsModal from '@/features/settings/SettingsModal';
import { db } from '@/lib/db';
import { DEFAULT_TITLE, uid, type Conversation, type Message } from '@/types';
import { buildContext } from '@/lib/context';
import { DEFAULT_CONFIG, isConfigured, loadConfig, saveConfig, streamChat, type LLMConfig } from '@/lib/llm';

const ROOT_KEY = 'spaceLearn.rootId';

export default function App() {
  const [config, setConfig] = useState<LLMConfig>(() => DEFAULT_CONFIG);
  const [roots, setRoots] = useState<Conversation[]>([]);
  const [rootId, setRootId] = useState<string | null>(null);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Record<string, Message[]>>({});
  const [streamingIds, setStreamingIds] = useState<Record<string, boolean>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [landingVisible, setLandingVisible] = useState(true);
  const [landingLeaving, setLandingLeaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [seed, setSeed] = useState<{ id: string; text: string } | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const sendTimer = useRef<number | null>(null);

  const refreshRoots = useCallback(async () => {
    const all = await db.conversations.toArray();
    const list = all.filter((c) => c.parentId === null).sort((a, b) => b.createdAt - a.createdAt);
    setRoots(list);
    return list;
  }, []);

  const loadTree = useCallback(async (rid: string) => {
    const list = await db.conversations.where('rootId').equals(rid).toArray();
    list.sort((a, b) => a.createdAt - b.createdAt);
    const messagesByConv: Record<string, Message[]> = {};
    for (const c of list) {
      messagesByConv[c.id] = await db.messages.where('convId').equals(c.id).sortBy('createdAt');
    }
    setConvs(list);
    setMsgs(messagesByConv);
    setActiveId(rid);
    return list;
  }, []);

  useEffect(() => {
    setConfig(loadConfig());
  }, []);

  useEffect(() => {
    (async () => {
      const list = await refreshRoots();
      if (!list.length) return;
      const saved = localStorage.getItem(ROOT_KEY);
      const rid = list.find((r) => r.id === saved)?.id ?? list[0].id;
      setRootId(rid);
    })();
  }, [refreshRoots]);

  useEffect(() => {
    if (roots.length > 0) setLandingVisible(false);
  }, [roots.length]);

  useEffect(() => {
    if (!rootId) return;
    localStorage.setItem(ROOT_KEY, rootId);
    loadTree(rootId);
  }, [rootId, loadTree]);

  const setTitleIfDefault = async (convId: string, text: string) => {
    const conv = await db.conversations.get(convId);
    if (!conv || conv.title !== DEFAULT_TITLE) return;
    const title = text.replace(/\s+/g, ' ').trim().slice(0, 26) || DEFAULT_TITLE;
    await db.conversations.update(convId, { title, updatedAt: Date.now() });
    setConvs((prev) => prev.map((c) => (c.id === convId ? { ...c, title } : c)));
    if (conv.parentId === null) refreshRoots();
  };

  const send = useCallback(
    async (convId: string, text: string) => {
      if (!isConfigured(config)) {
        setSettingsOpen(true);
        return;
      }
      const userMsg: Message = { id: uid(), convId, role: 'user', content: text, createdAt: Date.now() };
      await db.messages.add(userMsg);
      setMsgs((prev) => ({ ...prev, [convId]: [...(prev[convId] ?? []), userMsg] }));
      await setTitleIfDefault(convId, text);

      const conv = await db.conversations.get(convId);
      if (!conv) return;

      const ctx = await buildContext(conv);
      const phId = `tmp-${convId}`;
      const ph: Message = { id: phId, convId, role: 'assistant', content: '', createdAt: Date.now() + 1 };
      setMsgs((prev) => ({ ...prev, [convId]: [...(prev[convId] ?? []), ph] }));
      setStreamingIds((prev) => ({ ...prev, [convId]: true }));

      let acc = '';
      try {
        await streamChat(config, ctx, (delta) => {
          acc += delta;
          setMsgs((prev) => ({
            ...prev,
            [convId]: (prev[convId] ?? []).map((m) => (m.id === phId ? { ...m, content: acc } : m)),
          }));
        });
        const final: Message = { ...ph, id: uid(), content: acc, createdAt: Date.now() };
        await db.messages.add(final);
        await db.conversations.update(convId, { updatedAt: Date.now() });
        setMsgs((prev) => ({
          ...prev,
          [convId]: (prev[convId] ?? []).map((m) => (m.id === phId ? final : m)),
        }));
      } catch (e) {
        const msg = e instanceof Error ? e.message : '请求失败';
        setMsgs((prev) => ({
          ...prev,
          [convId]: (prev[convId] ?? []).map((m) =>
            m.id === phId ? { ...m, content: `⚠️ ${msg}` } : m,
          ),
        }));
      } finally {
        setStreamingIds((prev) => {
          const next = { ...prev };
          delete next[convId];
          return next;
        });
      }
    },
    [config],
  );

  const createChild = async (parent: Conversation, branchMessageId: string | null) => {
    const id = uid();
    const child: Conversation = {
      id,
      rootId: parent.rootId,
      parentId: parent.id,
      branchMessageId,
      depth: parent.depth + 1,
      title: DEFAULT_TITLE,
      model: config.model,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.conversations.add(child);
    setConvs((prev) => [...prev, child]);
    setMsgs((prev) => ({ ...prev, [id]: [] }));
    setActiveId(id);
    return child;
  };

  /** 选中文字后「深入了解」：新建子节点，并在子节点里直接开始回答 */
  const diveIn = async (parent: Conversation, msgId: string | null, prompt: string) => {
    const child = await createChild(parent, msgId);
    await send(child.id, prompt);
  };

  const branchLast = async (parent: Conversation) => {
    const list = msgs[parent.id] ?? [];
    const lastAssistant = [...list].reverse().find((m) => m.role === 'assistant');
    await createChild(parent, lastAssistant?.id ?? null);
  };

  const commitEdit = async (convId: string, raw: string, ask: boolean) => {
    if (sendTimer.current) {
      window.clearTimeout(sendTimer.current);
      sendTimer.current = null;
    }
    const text = raw.replace(/\s+/g, ' ').trim();
    setEditingId(null);
    if (!text) return;
    const title = text.slice(0, 40);
    await db.conversations.update(convId, { title, updatedAt: Date.now() });
    setConvs((prev) => prev.map((c) => (c.id === convId ? { ...c, title } : c)));
    setRoots((prev) => prev.map((c) => (c.id === convId ? { ...c, title } : c)));
    if (ask) await send(convId, text);
  };

  /** 等节点真正挂到画布上、布局稳定后，拿到它的视口矩形 */
  const waitNodeRect = async (id: string): Promise<DOMRect | null> => {
    for (let i = 0; i < 40; i++) {
      const el = document.querySelector(`[data-composer-id="${id}"] .nc-input`);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0) {
          // 等节点定位与尺寸连续两帧保持稳定，再锁定动画终点。
          await new Promise<void>((res) => requestAnimationFrame(() => res()));
          await new Promise<void>((res) => requestAnimationFrame(() => res()));
          const stable = el.getBoundingClientRect();
          if (Math.abs(stable.left - r.left) < 0.5 && Math.abs(stable.top - r.top) < 0.5) return stable;
        }
      }
      await new Promise<void>((res) => requestAnimationFrame(() => res()));
    }
    return null;
  };

  /** 首页输入框缩成一条、沿弧线飞进新节点底部，最后落进它的输入框 */
  const morphCard = (text: string, from: DOMRect, to: DOMRect) =>
    new Promise<void>((resolve) => {
      const ghost = document.createElement('div');
      ghost.className = 'morph-card';
      ghost.textContent = text;
      ghost.style.left = from.left + 'px';
      ghost.style.top = from.top + 'px';
      ghost.style.width = from.width + 'px';
      ghost.style.height = from.height + 'px';
      document.body.appendChild(ghost);
      const dx = to.left - from.left;
      const dy = to.top - from.top;
      const sx = to.width / from.width;
      const sy = to.height / from.height;
      ghost.style.transformOrigin = 'top left';
      ghost.style.willChange = 'transform';
      // 单段动画，没有中间关键帧速度切换；目标矩形在动画开始前已稳定。
      const anim = ghost.animate(
        [
          { transform: 'translate3d(0,0,0) scale(1,1)' },
          { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + sx + ',' + sy + ')' },
        ],
        { duration: 560, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' },
      );
      anim.onfinish = () => { ghost.remove(); resolve(); };
      anim.oncancel = () => { ghost.remove(); resolve(); };
    });

  const startResearch = async (text: string, from: DOMRect) => {
    setLandingLeaving(true);
    const id = uid();
    const conv: Conversation = {
      id,
      rootId: id,
      parentId: null,
      branchMessageId: null,
      depth: 0,
      title: text.replace(/\s+/g, ' ').trim().slice(0, 26),
      model: config.model,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.conversations.add(conv);

    setFocusId(id);
    setRoots((prev) => [conv, ...prev.filter((r) => r.id !== id)]);
    setRootId(id);
    setActiveId(id);
    setEditingId(id);

    const to = await waitNodeRect(id);
    if (to) await morphCard(text, from, to);

    setFocusId(null);
    setSeed({ id, text });
    setLandingVisible(false);
    setLandingLeaving(false);

    // 文字落进输入框，停一拍，再作为第一条消息发出去
    sendTimer.current = window.setTimeout(() => {
      sendTimer.current = null;
      setEditingId(null);
      setSeed(null);
      send(id, text);
    }, 480);
  };

  const activeConv = useMemo(() => convs.find((c) => c.id === activeId) ?? null, [convs, activeId]);

  const handleSaveConfig = (cfg: LLMConfig) => {
    saveConfig(cfg);
    setConfig(cfg);
    setSettingsOpen(false);
  };

  const cancelEdit = () => {
    if (sendTimer.current) {
      window.clearTimeout(sendTimer.current);
      sendTimer.current = null;
    }
    setEditingId(null);
  };

  const openLanding = () => {
    setLandingLeaving(false);
    setLandingVisible(true);
  };

  return (
    <div className="app">
      <aside className={`sidebar${sidebarOpen ? " open" : ""}`}>
        <button className="mobile-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="关闭学习树侧栏">×</button>
        <div className="brand">
          <span className="logo" />
          <div>
            <strong>spaceThink</strong>
            <small>主干往下，枝往右</small>
          </div>
        </div>

        <div className="side-section">
          <div className="side-head">
            <span>学习树</span>
            <button className="icon-btn" onClick={openLanding} title="新建主题树">
              ＋
            </button>
          </div>
          <div className="root-list">
            {roots.map((r) => (
              <button
                key={r.id}
                className={`root-item${r.id === rootId ? ' on' : ''}`}
                onClick={() => {
                  setFocusId(null);
                  setRootId(r.id);
                  setSidebarOpen(false);
                }}
              >
                <span className="root-title">{r.title}</span>
                <span className="root-sub">{new Date(r.createdAt).toLocaleDateString('zh-CN')}</span>
              </button>
            ))}
            {!roots.length && <p className="side-empty">还没有主题，点右上角 ＋ 开始。</p>}
          </div>
        </div>

        <div className="side-foot">
          <button className="ghost-btn" onClick={() => setSettingsOpen(true)}>
            ⚙ 模型接口
          </button>
          <p className="side-note">数据只存在这台设备的浏览器里</p>
        </div>
      </aside>

      <main className="main" ref={mainRef}>
        <button className="mobile-sidebar-toggle" onClick={() => setSidebarOpen(true)} aria-label="打开学习树">☰</button>
        {sidebarOpen && <button className="mobile-sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label="关闭侧栏" />}
        <Canvas
          convs={convs}
          msgs={msgs}
          activeId={activeId}
          streamingId={activeId && streamingIds[activeId] ? activeId : null}
          fitKey={rootId}
          editingId={editingId}
          focusId={focusId}
          seed={seed}
          onSelect={setActiveId}
          onSend={send}
          onDiveIn={diveIn}
          onBranch={branchLast}
          onCommitEdit={commitEdit}
          onCancelEdit={cancelEdit}
        />
        {!isConfigured(config) && (
          <button className="key-banner" onClick={() => setSettingsOpen(true)}>
            还没配置模型接口，点这里填 Key →
          </button>
        )}
        {activeConv && <span className="main-hint">{activeConv.title}</span>}
      </main>

      <SettingsModal
        open={settingsOpen}
        config={config}
        onSave={handleSaveConfig}
        onClose={() => setSettingsOpen(false)}
      />

      {landingVisible && <Landing leaving={landingLeaving} onSubmit={startResearch} />}
    </div>
  );
}
