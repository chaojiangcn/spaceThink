import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { DEFAULT_TITLE } from '@/types';
import MarkdownContent from '@/features/workspace/MarkdownContent';
import type { Conversation, Message } from '@/types';

interface Props {
  conv: Conversation;
  messages: Message[];
  active: boolean;
  streaming: boolean;
  editing: boolean;
  pending?: boolean;
  seed?: string;
  focusMessageId?: string | null;
  onSelect: () => void;
  onReturnToParent: () => void;
  onSend: (text: string) => void;
  onDiveIn: (msgId: string | null, text: string) => void;
  onBranch: () => void;
  onCommitEdit: (text: string) => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  collapsed: boolean;
  descendantCount: number;
  onToggleCollapse: () => void;
  onHeightChange: (id: string, height: number) => void;
}

interface MenuState {
  x: number;
  y: number;
  text: string;
  msgId: string | null;
}

export default function NodeCard({
  conv,
  messages,
  active,
  streaming,
  editing,
  pending,
  seed,
  focusMessageId,
  onSelect,
  onReturnToParent,
  onSend,
  onDiveIn,
  onBranch,
  onCommitEdit,
  onCancelEdit,
  onDelete,
  collapsed,
  descendantCount,
  onToggleCollapse,
  onHeightChange,
}: Props) {
  const [draft, setDraft] = useState('');
  const [quote, setQuote] = useState('');
  const [menu, setMenu] = useState<MenuState | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const entryInputRef = useRef<HTMLTextAreaElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const shouldStickToBottomRef = useRef(true);
  const measureFrameRef = useRef<number | null>(null);
  const [cardHeight, setCardHeight] = useState(240);
  const reduceMotion = useReducedMotion();

  // 仅在用户仍停留在底部时自动跟随；主动向上阅读时不抢滚动位置。
  useEffect(() => {
    if (!active || !shouldStickToBottomRef.current) return;
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, active]);

  // 从分支返回时，恢复到父会话中发起分支的那条消息，而不是跳回对话末尾。
  useEffect(() => {
    if (!active || !focusMessageId) return;
    const frame = window.requestAnimationFrame(() => {
      const list = listRef.current;
      const target = list?.querySelector<HTMLElement>(`[data-msg-id="${focusMessageId}"]`);
      if (!list || !target) return;
      const listRect = list.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      list.scrollTo({
        top: Math.max(0, list.scrollTop + targetRect.top - listRect.top - (list.clientHeight - targetRect.height) / 2),
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, focusMessageId, messages, reduceMotion]);

  // ResizeObserver 可能在流式输出时连续触发，用 RAF 合并同一帧的测量，
  // 并按实际内容高度扩展卡片；达到视口上限后由消息区内部滚动。
  useEffect(() => {
    const content = contentRef.current;
    if (!content || editing) return;

    const measure = () => {
      if (measureFrameRef.current !== null) return;
      measureFrameRef.current = window.requestAnimationFrame(() => {
        measureFrameRef.current = null;
        const maxHeight = Math.max(220, Math.min(window.innerHeight * 0.76, 760));
        const nextHeight = Math.min(maxHeight, Math.max(220, Math.ceil(content.scrollHeight + 158)));
        setCardHeight((current) => (Math.abs(current - nextHeight) < 2 ? current : nextHeight));
        onHeightChange(conv.id, nextHeight);
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      if (measureFrameRef.current !== null) {
        window.cancelAnimationFrame(measureFrameRef.current);
        measureFrameRef.current = null;
      }
    };
  }, [active, editing, conv.id, onHeightChange]);

  // 输入框飞进节点后，把这句话放到编辑态输入框里
  useEffect(() => {
    if (!editing || !seed) return;
    setDraft(seed);
    // 桌面端进入后聚焦但不触发页面滚动；触屏设备不主动弹出键盘。
    if (!window.matchMedia('(pointer: coarse)').matches) {
      entryInputRef.current?.focus({ preventScroll: true });
    }
  }, [editing, seed]);

  // 点击别处收起选区菜单
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('.sel-menu')) return;
      setMenu(null);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  const onMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setMenu(null);
      return;
    }
    const text = sel.toString().trim();
    if (!text || text.length > 800) return;

    const node = sel.anchorNode;
    const el = node instanceof HTMLElement ? node : node?.parentElement;
    const host = el?.closest('[data-msg-id]');
    const msgId = host?.getAttribute('data-msg-id') ?? null;

    try {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setMenu({ x: rect.left + rect.width / 2, y: rect.top - 10, text, msgId });
    } catch {
      setMenu(null);
    }
  };

  const commitEdit = () => {
    const text = draft.trim();
    if (!text || pending) return;
    setDraft('');
    setQuote('');
    onCommitEdit(text);
  };

  const submit = () => {
    const t = draft.trim();
    if (!t || streaming) return;
    const payload = quote ? `> 引用：${quote}\n\n${t}` : t;
    setDraft('');
    setQuote('');
    onSend(payload);
  };

  return (
    <>
      <motion.div
        layout
        transition={reduceMotion
          ? { layout: { duration: 0 } }
          : { layout: { type: 'spring', stiffness: 340, damping: 32, mass: 0.9 } }}
        className={`sl-node nc${active ? ' active' : ''}${streaming ? ' is-streaming' : ''}${editing ? ' editing' : ''}${editing && messages.length === 0 ? ' nc-entry-mode nc-entry-shell' : ''}`}
        style={{ height: active ? (editing ? 190 : cardHeight) : '100%' }}
        data-node-id={conv.id}
        onClick={onSelect}
      >
        <div className="nc-head">
          <span className="nc-meta">
            {conv.depth === 0 ? '主干' : `第 ${conv.depth} 层枝`} · {messages.length} 条
          </span>
          {streaming && <span className="nc-live">生成中</span>}
          {descendantCount > 0 && (
            <button
              className="nc-branch nodrag nc-collapse"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCollapse();
              }}
              title={collapsed ? '展开所有下级节点' : '折叠所有下级节点'}
              aria-expanded={!collapsed}
              aria-label={collapsed ? `展开下级节点，共 ${descendantCount} 个` : `折叠下级节点，共 ${descendantCount} 个`}
            >
              {collapsed ? `展开 · ${descendantCount}` : '收起'}
            </button>
          )}
          {active && conv.parentId && (
            <button
              className="nc-branch nodrag"
              onClick={(e) => {
                e.stopPropagation();
                onReturnToParent();
              }}
              title="返回上一级，并定位到发起这条分支的位置"
            >
              返回上级 ↩
            </button>
          )}
          {active && conv.parentId && (
            <button
              className="nc-branch nodrag nc-delete"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              title="删除此分支及其所有下级节点"
            >
              删除分支
            </button>
          )}
          {!streaming && active && messages.length > 0 && (
            <button
              className="nc-branch nodrag"
              onClick={(e) => {
                e.stopPropagation();
                onBranch();
              }}
              title="从这条会话最后一条回答继续开一支"
            >
              分支
            </button>
          )}
        </div>

        {editing ? (
          <>
            <div className="nc-entry-space" aria-hidden="true" />
            <div className={`nc-composer nc-entry-composer${pending ? ' pending' : ''}`} data-composer-id={conv.id}>
              <div className="nc-input">
                <textarea
                  ref={entryInputRef}
                  rows={1}
                  value={draft}
                  placeholder="写下你要研究的问题，Enter 开始"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      commitEdit();
                    }
                    if (e.key === 'Escape') onCancelEdit();
                  }}
                  onBlur={() => {
                    if (!draft.trim()) onCancelEdit();
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  className="nc-send"
                  disabled={!draft.trim()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={commitEdit}
                >
                  开始
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div
              className="nc-msgs"
              ref={listRef}
              onMouseUp={onMouseUp}
              onScroll={(event) => {
                const el = event.currentTarget;
                shouldStickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
              }}
            >
              <div className="nc-msg-content" ref={contentRef}>
                {messages.length === 0 && (
                  <p className="nc-empty">这一支还没有对话，从下面开始问。</p>
                )}
                <AnimatePresence initial={false}>
                  {messages.map((m) => (
                    <motion.div
                      key={m.id}
                      className={`nc-msg ${m.role}`}
                      data-msg-id={m.id}
                      initial={reduceMotion ? false : { opacity: 0, y: 7 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={reduceMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="nc-bubble">{m.role === 'assistant' ? <MarkdownContent content={m.content} /> : m.content}</div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>

            {active && (
              <div className="nc-composer">
                {quote && (
                  <div className="nc-quote">
                    <span>{quote.length > 46 ? `${quote.slice(0, 46)}…` : quote}</span>
                    <button onClick={() => setQuote('')} title="取消引用">
                      ×
                    </button>
                  </div>
                )}
                <div className="nc-input">
                  <textarea
                    rows={1}
                    value={draft}
                    placeholder="继续追问，Enter 发送"
                    onChange={(e) => setDraft(e.target.value)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        submit();
                      }
                    }}
                  />
                  <Button type="button" size="sm" className="nc-send" onClick={submit} disabled={!draft.trim() || streaming}>
                    {streaming ? '…' : '发送'}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </motion.div>

      {menu &&
        createPortal(
          <div className="sel-menu" style={{ left: menu.x, top: menu.y }}>
            <button
              onClick={() => {
                setQuote(menu.text);
                setMenu(null);
              }}
            >
              引用
            </button>
            <button
              onClick={() => {
                const payload = `请就下面这段内容展开深入讲解，先说明它为什么重要，再讲清机制和边界：\n\n${menu.text}`;
                setMenu(null);
                onDiveIn(menu.msgId, payload);
              }}
            >
              深入了解
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
