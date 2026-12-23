'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronRight, Globe2, Info, Keyboard, Menu, MoreHorizontal, Palette, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react';
import { useLocale } from '@/lib/locale';
import Canvas from '@/features/workspace/Canvas';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Landing from '@/features/landing/Landing';
import SettingsModal from '@/features/settings/SettingsModal';
import { db } from '@/lib/db';
import { DEFAULT_TITLE, uid, type Conversation, type Message, type NodeKnowledge } from '@/types';
import { buildContext } from '@/lib/context';
import { DEFAULT_CONFIG, isConfigured, loadConfig, saveConfig, streamChat, type LLMConfig } from '@/lib/llm';
import { parseNodeKnowledgeResponse } from '@/lib/knowledge';

const ROOT_KEY = 'spaceLearn.rootId';

export default function App() {
  const { t, formatDate, language, setLanguage } = useLocale();
  const [config, setConfig] = useState<LLMConfig>(() => DEFAULT_CONFIG);
  const [roots, setRoots] = useState<Conversation[]>([]);
  const [rootId, setRootId] = useState<string | null>(null);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Record<string, Message[]>>({});
  const [streamingIds, setStreamingIds] = useState<Record<string, boolean>>({});
  const [knowledgeGeneratingIds, setKnowledgeGeneratingIds] = useState<Record<string, boolean>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'model' | 'personalization'>('model');
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [landingVisible, setLandingVisible] = useState(true);
  const [landingLeaving, setLandingLeaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [seed, setSeed] = useState<{ id: string; text: string } | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusMessage, setFocusMessage] = useState<{ convId: string; msgId: string } | null>(null);
  const [entryDraft, setEntryDraft] = useState('');
  const [entryActive, setEntryActive] = useState(false);
  const [entryHandoff, setEntryHandoff] = useState(false);
  const [entryInCanvas, setEntryInCanvas] = useState(false);
  const [entryStyle, setEntryStyle] = useState<CSSProperties | null>(null);
  const entryInputRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const transitionFrameRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const entryConversationIdRef = useRef<string | null>(null);
  const pendingSendRef = useRef<{ convId: string; text: string } | null>(null);
  const activeRequestsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!landingVisible || entryActive) return;
    const frame = window.requestAnimationFrame(() => {
      const placeholder = document.querySelector('.landing-form-placeholder') as HTMLElement | null;
      const rect = placeholder?.getBoundingClientRect();
      if (rect) setEntryStyle({
        position: 'fixed', left: rect.left, top: rect.top,
        width: rect.width, height: rect.height, zIndex: 60,
        transform: 'translate3d(0, 0, 0)',
        transition: 'none',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [landingVisible, entryActive]);

  useEffect(() => {
    if (!entryStyle || entryHandoff || window.matchMedia('(pointer: coarse)').matches) return;
    if (document.activeElement !== entryInputRef.current) {
      entryInputRef.current?.focus({ preventScroll: true });
    }
  }, [entryStyle, entryHandoff]);

  useEffect(() => () => {
    if (transitionFrameRef.current !== null) window.cancelAnimationFrame(transitionFrameRef.current);
    if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
  }, []);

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
    for (const conv of list) {
      const storedMessages = await db.messages.where('convId').equals(conv.id).sortBy('createdAt');
      messagesByConv[conv.id] = await Promise.all(storedMessages.map(async (message) => {
        if (message.status !== 'streaming') return message;
        const recovered: Message = {
          ...message,
          status: 'interrupted',
          content: message.content
            ? `${message.content}\n\n⚠️ 上次生成未完成。`
            : '⚠️ 上次生成未完成，请重新提问。',
        };
        await db.messages.update(message.id, {
          status: 'interrupted',
          content: recovered.content,
        });
        return recovered;
      }));
    }
    setConvs(list);
    setMsgs(messagesByConv);
    setActiveId(rid);
    return list;
  }, []);

  useEffect(() => {
    setConfig(loadConfig());
    setSidebarCollapsed(localStorage.getItem('spaceThink.sidebarCollapsed') === 'true');
    const savedTheme = localStorage.getItem('spaceThink.theme');
    const theme = savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system' ? savedTheme : 'system';
    document.documentElement.dataset.theme = theme;
    const savedAccent = localStorage.getItem('spaceThink.accent');
    const accents: Record<string, { color: string; soft: string }> = {
      blue: { color: '#2f6bff', soft: 'rgba(47, 107, 255, 0.08)' },
      purple: { color: '#8157e7', soft: 'rgba(129, 87, 231, 0.10)' },
      green: { color: '#2d9d78', soft: 'rgba(45, 157, 120, 0.10)' },
      orange: { color: '#d97706', soft: 'rgba(217, 119, 6, 0.10)' },
    };
    if (savedAccent && accents[savedAccent]) {
      document.documentElement.dataset.accent = savedAccent;
      document.documentElement.style.setProperty('--st-color-accent', accents[savedAccent].color);
      document.documentElement.style.setProperty('--st-color-accent-soft', accents[savedAccent].soft);
    }
  }, []);

  useEffect(() => {
    const handleSidebarShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'b') return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')) return;
      event.preventDefault();
      setSidebarCollapsed((current) => {
        const next = !current;
        localStorage.setItem('spaceThink.sidebarCollapsed', String(next));
        return next;
      });
    };
    window.addEventListener('keydown', handleSidebarShortcut);
    return () => window.removeEventListener('keydown', handleSidebarShortcut);
  }, []);

  useEffect(() => {
    (async () => {
      const list = await refreshRoots();
      if (!list.length) return;
      setLandingVisible(false);
      const saved = localStorage.getItem(ROOT_KEY);
      const rid = list.find((r) => r.id === saved)?.id ?? list[0].id;
      setRootId(rid);
    })();
  }, [refreshRoots]);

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
    async (convId: string, text: string, configOverride?: LLMConfig) => {
      const activeConfig = configOverride ?? config;
      if (!isConfigured(activeConfig)) {
        pendingSendRef.current = { convId, text };
        setSettingsOpen(true);
        return;
      }

      // A node can have at most one in-flight request. Acquire the lock before
      // the first await so rapid double-clicks cannot enqueue duplicate turns.
      if (activeRequestsRef.current.has(convId)) return;
      activeRequestsRef.current.add(convId);

      try {
        const userMsg: Message = { id: uid(), convId, role: 'user', content: text, createdAt: Date.now() };
        await db.messages.add(userMsg);
        setMsgs((prev) => ({ ...prev, [convId]: [...(prev[convId] ?? []), userMsg] }));
        await setTitleIfDefault(convId, text);

        const conv = await db.conversations.get(convId);
        if (!conv) return;

        const ctx = await buildContext(conv);
        const assistantId = uid();
        const placeholder: Message = {
          id: assistantId,
          convId,
          role: 'assistant',
          content: '',
          createdAt: Date.now() + 1,
          status: 'streaming',
        };

        // Persist the in-flight message before contacting the provider. If the
        // tab closes, the next load can recover it as an interrupted response.
        await db.messages.add(placeholder);
        setMsgs((prev) => ({ ...prev, [convId]: [...(prev[convId] ?? []), placeholder] }));
        setStreamingIds((prev) => ({ ...prev, [convId]: true }));

        let acc = '';
        try {
          await streamChat(activeConfig, ctx, (delta) => {
            acc += delta;
            setMsgs((prev) => ({
              ...prev,
              [convId]: (prev[convId] ?? []).map((message) => (
                message.id === assistantId ? { ...message, content: acc } : message
              )),
            }));
          });

          const completed: Message = { ...placeholder, content: acc, status: undefined, createdAt: Date.now() };
          await db.messages.update(assistantId, { content: acc, status: undefined, createdAt: completed.createdAt });
          await db.conversations.update(convId, { updatedAt: Date.now() });
          setMsgs((prev) => ({
            ...prev,
            [convId]: (prev[convId] ?? []).map((message) => message.id === assistantId ? completed : message),
          }));
        } catch (error) {
          const reason = error instanceof Error ? error.message : t('请求失败');
          const failed: Message = {
            ...placeholder,
            content: acc
              ? `${acc}\n\n---\n\n⚠️ ${t('本次回复中断：')}${reason}`
              : `⚠️ ${t('请求失败：')}${reason}\n\n${t('你可以检查模型接口配置后继续提问。')}`,
            status: 'error',
            createdAt: Date.now(),
          };
          try {
            await db.messages.update(assistantId, {
              content: failed.content,
              status: 'error',
              createdAt: failed.createdAt,
            });
          } catch (persistError) {
            console.error('Failed to persist assistant error message:', persistError);
          }
          setMsgs((prev) => ({
            ...prev,
            [convId]: (prev[convId] ?? []).map((message) => message.id === assistantId ? failed : message),
          }));
        } finally {
          setStreamingIds((prev) => {
            const next = { ...prev };
            delete next[convId];
            return next;
          });
        }
      } finally {
        activeRequestsRef.current.delete(convId);
      }
    },
    [config],
  );

  const generateNodeKnowledge = useCallback(async (conv: Conversation) => {
    if (knowledgeGeneratingIds[conv.id] || streamingIds[conv.id]) return;
    if (!isConfigured(config)) { setSettingsTab('model'); setSettingsOpen(true); return; }
    setKnowledgeGeneratingIds((current) => ({ ...current, [conv.id]: true }));
    try {
      const context = await buildContext(conv);
      const prompt = ['请根据下面这条探索分支的完整上下文，整理一份可长期回看的知识卡片。','只总结当前节点实际讨论过的内容，不要把未讨论的推测写成事实；保留必要的条件和不确定性。','请严格输出 JSON，不要使用 Markdown 代码围栏，字段为：','{"summary":"150字以内的摘要","conclusions":["核心结论，最多5条"],"openQuestions":["尚未解决、值得继续探索的问题，最多5条"],"concepts":["关键概念，最多8个"]}','使用与对话主要语言一致的语言。没有明确内容的数组返回空数组。'].join('\n');
      let response = '';
      await streamChat(config, [...context, { role: 'user', content: prompt }], (delta) => { response += delta; });
      const knowledge: NodeKnowledge = { ...parseNodeKnowledgeResponse(response), updatedAt: Date.now() };
      await db.conversations.update(conv.id, { knowledge, updatedAt: Date.now() });
      setConvs((current) => current.map((item) => item.id === conv.id ? { ...item, knowledge } : item));
      setRoots((current) => current.map((item) => item.id === conv.id ? { ...item, knowledge } : item));
    } catch (error) { window.alert(t('整理知识失败：') + (error instanceof Error ? error.message : t('未知错误'))); }
    finally { setKnowledgeGeneratingIds((current) => { const next = { ...current }; delete next[conv.id]; return next; }); }
  }, [config, knowledgeGeneratingIds, streamingIds, t]);
  const createChild = async (parent: Conversation, branchMessageId: string | null, branchQuote?: string) => {
    const id = uid();
    const child: Conversation = {
      id,
      rootId: parent.rootId,
      parentId: parent.id,
      branchMessageId,
      ...(branchQuote ? { branchQuote } : {}),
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
  const diveIn = async (parent: Conversation, msgId: string | null, prompt: string, branchQuote: string) => {
    const child = await createChild(parent, msgId, branchQuote);
    await send(child.id, prompt);
  };

  const branchLast = async (parent: Conversation) => {
    const list = msgs[parent.id] ?? [];
    const lastAssistant = [...list].reverse().find((m) => m.role === 'assistant');
    await createChild(parent, lastAssistant?.id ?? null);
  };

  const deleteBranch = async (target: Conversation) => {
    if (!target.parentId) return;

    const allInTree = convs.filter((conv) => conv.rootId === target.rootId);
    const descendants = new Set<string>([target.id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const conv of allInTree) {
        if (conv.parentId && descendants.has(conv.parentId) && !descendants.has(conv.id)) {
          descendants.add(conv.id);
          changed = true;
        }
      }
    }

    const ids = [...descendants];
    if (ids.some((id) => streamingIds[id])) {
      window.alert(t('该分支中仍有 AI 回复正在生成，请等待生成结束后再删除。'));
      return;
    }
    if (!window.confirm(`${t('确定删除「')}${target.title}${t('」及其下级的')} ${ids.length}${t('个节点和全部对话记录吗？此操作不可撤销。')}`)) return;

    const parentId = target.parentId;
    const nextFocusMessage = target.branchMessageId
      ? { convId: parentId, msgId: target.branchMessageId }
      : null;

    await db.transaction('rw', db.conversations, db.messages, db.canvasLayouts, async () => {
      await db.messages.where('convId').anyOf(ids).delete();
      await db.conversations.bulkDelete(ids);
      const layout = await db.canvasLayouts.get(target.rootId);
      if (layout) {
        const nextOffsets = { ...layout.nodeOffsets };
        ids.forEach((id) => { delete nextOffsets[id]; });
        await db.canvasLayouts.put({ ...layout, nodeOffsets: nextOffsets, updatedAt: Date.now() });
      }
    });

    setConvs((current) => current.filter((conv) => !descendants.has(conv.id)));
    setMsgs((current) => Object.fromEntries(
      Object.entries(current).filter(([id]) => !descendants.has(id)),
    ));
    setStreamingIds((current) => {
      const next = { ...current };
      ids.forEach((id) => { delete next[id]; });
      return next;
    });
    if (editingId && descendants.has(editingId)) {
      setEditingId(null);
      setSeed(null);
    }
    if (activeId && descendants.has(activeId)) {
      setActiveId(parentId);
      setFocusMessage(nextFocusMessage);
    }
    setFocusId(null);
  };

  const renameRoot = async (target: Conversation) => {
    const value = window.prompt(t('重命名探索主题'), target.title);
    if (value === null) return;
    const title = value.replace(/\s+/g, ' ').trim().slice(0, 48);
    if (!title || title === target.title) return;
    await db.conversations.update(target.id, { title, updatedAt: Date.now() });
    setRoots((current) => current.map((conv) => conv.id === target.id ? { ...conv, title } : conv));
    setConvs((current) => current.map((conv) => conv.id === target.id ? { ...conv, title } : conv));
  };

  const deleteRoot = async (target: Conversation) => {
    const ids = convs.filter((conv) => conv.rootId === target.id).map((conv) => conv.id);
    if (ids.some((id) => streamingIds[id])) {
      window.alert(t('该主题中仍有 AI 回复正在生成，请等待生成结束后再删除。'));
      return;
    }
    if (!window.confirm(`${t('确定删除「')}${target.title}${t('」及其下级的')} ${ids.length}${t('个节点和全部对话记录吗？此操作不可撤销。')}`)) return;

    await db.transaction('rw', db.conversations, db.messages, db.canvasLayouts, async () => {
      await db.messages.where('convId').anyOf(ids).delete();
      await db.conversations.bulkDelete(ids);
      await db.canvasLayouts.delete(target.id);
    });

    setRoots((current) => current.filter((root) => root.id !== target.id));
    setConvs((current) => current.filter((conv) => !ids.includes(conv.id)));
    setMsgs((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !ids.includes(id))));
    setStreamingIds((current) => {
      const next = { ...current };
      ids.forEach((id) => { delete next[id]; });
      return next;
    });
    if (rootId === target.id) {
      const nextRoot = roots.find((root) => root.id !== target.id) ?? null;
      setRootId(nextRoot?.id ?? null);
      setActiveId(nextRoot?.id ?? null);
      setFocusId(null);
      setFocusMessage(null);
      if (!nextRoot) {
        setConvs([]);
        setMsgs({});
        setLandingVisible(true);
      }
    }
  };

  const returnToParent = (child: Conversation) => {
    if (!child.parentId) return;
    setActiveId(child.parentId);
    setFocusMessage(child.branchMessageId
      ? { convId: child.parentId, msgId: child.branchMessageId }
      : null);
  };

  const commitEdit = async (convId: string, raw: string, ask: boolean) => {
    const text = raw.replace(/\s+/g, ' ').trim();
    setEditingId(null);
    if (!text) return;
    const title = text.slice(0, 40);
    await db.conversations.update(convId, { title, updatedAt: Date.now() });
    setConvs((prev) => prev.map((c) => (c.id === convId ? { ...c, title } : c)));
    setRoots((prev) => prev.map((c) => (c.id === convId ? { ...c, title } : c)));
    if (ask) await send(convId, text);
  };

  const finishEntryHandoff = (targetId: string, value: string) => {
    if (!value.trim() || entryHandoff) return;
    setActiveId(targetId);
    setEntryHandoff(true);
    setEntryStyle((current) => current ? {
      ...current,
      opacity: 0,
      transition: `${current.transition && current.transition !== 'none' ? current.transition + ', ' : ''}opacity 170ms cubic-bezier(.2,.75,.25,1)`,
    } : current);
    void commitEdit(targetId, value, true);
    if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = window.setTimeout(() => {
      setEntryHandoff(false);
      setEntryActive(false);
      setEntryInCanvas(false);
      setEntryStyle(null);
      setEntryDraft('');
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 190);
  };

  const startResearch = async (text: string) => {
    const source = document.querySelector('.shared-entry-composer') as HTMLElement | null;
    const sourceRect = source?.getBoundingClientRect();
    if (!sourceRect || entryActive) return;

    const origin = {
      left: sourceRect.left,
      top: sourceRect.top,
      width: sourceRect.width,
      height: sourceRect.height,
    };
    setEntryDraft(text);
    setEntryHandoff(false);
    setEntryActive(true);
    setEntryStyle({
      position: 'fixed',
      left: origin.left,
      top: origin.top,
      width: origin.width,
      height: origin.height,
      zIndex: 60,
      transform: 'translate3d(0, 0, 0)',
      transition: 'none',
      borderRadius: '18px',
    });
    requestAnimationFrame(() => setLandingLeaving(true));

    const id = uid();
    entryConversationIdRef.current = id;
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

    try {
      await db.conversations.add(conv);
      setFocusId(id);
      setRoots((prev) => [conv, ...prev.filter((r) => r.id !== id)]);
      setRootId(id);
      setActiveId(id);
      setEditingId(id);
      setSeed({ id, text });

      // 等待节点完成布局后测量真实输入区，不再依赖固定延时。
      const locateTarget = (attempt: number) => {
        const target = document.querySelector(
          `.nc-entry-composer[data-composer-id="${id}"]`,
        ) as HTMLElement | null;
        const rect = target?.getBoundingClientRect();

        if (!rect || rect.width <= 0 || rect.height <= 0) {
          if (attempt < 60) {
            transitionFrameRef.current = window.requestAnimationFrame(() => locateTarget(attempt + 1));
          } else {
            // 目标节点未及时挂载时，保留可操作入口，避免首页退场后输入框消失。
            setLandingVisible(false);
            setFocusId(null);
          }
          return;
        }

        setEntryInCanvas(true);
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const dx = rect.left - origin.left;
        const dy = rect.top - origin.top;

        window.requestAnimationFrame(() => {
          setEntryStyle({
            position: 'fixed',
            left: origin.left,
            top: origin.top,
            width: rect.width,
            height: rect.height,
            zIndex: 60,
            transform: `translate3d(${dx}px, ${dy}px, 0)`,
            transition: reducedMotion
              ? 'none'
              : 'transform 560ms cubic-bezier(.16, 1, .3, 1), width 560ms cubic-bezier(.16, 1, .3, 1), height 560ms cubic-bezier(.16, 1, .3, 1), border-radius 560ms cubic-bezier(.16, 1, .3, 1)',
            borderRadius: '10px',
          });
        });

        if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = window.setTimeout(() => {
          setLandingVisible(false);
          setFocusId(null);
          finishEntryHandoff(id, text);
        }, reducedMotion ? 0 : 600);
      };

      transitionFrameRef.current = window.requestAnimationFrame(() => {
        transitionFrameRef.current = window.requestAnimationFrame(() => locateTarget(0));
      });
    } catch (error) {
      setEntryActive(false);
      setEntryInCanvas(false);
      setEntryStyle(null);
      setEntryDraft('');
      setLandingLeaving(false);
      console.error('Failed to create research conversation:', error);
    }
  };

  const saveNodeKnowledge = useCallback(async (conv: Conversation, knowledge: NodeKnowledge) => {
    const normalized: NodeKnowledge = {
      ...knowledge,
      summary: knowledge.summary.trim().slice(0, 1200),
      conclusions: knowledge.conclusions.map((item) => item.trim()).filter(Boolean).slice(0, 5),
      openQuestions: knowledge.openQuestions.map((item) => item.trim()).filter(Boolean).slice(0, 5),
      concepts: knowledge.concepts.map((item) => item.trim()).filter(Boolean).slice(0, 8),
      updatedAt: Date.now(),
    };
    await db.conversations.update(conv.id, { knowledge: normalized, updatedAt: Date.now() });
    setConvs((current) => current.map((item) => item.id === conv.id ? { ...item, knowledge: normalized } : item));
    setRoots((current) => current.map((item) => item.id === conv.id ? { ...item, knowledge: normalized } : item));
  }, []);

  const activeConv = useMemo(() => convs.find((c) => c.id === activeId) ?? null, [convs, activeId]);

  const handleSaveConfig = (cfg: LLMConfig) => {
    if (!isConfigured(cfg)) return false;
    saveConfig(cfg);
    setConfig(cfg);
    setSettingsOpen(false);
    const pending = pendingSendRef.current;
    if (pending) {
      pendingSendRef.current = null;
      void send(pending.convId, pending.text, cfg);
    }
    return true;
  };

  const cancelEdit = () => {
    if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    setEntryHandoff(false);
    setEntryActive(false);
    setEntryInCanvas(false);
    setEntryStyle(null);
    setEntryDraft('');
    setEditingId(null);
    setSeed(null);
    setFocusId(null);
    entryConversationIdRef.current = null;
  };

  const openLanding = () => {
    setLandingLeaving(false);
    setLandingVisible(true);
    setSidebarOpen(false);
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      localStorage.setItem('spaceThink.sidebarCollapsed', String(next));
      return next;
    });
  };

  return (
    <div className={`app${sidebarCollapsed ? ' sidebar-collapsed' : ''}${entryActive ? ' entry-transition-active' : ''}${entryHandoff ? ' entry-handoff-active' : ''}`}>
      <aside className={`sidebar${sidebarOpen ? " open" : ""}`}>
        <button className="mobile-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label={t("关闭探索空间侧栏")}><X size={18} strokeWidth={1.8} /></button>
        <div className="brand">
          {sidebarCollapsed ? (
            <button
              className="logo brand-logo-toggle"
              onClick={toggleSidebarCollapsed}
              title={t("展开侧边栏")}
              aria-label={t("展开侧边栏")}
            >
              <Image className="brand-logo-image" src="/brand/Cutie-Boo-Icon.png" alt="" width={26} height={26} priority />
              <PanelLeftOpen className="brand-logo-open-icon" size={18} strokeWidth={1.8} />
            </button>
          ) : (
            <Image className="logo" src="/brand/Cutie-Boo-Icon.png" alt="Cutie Boo" width={26} height={26} priority />
          )}
          <div className="brand-copy">
            <strong>Cutie Boo</strong>
          </div>
          <button className="sidebar-collapse-btn" onClick={toggleSidebarCollapsed} title={t("收起侧边栏")} aria-label={t("收起侧边栏")}><PanelLeftClose size={17} strokeWidth={1.8} /></button>
        </div>

        <div className="side-section">
          <div className="side-head">
            <span>{t('探索空间')}</span>
            <button className="icon-btn" onClick={openLanding} title={t("新建探索主题")}>
              <Plus size={16} strokeWidth={1.9} />
            </button>
          </div>
          <div className="root-list">
            {roots.map((r) => (
              <div className={`root-item-row${r.id === rootId ? ' on' : ''}`} key={r.id}>
                <button
                  className={`root-item${r.id === rootId ? ' on' : ''}`}
                  title={r.title}
                  aria-label={`${t("切换到探索主题：")}${r.title}`}
                  onClick={() => {
                    setFocusId(null);
                    setFocusMessage(null);
                    setRootId(r.id);
                    setSidebarOpen(false);
                  }}
                >
                  <span className="root-rail-icon" aria-hidden="true">{Array.from(r.title.trim())[0] || '·'}</span>
                  <span className="root-title">{r.title}</span>
                  <span className="root-sub">{formatDate(r.createdAt)}</span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="root-item-more"
                      aria-label={t('更多操作')}
                      title={t('更多操作')}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <MoreHorizontal size={17} strokeWidth={1.9} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="right" sideOffset={6} className="w-36">
                    <DropdownMenuItem onSelect={() => void renameRoot(r)}>
                      <Pencil size={15} />{t('重命名')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void deleteRoot(r)}>
                      <Trash2 size={15} />{t('删除')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            {!roots.length && <p className="side-empty">{t("还没有探索主题，点击右上角加号开始。")}</p>}
          </div>
        </div>

        <div className="side-foot">
          <DropdownMenu open={settingsMenuOpen} onOpenChange={setSettingsMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button type="button" className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                <span className="settings-icon" aria-hidden="true"><Settings2 size={17} strokeWidth={1.8} /></span>
                <span className="settings-label">{t("空间设置")}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-56">
              <DropdownMenuItem onSelect={() => { setSettingsTab('personalization'); setSettingsOpen(true); }}>
                <Palette size={16} />{t('个性化')}<ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => { setSettingsTab('model'); setSettingsOpen(true); }}>
                <Settings2 size={16} />{t('模型接口')}<ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger><Globe2 size={16} />{t('语言')}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-44">
                  <DropdownMenuItem onSelect={() => setLanguage('system')}>
                    {t('跟随系统')}{language === 'system' && <Check className="ml-auto size-3.5" />}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setLanguage('zh-CN')}>
                    {t('简体中文')}{language === 'zh-CN' && <Check className="ml-auto size-3.5" />}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setLanguage('zh-TW')}>
                    {t('繁體中文')}{language === 'zh-TW' && <Check className="ml-auto size-3.5" />}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setLanguage('en')}>
                    English{language === 'en' && <Check className="ml-auto size-3.5" />}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={toggleSidebarCollapsed}>
                <Keyboard size={16} />{t('快捷键')}<span className="ml-auto text-[11px] text-muted-foreground">Ctrl / B</span>
              </DropdownMenuItem>
              <DropdownMenuItem disabled>
                <Info size={16} />{t('关于 Cutie Boo')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>          <p className="side-note">{t("数据只存在这台设备的浏览器里")}</p>
        </div>
      </aside>

      <main className="main" ref={mainRef}>
        <button className="mobile-sidebar-toggle" onClick={() => setSidebarOpen(true)} aria-label={t("打开探索空间")}><Menu size={19} strokeWidth={1.8} /></button>
        {sidebarOpen && <button className="mobile-sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label={t("取消侧栏")} />}
        <Canvas
          convs={convs}
          msgs={msgs}
          activeId={activeId}
          streamingIds={streamingIds}
          fitKey={rootId}
          editingId={editingId}
          focusId={focusId}
          focusMessage={focusMessage}
          seed={seed}
          onSelect={(id) => { setFocusMessage(null); setActiveId(id); }}
          onReturnToParent={returnToParent}
          onSend={send}
          onDiveIn={diveIn}
          onBranch={branchLast}
          onCommitEdit={commitEdit}
          onCancelEdit={cancelEdit}
          onDelete={deleteBranch}
          knowledgeGeneratingIds={knowledgeGeneratingIds}
          onGenerateKnowledge={generateNodeKnowledge}
          onSaveKnowledge={saveNodeKnowledge}
          onRename={async (convId, title) => {
            const normalized = title.replace(/\s+/g, ' ').trim().slice(0, 48);
            if (!normalized) return;
            await db.conversations.update(convId, { title: normalized, updatedAt: Date.now() });
            setConvs((current) => current.map((conv) => conv.id === convId ? { ...conv, title: normalized } : conv));
            setRoots((current) => current.map((conv) => conv.id === convId ? { ...conv, title: normalized } : conv));
          }}
        />
        {!isConfigured(config) && (
          <button className="key-banner" onClick={() => setSettingsOpen(true)}>
            {t('还没配置模型接口，点这里填 Key →')}
          </button>
        )}
        {activeConv && <span className="main-hint">{activeConv.title}</span>}
      </main>

      {entryStyle && (landingVisible || entryActive) && (
        <form
          className={`landing-form shared-entry-composer${entryInCanvas ? " in-canvas" : ""}${entryHandoff ? " handoff" : ""}`}
          style={entryStyle}
          onSubmit={(e) => {
            e.preventDefault();
            const value = entryDraft.trim();
            if (!value) return;
            if (entryHandoff) return;
            if (!entryActive) {
              void startResearch(value);
              return;
            }
            const targetId = entryConversationIdRef.current ?? activeId;
            if (!targetId) return;
            finishEntryHandoff(targetId, value);
          }}
        >
          <input
            ref={entryInputRef}
            className="landing-input"
            value={entryDraft}
            onChange={(e) => setEntryDraft(e.target.value)}
            placeholder={t("想研究什么？")}
            maxLength={120}
          />
          <Button className="landing-btn" type="submit" disabled={entryHandoff || !entryDraft.trim()}>{t("开始研究")}</Button>
        </form>
      )}

      <SettingsModal
        open={settingsOpen}
        tab={settingsTab}
        config={config}
        onSave={handleSaveConfig}
        onClose={() => setSettingsOpen(false)}
      />

      {landingVisible && <Landing leaving={landingLeaving} />}
    </div>
  );
}
