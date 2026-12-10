import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { DEFAULT_TITLE } from '@/types';
import type { Conversation, Message } from '@/types';

interface Props {
  conv: Conversation;
  messages: Message[];
  active: boolean;
  streaming: boolean;
  editing: boolean;
  pending?: boolean;
  seed?: string;
  onSelect: () => void;
  onSend: (text: string) => void;
  onDiveIn: (msgId: string | null, text: string) => void;
  onBranch: () => void;
  onCommitEdit: (text: string) => void;
  onCancelEdit: () => void;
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
  onSelect,
  onSend,
  onDiveIn,
  onBranch,
  onCommitEdit,
  onCancelEdit,
}: Props) {
  const [draft, setDraft] = useState('');
  const [quote, setQuote] = useState('');
  const [menu, setMenu] = useState<MenuState | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const entryInputRef = useRef<HTMLTextAreaElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(240);

  useEffect(() => {
    if (!active) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, active]);

  // 跟随消息内容增长会话高度；达到视口上限后由消息区接管内部滚动。
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const update = () => {
      const maxHeight = Math.max(220, Math.min(window.innerHeight * 0.76, 760));
      setCardHeight(Math.min(maxHeight, Math.max(220, content.scrollHeight + 158)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(content);
    return () => observer.disconnect();
  }, [active, editing]);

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

  const submit = () => {
    const t = draft.trim();
    if (!t || streaming) return;
    const payload = quote ? `> 引用：${quote}\n\n${t}` : t;
    setDraft('');
    setQuote('');
    onSend(payload);
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  return (
    <>
      <div
        className={`sl-node nc${active ? ' active' : ''}${editing ? ' editing' : ''}${editing && messages.length === 0 ? ' nc-entry-mode' : ''}`}
        style={{ height: active ? (editing ? 190 : cardHeight) : '100%' }}
        data-node-id={conv.id}
        onClick={onSelect}
      >
        <div className="nc-head">
          <span className="nc-meta">
            {conv.depth === 0 ? '主干' : `第 ${conv.depth} 层枝`} · {messages.length} 条
          </span>
          {streaming && <span className="nc-live">生成中</span>}
          {!streaming && active && messages.length > 0 && (
            <button
              className="nc-branch"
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
                      onCommitEdit(draft.trim());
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
                  onClick={() => onCommitEdit(draft.trim())}
                >
                  开始
                </Button>
              </div>
            </div>
          </>
        ) : active ? (
          <>
            <div className="nc-msgs" ref={listRef} onMouseUp={onMouseUp}>
              <div className="nc-msg-content" ref={contentRef}>
                {messages.length === 0 && (
                  <p className="nc-empty">这一支还没有对话，从下面开始问。</p>
                )}
                {messages.map((m) => (
                  <div key={m.id} className={`nc-msg ${m.role}`} data-msg-id={m.id}>
                    <div className="nc-bubble">{m.content}</div>
                  </div>
                ))}
              </div>
            </div>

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
          </>
        ) : (
          <>
            <div className="nc-title">{conv.title}</div>
            <div className="nc-preview">
              {lastAssistant?.content || messages[0]?.content || '还没有内容'}
            </div>
          </>
        )}
      </div>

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
