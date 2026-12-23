import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getNodeMessages, subscribeNodeMessages } from '@/features/workspace/nodeMessageStore';
import { BookOpen, Check, ChevronDown, ChevronRight, CornerUpLeft, GitBranch, LoaderCircle, Maximize2, Minimize2, Pencil, Send, Sparkles, Trash2, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { DEFAULT_TITLE } from '@/types';
import MarkdownContent from '@/features/workspace/MarkdownContent';
import type { Conversation, NodeKnowledge } from '@/types';
import { useLocale } from '@/lib/locale';

interface Props {
  conv: Conversation;
  active: boolean;
  streaming: boolean;
  editing: boolean;
  pending?: boolean;
  seed?: string;
  focusMessageId?: string | null;
  sourcePreview?: string;
  onSelect: () => void;
  onReturnToParent: () => void;
  onSend: (text: string) => void;
  onHeightChange: (height: number) => void;
  onDiveIn: (msgId: string | null, text: string, branchQuote: string) => void;
  onBranch: () => void;
  onCommitEdit: (text: string) => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  onRename: (title: string) => void;
  collapsed: boolean;
  descendantCount: number;
  onToggleCollapse: () => void;
  onZoomToNode: () => void;
  expanded: boolean;
  knowledgeGenerating: boolean;
  onGenerateKnowledge: () => void;
  onSaveKnowledge: (knowledge: NodeKnowledge) => void;
}

function useNodeMessages(convId: string) {
  const subscribe = useCallback((listener: () => void) => subscribeNodeMessages(convId, listener), [convId]);
  const getSnapshot = useCallback(() => getNodeMessages(convId), [convId]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function NodeMessageCount({ convId }: { convId: string }) {
  const messages = useNodeMessages(convId);
  return <>{messages.length}</>;
}

function getNodeTitle(conv: Conversation): string {
  const firstUserMessage = getNodeMessages(conv.id).find((message) => message.role === 'user');
  const isDivePrompt = conv.title.startsWith('请就下面这段内容展开深入讲解');
  const inferredDiveTitle = isDivePrompt
    ? firstUserMessage?.content.split('\n\n').slice(1).join(' ').replace(/\s+/g, ' ').trim()
    : '';
  return (inferredDiveTitle || conv.title || DEFAULT_TITLE).slice(0, 48);
}

function NodeTitle({ conv }: { conv: Conversation }) {
  useNodeMessages(conv.id);
  return <>{getNodeTitle(conv)}</>;
}

function NodeBranchButton({ convId, streaming, onBranch, t }: {
  convId: string;
  streaming: boolean;
  onBranch: () => void;
  t: (value: string) => string;
}) {
  const messages = useNodeMessages(convId);
  if (streaming || !messages.length) return null;
  return (
    <button className="nc-branch nodrag" onClick={(e) => { e.stopPropagation(); onBranch(); }}
      title={t("从这条会话最后一条回答继续开一支")} aria-label={t("分支")}>
      <GitBranch size={14} />
    </button>
  );
}

function NodeMessages({ convId, active, focusMessageId, onMouseUp, emptyLabel }: {
  convId: string;
  active: boolean;
  focusMessageId?: string | null;
  onMouseUp: () => void;
  emptyLabel: string;
}) {
  const messages = useNodeMessages(convId);
  const listRef = useRef<HTMLDivElement | null>(null);
  const shouldStickToBottomRef = useRef(true);

  useEffect(() => {
    if (!active || !shouldStickToBottomRef.current) return;
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, active]);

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
        behavior: 'auto',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, focusMessageId, messages]);

  return (
    <div className="nc-msgs nodrag nopan nowheel" ref={listRef} onMouseUp={onMouseUp}
      onScroll={(event) => {
        const el = event.currentTarget;
        shouldStickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
      }}>
      <div className="nc-msg-content">
        {messages.length === 0 && <p className="nc-empty">{emptyLabel}</p>}
        {messages.map((message) => (
          <div key={message.id}
            className={`nc-msg ${message.role}${message.status === 'error' || message.status === 'interrupted' ? ' is-error' : ''}`}
            data-msg-id={message.id}>
            <div className="nc-bubble">
              {message.role === 'assistant' ? <MarkdownContent content={message.content} /> : message.content}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface MenuState {
  x: number;
  y: number;
  text: string;
  msgId: string | null;
}

function NodeCard({
  conv,
  active,
  streaming,
  editing,
  pending,
  seed,
  focusMessageId,
  sourcePreview,
  onSelect,
  onReturnToParent,
  onSend,
  onHeightChange,
  onDiveIn,
  onBranch,
  onCommitEdit,
  onCancelEdit,
  onDelete,
  onRename,
  collapsed,
  descendantCount,
  onToggleCollapse,
  onZoomToNode,
  expanded,
  knowledgeGenerating,
  onGenerateKnowledge,
  onSaveKnowledge,
}: Props) {
  const { t } = useLocale();
  const [draft, setDraft] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [quote, setQuote] = useState('');
  const [knowledgeExpanded, setKnowledgeExpanded] = useState(true);
  const [knowledgeEditing, setKnowledgeEditing] = useState(false);
  const [knowledgeDraft, setKnowledgeDraft] = useState<NodeKnowledge | null>(conv.knowledge ?? null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    setKnowledgeDraft(conv.knowledge ?? null);
    setKnowledgeEditing(false);
  }, [conv.knowledge]);
  const onHeightChangeRef = useRef(onHeightChange);
  onHeightChangeRef.current = onHeightChange;
  const entryInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Report the card's natural content height to React Flow so the canvas node
  // grows with the user prompt first, then with each streamed assistant chunk.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || expanded) return;
    const report = () => {
      const height = Math.ceil(card.getBoundingClientRect().height);
      if (height > 0) onHeightChangeRef.current(height);
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(card);
    return () => observer.disconnect();
  }, [expanded]);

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
    // Streaming placeholders are temporary IDs and are not persisted yet.
    // A branch must only point to a message that already exists in IndexedDB.
    const sourceMessage = msgId ? getNodeMessages(conv.id).find((message) => message.id === msgId) : undefined;
    if (!msgId || !sourceMessage || sourceMessage.status) {
      setMenu(null);
      return;
    }

    try {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setMenu({ x: Math.min(window.innerWidth - 150, Math.max(150, rect.left + rect.width / 2)), y: Math.max(86, rect.top - 12), text, msgId });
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
    const payload = quote ? `> ${quote}\n\n${t}` : t;
    setDraft('');
    setQuote('');
    onSend(payload);
  };

  return (
    <>
      <div
        ref={cardRef}
        className={`sl-node nc${active ? ' active' : ''}${editing ? ' editing' : ''}${expanded ? ' expanded' : ''}${editing && getNodeMessages(conv.id).length === 0 ? ' nc-entry-mode nc-entry-shell' : ''}`}
        style={{ height: expanded ? '100%' : editing ? 68 : 'auto' }}
        data-node-id={conv.id}
        onClick={onSelect}
      >
        <div className="nc-head">
          <span className="nc-meta">
            {conv.depth === 0 ? t('主体会话') : `${t('分支探索')} · ${conv.depth}`} · <NodeMessageCount convId={conv.id} /> {t('条消息')}
          </span>
          {streaming && <span className="nc-live">{t('生成中')}</span>}
          {descendantCount > 0 && (
            <button
              className="nc-branch nodrag nc-collapse"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCollapse();
              }}
              title={collapsed ? t('展开下级节点') : t('折叠下级节点')}
              aria-expanded={!collapsed}
              aria-label={collapsed ? `${t('展开下级节点')} · ${descendantCount}` : `${t('折叠下级节点')} · ${descendantCount}`}
            >
              {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
          {active && conv.parentId && (
            <button
              className="nc-branch nodrag"
              onClick={(e) => {
                e.stopPropagation();
                onReturnToParent();
              }}
              title={t("返回上一级，并定位到发起这条分支的位置")}
              aria-label={t("返回上级")}
            >
              <CornerUpLeft size={14} />
            </button>
          )}
          {active && conv.parentId && (
            <button
              className="nc-branch nodrag nc-delete"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              title={t("删除此分支及其所有下级节点")}
              aria-label={t("删除分支")}
            >
              <Trash2 size={14} />
            </button>
          )}
          {active && <NodeBranchButton convId={conv.id} streaming={streaming} onBranch={onBranch} t={t} />}
          {active && <button type="button" className="nc-branch nodrag nc-knowledge-action" disabled={knowledgeGenerating || streaming || getNodeMessages(conv.id).length === 0} onClick={(event) => { event.stopPropagation(); onGenerateKnowledge(); }} title={t('整理本节点知识')} aria-label={t('整理本节点知识')}>{knowledgeGenerating ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />}</button>}
          <button
            type="button"
            className="nc-branch nodrag nc-zoom-node"
            title={expanded ? t("恢复节点大小") : t("展开为聊天窗口")}
            aria-label={expanded ? t("恢复节点大小") : t("展开为聊天窗口")}
            onClick={(event) => {
              event.stopPropagation();
              onZoomToNode();
            }}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>

        <div className="nc-identity" style={{ padding: '0 16px 10px', borderBottom: '1px solid var(--border)', flexShrink: 0, display: editing && !!seed ? 'none' : undefined }}>
          {renaming ? (
            <form
              className="nc-title-form nodrag"
              onSubmit={(event) => {
                event.preventDefault();
                const nextTitle = titleDraft.replace(/\s+/g, ' ').trim();
                if (nextTitle && nextTitle !== getNodeTitle(conv)) onRename(nextTitle);
                setRenaming(false);
              }}
            >
              <input
                autoFocus
                aria-label={t("探索主题名称")}
                value={titleDraft}
                maxLength={48}
                onChange={(event) => setTitleDraft(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Escape') setRenaming(false); }}
              />
              <button type="submit" aria-label={t("保存主题名称")}><Check size={14} /> {t('保存')}</button>
            </form>
          ) : (
            <div className="nc-title-row">
              <div className="nc-title-text"><NodeTitle conv={conv} /></div>
              <button
                type="button"
                className="nc-title-edit nodrag"
                aria-label={t("编辑探索主题名称")}
                title={t("编辑探索主题名称")}
                onClick={(event) => {
                  event.stopPropagation();
                  setTitleDraft(getNodeTitle(conv));
                  setRenaming(true);
                }}
              ><Pencil size={13} /></button>
            </div>
          )}
          {sourcePreview && (
            <div style={{ marginTop: 5, color: 'var(--muted)', fontSize: 11, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              <span style={{ color: 'var(--accent)', fontWeight: 650 }}>{t('分支来源')}</span>
              {' · '}{sourcePreview}
            </div>
          )}
        </div>

        {conv.knowledge && (
          <section className="nc-knowledge" aria-label={t('本节点知识')}>
            <button type="button" className="nc-knowledge-toggle nodrag" aria-expanded={knowledgeExpanded} onClick={(event) => { event.stopPropagation(); setKnowledgeExpanded((value) => !value); }}>
              <span className="nc-knowledge-heading"><BookOpen size={14} />{t('本节点知识')}</span>
              <span className="nc-knowledge-meta">{t('已整理')} · {new Date(conv.knowledge.updatedAt).toLocaleDateString()}</span>
              <ChevronDown size={14} className={knowledgeExpanded ? '' : 'is-collapsed'} />
            </button>
            {knowledgeExpanded && <div className="nc-knowledge-content">
              {knowledgeEditing && knowledgeDraft ? (
                <div className="nc-knowledge-editor nodrag">
                  <label>{t('摘要')}<textarea value={knowledgeDraft.summary} rows={3} onChange={(event) => setKnowledgeDraft((current) => current ? { ...current, summary: event.target.value } : current)} /></label>
                  <label>{t('核心结论')}<textarea value={knowledgeDraft.conclusions.join('\n')} rows={3} placeholder={t('每行一条')} onChange={(event) => setKnowledgeDraft((current) => current ? { ...current, conclusions: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 5) } : current)} /></label>
                  <label>{t('待探索问题')}<textarea value={knowledgeDraft.openQuestions.join('\n')} rows={3} placeholder={t('每行一条')} onChange={(event) => setKnowledgeDraft((current) => current ? { ...current, openQuestions: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 5) } : current)} /></label>
                  <label>{t('关键概念')}<textarea value={knowledgeDraft.concepts.join('\n')} rows={2} placeholder={t('每行一条')} onChange={(event) => setKnowledgeDraft((current) => current ? { ...current, concepts: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 8) } : current)} /></label>
                  <div className="nc-knowledge-editor-actions">
                    <button type="button" onClick={() => { setKnowledgeDraft(conv.knowledge ?? null); setKnowledgeEditing(false); }}>{t('取消')}</button>
                    <button type="button" disabled={!knowledgeDraft.summary.trim()} onClick={() => { onSaveKnowledge({ ...knowledgeDraft, updatedAt: Date.now() }); setKnowledgeEditing(false); }}>{t('保存')}</button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="nc-knowledge-summary">{conv.knowledge.summary}</p>
                  {conv.knowledge.conclusions.length > 0 && <div className="nc-knowledge-group"><strong>{t('核心结论')}</strong><ul>{conv.knowledge.conclusions.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
                  {conv.knowledge.openQuestions.length > 0 && <div className="nc-knowledge-group questions"><strong>{t('待探索问题')}</strong><ul>{conv.knowledge.openQuestions.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
                  {conv.knowledge.concepts.length > 0 && <div className="nc-knowledge-concepts">{conv.knowledge.concepts.map((item, index) => <span key={index}>{item}</span>)}</div>}
                  <div className="nc-knowledge-actions">
                    <button type="button" className="nc-knowledge-refresh nodrag" onClick={(event) => { event.stopPropagation(); setKnowledgeDraft(conv.knowledge ?? null); setKnowledgeEditing(true); }}>{<Pencil size={12} />}{t('编辑')}</button>
                    <button type="button" className="nc-knowledge-refresh nodrag" disabled={knowledgeGenerating || streaming} onClick={(event) => { event.stopPropagation(); onGenerateKnowledge(); }}>{knowledgeGenerating ? <LoaderCircle size={12} className="animate-spin" /> : <Sparkles size={12} />}{t('重新整理')}</button>
                  </div>
                </>
              )}
            </div>}
          </section>
        )}

        {editing ? (
          <>
            <div className="nc-entry-space" aria-hidden="true" />
            <div className={`nc-composer nc-entry-composer${pending ? ' pending' : ''}`} data-composer-id={conv.id}>
              <div className="nc-input">
                <textarea
                  ref={entryInputRef}
                  rows={1}
                  value={draft}
                  placeholder={t("写下你要研究的问题，Enter 开始")}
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
                  {t('开始')}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <NodeMessages convId={conv.id} active={active} focusMessageId={focusMessageId}
              onMouseUp={onMouseUp} emptyLabel={t("这一支还没有对话，从下面开始问。")} />

            {active && (
              <div className="nc-composer">
                {quote && (
                  <div className="nc-quote">
                    <span>{quote.length > 46 ? `${quote.slice(0, 46)}…` : quote}</span>
                    <button onClick={() => setQuote('')} title={t("取消引用")}>
                      <X size={14} />
                    </button>
                  </div>
                )}
                <div className="nc-input">
                  <textarea
                    rows={1}
                    value={draft}
                    placeholder={t("继续追问，Enter 发送")}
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
                    <Send size={14} /> {streaming ? t('生成中') : t('发送')}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {menu &&
        createPortal(
          <div className="sel-menu" style={{ left: menu.x, top: menu.y }}>
            <div className="sel-menu-heading"><span>{t('已选中知识点')}</span><span>{menu.text.length} / 800</span></div>
            <button className="sel-menu-quote" onClick={() => { setQuote(menu.text); setMenu(null); }}>
              <BookOpen size={15} /><span>{t('引用到输入框')}</span>
            </button>
            <button className="sel-menu-dive" onClick={() => {
              const payload = `${t('请就下面这段内容展开深入讲解，先说明它为什么重要，再讲清机制和边界：')}\n\n${menu.text}`;
              setMenu(null);
              onDiveIn(menu.msgId, payload, menu.text);
            }}>
              <GitBranch size={15} /><span>{t('从这里继续探索')}</span><span className="sel-menu-arrow">↗</span>
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export default memo(NodeCard);
