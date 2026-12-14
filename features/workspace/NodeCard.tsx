import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getNodeMessages, subscribeNodeMessages } from '@/features/workspace/nodeMessageStore';
import { Check, ChevronDown, ChevronRight, CornerUpLeft, GitBranch, Maximize2, Pencil, Send, Trash2, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { DEFAULT_TITLE } from '@/types';
import MarkdownContent from '@/features/workspace/MarkdownContent';
import type { Conversation } from '@/types';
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
  onDiveIn: (msgId: string | null, text: string) => void;
  onBranch: () => void;
  onCommitEdit: (text: string) => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  onRename: (title: string) => void;
  collapsed: boolean;
  descendantCount: number;
  onToggleCollapse: () => void;
  onZoomToNode: () => void;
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

function NodeTitle({ conv }: { conv: Conversation }) {
  const messages = useNodeMessages(conv.id);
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
    if (!msgId || msgId.startsWith('tmp-')) {
      setMenu(null);
      return;
    }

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
    const payload = quote ? `> ${quote}\n\n${t}` : t;
    setDraft('');
    setQuote('');
    onSend(payload);
  };

  return (
    <>
      <div
        ref={cardRef}
        className={`sl-node nc${active ? ' active' : ''}${editing ? ' editing' : ''}${editing && !!seed ? ' nc-entry-mode nc-entry-shell' : ''}`}
        style={{ height: editing ? 68 : 'auto' }}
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
          {!streaming && active && messages.length > 0 && (
            <button
              className="nc-branch nodrag"
              onClick={(e) => {
                e.stopPropagation();
                onBranch();
              }}
              title={t("从这条会话最后一条回答继续开一支")}
              aria-label={t("分支")}
            >
              <GitBranch size={14} />
            </button>
          )}
          <button
            type="button"
            className="nc-branch nodrag nc-zoom-node"
            title={t("放大并居中节点")}
            aria-label={t("放大并居中节点")}
            onClick={(event) => {
              event.stopPropagation();
              onZoomToNode();
            }}
          >
            <Maximize2 size={14} />
          </button>
        </div>

        <div className="nc-identity" style={{ padding: '0 16px 10px', borderBottom: '1px solid var(--border)', flexShrink: 0, display: editing && messages.length === 0 ? 'none' : undefined }}>
          {renaming ? (
            <form
              className="nc-title-form nodrag"
              onSubmit={(event) => {
                event.preventDefault();
                const nextTitle = titleDraft.replace(/\s+/g, ' ').trim();
                if (nextTitle && nextTitle !== nodeTitle) onRename(nextTitle);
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
                  setTitleDraft(nodeTitle);
                  setRenaming(true);
                }}
              ><Pencil size={13} /></button>
            </div>
          )}
          {sourcePreview && (
            <div style={{ marginTop: 5, color: 'var(--muted)', fontSize: 11, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{t('来源')}</span>
              {' · '}{sourcePreview}
            </div>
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
            <NodeMessages
              convId={conv.id}
              active={active}
              focusMessageId={focusMessageId}
              onMouseUp={onMouseUp}
            />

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
            <button
              onClick={() => {
                setQuote(menu.text);
                setMenu(null);
              }}
            >
              {t('引用')}
            </button>
            <button
              onClick={() => {
                const payload = `${t('请就下面这段内容展开深入讲解，先说明它为什么重要，再讲清机制和边界：')}\n\n${menu.text}`;
                setMenu(null);
                onDiveIn(menu.msgId, payload);
              }}
            >
              {t('深入了解')}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export default memo(NodeCard);
