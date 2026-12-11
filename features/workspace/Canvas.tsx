import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import NodeCard from '@/features/workspace/NodeCard';
import { Button } from '@/components/ui/button';
import { db } from '@/lib/db';
import type { Conversation, Message } from '@/types';

const CARD_W = 440;
const CARD_H = 540;
const GAP_X = 104;
const GAP_Y = 84;

interface Props {
  convs: Conversation[];
  msgs: Record<string, Message[]>;
  activeId: string | null;
  streamingId: string | null;
  fitKey: string | null;
  editingId: string | null;
  focusId: string | null;
  focusMessage: { convId: string; msgId: string } | null;
  seed: { id: string; text: string } | null;
  onSelect: (id: string) => void;
  onReturnToParent: (conv: Conversation) => void;
  onSend: (convId: string, text: string) => void;
  onDiveIn: (conv: Conversation, msgId: string | null, text: string) => void;
  onBranch: (conv: Conversation) => void;
  onCommitEdit: (id: string, text: string, ask: boolean) => void;
  onCancelEdit: () => void;
}

interface Pos {
  x: number;
  y: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * 第一个子节点沿同一列向下（主干继续），其余子节点另起一列向右（旁枝深入）。
 */
function layoutTree(
  convs: Conversation[], cardW: number, cardH: number,
): { pos: Map<string, Pos>; width: number; height: number; nodeHeights: Map<string, number> } {
  const pos = new Map<string, Pos>();
  const byParent = new Map<string | null, Conversation[]>();
  for (const c of convs) {
    const arr = byParent.get(c.parentId) ?? [];
    arr.push(c);
    byParent.set(c.parentId, arr);
  }
  for (const arr of byParent.values()) arr.sort((a, b) => a.createdAt - b.createdAt);

  const cursorY: number[] = [];
  const nodeHeights = new Map<string, number>();
  // 每个节点使用固定布局槽位。激活会话只改变卡片内部内容，不推动整棵树重新排位。
  const visit = (node: Conversation, col: number) => {
    const y = cursorY[col] ?? 0;
    const nodeHeight = cardH;
    nodeHeights.set(node.id, nodeHeight);
    pos.set(node.id, { x: col * (cardW + GAP_X), y });
    cursorY[col] = y + nodeHeight + GAP_Y;

    const kids = byParent.get(node.id) ?? [];
    // 每个新分支都从父节点右侧展开；同一父节点的多个分支在右侧纵向排列。
    kids.forEach((kid) => visit(kid, col + 1));
  };

  const roots = byParent.get(null) ?? [];
  roots.forEach((r) => visit(r, 0));

  let maxX = 0;
  let maxY = 0;
  for (const [id, p] of pos.entries()) {
    maxX = Math.max(maxX, p.x + cardW);
    maxY = Math.max(maxY, p.y + (nodeHeights.get(id) ?? cardH));
  }
  return { pos, width: maxX, height: maxY, nodeHeights };
}

export default function Canvas({
  convs,
  msgs,
  activeId,
  streamingId,
  fitKey,
  editingId,
  focusId,
  focusMessage,
  seed,
  onSelect,
  onReturnToParent,
  onSend,
  onDiveIn,
  onBranch,
  onCommitEdit,
  onCancelEdit,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();
  const [tf, setTf] = useState({ x: 48, y: 32, k: 0.85 });
  const [cardSize, setCardSize] = useState({ width: CARD_W, height: CARD_H });
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const reportNodeHeight = useCallback((id: string, height: number) => {
    setMeasuredHeights((current) => current[id] === height ? current : { ...current, [id]: height });
  }, []);
  const [nodeOffsets, setNodeOffsets] = useState<Record<string, Pos>>({});
  const nodeOffsetsRef = useRef<Record<string, Pos>>({});
  const [layoutRootId, setLayoutRootId] = useState<string | null>(null);
  const [isDraggingNode, setIsDraggingNode] = useState(false);
  const [isCameraAnimating, setIsCameraAnimating] = useState(false);
  const cameraAnimationTimer = useRef<number | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const drag = useRef<{ mode: 'pan' | 'node' | null; id: string | null; ids: string[]; origins: Record<string, Pos>; sx: number; sy: number; ox: number; oy: number; scale: number }>({ mode: null, id: null, ids: [], origins: {}, sx: 0, sy: 0, ox: 0, oy: 0, scale: 1 });
  const dragFrame = useRef<number | null>(null);
  const pendingOffsets = useRef<Record<string, Pos> | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const compact = rect.width < 700;
      setCardSize({
        width: compact ? Math.max(300, Math.min(360, rect.width - 28)) : CARD_W,
        height: compact ? Math.max(420, Math.min(520, rect.height - 132)) : CARD_H,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let cancelled = false;
    setLayoutRootId(null);
    setNodeOffsets({});
    setSelectedNodeIds([]);
    nodeOffsetsRef.current = {};
    if (!fitKey || !convs.length || convs.some((conv) => conv.rootId !== fitKey)) return;
    db.canvasLayouts.get(fitKey).then((saved) => {
      if (cancelled) return;
      const validIds = new Set(convs.map((conv) => conv.id));
      const restored = Object.fromEntries(
        Object.entries(saved?.nodeOffsets ?? {}).filter(([id]) => validIds.has(id)),
      );
      nodeOffsetsRef.current = restored;
      setNodeOffsets(restored);
      setLayoutRootId(fitKey);
    }).catch((error) => {
      console.error('Failed to restore canvas layout:', error);
      if (!cancelled) setLayoutRootId(fitKey);
    });
    return () => { cancelled = true; };
  }, [fitKey, convs]);

  const cardW = cardSize.width;
  const cardH = cardSize.height;
  const { pos: basePos, width, height, nodeHeights } = useMemo(
    () => layoutTree(convs, cardW, cardH),
    [convs, cardW, cardH],
  );

  // 用户手动摆放的节点视为固定障碍；新节点自动寻找同列的空闲位置。
  // 只调整自动布局节点的纵向位置，不改变父子关系和列级分支结构。
  const pos = useMemo(() => {
    const next = new Map<string, Pos>();
    const occupied: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
    const ordered = [...basePos.entries()].sort((a, b) => {
      const dy = a[1].y - b[1].y;
      return Math.abs(dy) > 1 ? dy : a[1].x - b[1].x;
    });

    // 先登记手动移动的节点，确保自动布局不会覆盖用户已经整理好的位置。
    for (const [id, point] of ordered) {
      const offset = nodeOffsets[id];
      if (!offset) continue;
      const fixed = { x: point.x + offset.x, y: point.y + offset.y };
      next.set(id, fixed);
      occupied.push({
        id,
        x: fixed.x,
        y: fixed.y,
        width: cardW,
        height: nodeHeights.get(id) ?? cardH,
      });
    }

    for (const [id, point] of ordered) {
      if (nodeOffsets[id]) continue;
      const nodeHeight = nodeHeights.get(id) ?? cardH;
      let candidate = { x: point.x, y: point.y };
      let attempts = 0;
      while (attempts++ < 1000) {
        const collisions = occupied.filter((other) =>
          candidate.x < other.x + other.width &&
          candidate.x + cardW > other.x &&
          candidate.y < other.y + other.height &&
          candidate.y + nodeHeight > other.y
        );
        if (!collisions.length) break;
        candidate = {
          x: candidate.x,
          y: Math.max(...collisions.map((item) => item.y + item.height)) + GAP_Y,
        };
      }
      next.set(id, candidate);
      occupied.push({
        id,
        x: candidate.x,
        y: candidate.y,
        width: cardW,
        height: nodeHeight,
      });
    }
    return next;
  }, [basePos, nodeOffsets, nodeHeights, cardW, cardH]);

  const worldWidth = Math.max(width, ...[...pos.entries()].map(([id, point]) => point.x + cardW));
  const worldHeight = Math.max(height, ...[...pos.entries()].map(([id, point]) => point.y + (nodeHeights.get(id) ?? cardH)));

  const updateCamera = (next: { x: number; y: number; k: number }, animated = false) => {
    if (!animated || reduceMotion) {
      setIsCameraAnimating(false);
      if (cameraAnimationTimer.current !== null) {
        window.clearTimeout(cameraAnimationTimer.current);
        cameraAnimationTimer.current = null;
      }
      setTf(next);
      return;
    }
    if (cameraAnimationTimer.current !== null) window.clearTimeout(cameraAnimationTimer.current);
    setIsCameraAnimating(true);
    setTf(next);
    cameraAnimationTimer.current = window.setTimeout(() => {
      setIsCameraAnimating(false);
      cameraAnimationTimer.current = null;
    }, 520);
  };

  useEffect(() => () => {
    if (cameraAnimationTimer.current !== null) window.clearTimeout(cameraAnimationTimer.current);
  }, []);

  const fit = (animated = false) => {
    const el = ref.current;
    if (!el || !pos.size) return;
    const rect = el.getBoundingClientRect();
    const points = [...pos.entries()];
    const minX = Math.min(...points.map(([, p]) => p.x));
    const minY = Math.min(...points.map(([, p]) => p.y));
    const maxX = Math.max(...points.map(([id, p]) => p.x + cardW));
    const maxY = Math.max(...points.map(([id, p]) => p.y + (nodeHeights.get(id) ?? cardH)));
    const boundsW = Math.max(cardW, maxX - minX);
    const boundsH = Math.max(cardH, maxY - minY);
    const padding = 96;
    const k = clamp(Math.min((rect.width - padding * 2) / boundsW, (rect.height - padding * 2) / boundsH), 0.2, 1);
    updateCamera({
      x: (rect.width - boundsW * k) / 2 - minX * k,
      y: (rect.height - boundsH * k) / 2 - minY * k,
      k,
    }, animated);
  };

  const centerActive = () => {
    const el = ref.current;
    const point = activeId ? pos.get(activeId) : null;
    if (!el || !point) return;
    const rect = el.getBoundingClientRect();
    const nodeHeight = nodeHeights.get(activeId!) ?? cardH;
    updateCamera({
      ...tf,
      x: rect.width / 2 - (point.x + cardW / 2) * tf.k,
      y: rect.height / 2 - (point.y + nodeHeight / 2) * tf.k,
    }, true);
  };

  const fitRootRef = useRef<string | null>(null);
  const centeredRef = useRef<string | null>(null);

  // 切换学习树：等这棵树的数据真正加载进来，再适应视图
  useEffect(() => {
    if (!fitKey || !convs.length || layoutRootId !== fitKey) return;
    if (convs.some((c) => c.rootId !== fitKey)) return;
    if (fitRootRef.current === fitKey) return;
    if (focusId === fitKey) {
      fitRootRef.current = fitKey;
      return;
    }
    fit();
    fitRootRef.current = fitKey;
  }, [fitKey, convs, focusId, layoutRootId, pos, nodeHeights]);

  // 新建的会话落位：把它摆到画布正中间，输入框的飞行终点就在屏幕中央
  useLayoutEffect(() => {
    if (!focusId) {
      centeredRef.current = null;
      return;
    }
    if (centeredRef.current === focusId) return;
    const el = ref.current;
    const p = pos.get(focusId);
    if (!el || !p) return;
    const rect = el.getBoundingClientRect();
    const entryHeight = 190;
    const k = clamp(Math.min(1, (rect.height - 80) / entryHeight), 0.6, 1);
    setTf({
      x: (rect.width - cardW * k) / 2 - p.x * k,
      y: (rect.height - entryHeight * k) / 2 - p.y * k,
      k,
    });
    centeredRef.current = focusId;
  }, [focusId, pos]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement)?.closest('.sl-node')) return;
      e.preventDefault();
      setIsCameraAnimating(false);
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setTf((t) => {
        const k = clamp(t.k * Math.exp(-e.deltaY * 0.0016), 0.15, 1.6);
        return { k, x: mx - ((mx - t.x) * k) / t.k, y: my - ((my - t.y) * k) / t.k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setIsCameraAnimating(false);
    const target = e.target as HTMLElement;
    const nodeHeader = target.closest<HTMLElement>('.nc-head');
    const nodeFrame = nodeHeader?.closest<HTMLElement>('.node-frame');
    const nodeId = nodeFrame?.querySelector<HTMLElement>('[data-node-id]')?.dataset.nodeId;
    if (nodeHeader && nodeId && !target.closest('button, input, textarea, a, [data-no-drag]')) {
      const point = pos.get(nodeId);
      if (!point) return;
      if (e.shiftKey) {
        // Shift + 点击标题栏可增减多选，不启动拖动。
        setSelectedNodeIds((current) => current.includes(nodeId)
          ? current.filter((id) => id !== nodeId)
          : [...current, nodeId]);
        e.preventDefault();
        return;
      }
      const groupIds = selectedNodeIds.includes(nodeId) ? selectedNodeIds : [nodeId];
      if (!selectedNodeIds.includes(nodeId)) setSelectedNodeIds([nodeId]);
      onSelect(nodeId);
      setIsDraggingNode(true);
      drag.current = {
        mode: 'node',
        id: nodeId,
        ids: groupIds,
        // Use the node's actual rendered position as the drag origin. A node may
        // have been auto-shifted by collision avoidance even when it has no saved offset.
        origins: Object.fromEntries(groupIds.map((id) => {
          const rendered = pos.get(id);
          const base = basePos.get(id);
          return [id, rendered && base
            ? { x: rendered.x - base.x, y: rendered.y - base.y }
            : nodeOffsets[id] ?? { x: 0, y: 0 }] as const;
        })),
        sx: e.clientX,
        sy: e.clientY,
        ox: 0,
        oy: 0,
        // Freeze the zoom factor for this gesture so camera updates cannot
        // change the pointer-to-world coordinate conversion mid-drag.
        scale: tf.k,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (target.closest('.sl-node, button, input, textarea, a, [data-no-pan]')) return;
    drag.current = { mode: 'pan', id: null, ids: [], origins: {}, sx: e.clientX, sy: e.clientY, ox: tf.x, oy: tf.y, scale: tf.k };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const current = drag.current;
    if (!current.mode) return;
    if (current.mode === 'node' && current.id) {
      const dx = (e.clientX - current.sx) / current.scale;
      const dy = (e.clientY - current.sy) / current.scale;
      const next = { ...nodeOffsetsRef.current };
      for (const id of current.ids) {
        const origin = current.origins[id] ?? { x: 0, y: 0 };
        next[id] = { x: origin.x + dx, y: origin.y + dy };
      }
      // Pointer events can arrive faster than the display refresh rate. Keep only
      // the latest position and commit once per animation frame.
      pendingOffsets.current = next;
      if (dragFrame.current === null) {
        dragFrame.current = window.requestAnimationFrame(() => {
          dragFrame.current = null;
          const pending = pendingOffsets.current;
          if (!pending) return;
          nodeOffsetsRef.current = pending;
          setNodeOffsets(pending);
          pendingOffsets.current = null;
        });
      }
      return;
    }
    setTf((t) => ({ ...t, x: current.ox + (e.clientX - current.sx), y: current.oy + (e.clientY - current.sy) }));
  };

  const endDrag = () => {
    const current = drag.current;
    if (dragFrame.current !== null) {
      window.cancelAnimationFrame(dragFrame.current);
      dragFrame.current = null;
    }
    if (pendingOffsets.current) {
      nodeOffsetsRef.current = pendingOffsets.current;
      setNodeOffsets(pendingOffsets.current);
      pendingOffsets.current = null;
    }
    if (current.mode === 'node' && layoutRootId && layoutRootId === fitKey) {
      void db.canvasLayouts.put({
        rootId: layoutRootId,
        nodeOffsets: nodeOffsetsRef.current,
        updatedAt: Date.now(),
      }).catch((error) => console.error('Failed to save canvas layout:', error));
    }
    drag.current.mode = null;
    drag.current.id = null;
    drag.current.ids = [];
    drag.current.origins = {};
    setIsDraggingNode(false);
  };

  const edges = convs
    .filter((c) => c.parentId && pos.has(c.id) && pos.has(c.parentId))
    .map((c) => {
      const p = pos.get(c.parentId!)!;
      const q = pos.get(c.id)!;
      const parentHeight = nodeHeights.get(c.parentId!) ?? cardH;
      const childHeight = nodeHeights.get(c.id) ?? cardH;
      const parentCenterX = p.x + cardW / 2;
      const childCenterX = q.x + cardW / 2;
      const sameColumn = Math.abs(parentCenterX - childCenterX) < 1;

      let d: string;
      if (sameColumn && q.y >= p.y + parentHeight) {
        // 主干连接：从父节点底部进入子节点顶部，保持路径在节点列内。
        const sx = parentCenterX;
        const sy = p.y + parentHeight;
        const tx = childCenterX;
        const ty = q.y;
        const bend = Math.min(48, Math.max(24, (ty - sy) * 0.35));
        d = `M ${sx} ${sy} C ${sx} ${sy + bend}, ${tx} ${ty - bend}, ${tx} ${ty}`;
      } else {
        // 分支连接：先从相对的节点侧边离开，再经两列之间的通道进入目标节点。
        // 控制点始终落在节点间隙，避免旧式大弧线横穿其他节点内容。
        const goesRight = childCenterX >= parentCenterX;
        const sx = goesRight ? p.x + cardW : p.x;
        const tx = goesRight ? q.x : q.x + cardW;
        const sy = p.y + parentHeight / 2;
        const ty = q.y + childHeight / 2;
        const laneX = (sx + tx) / 2;
        const bend = Math.max(32, Math.abs(tx - sx) * 0.42);
        const c1x = goesRight ? Math.min(laneX, sx + bend) : Math.max(laneX, sx - bend);
        const c2x = goesRight ? Math.max(laneX, tx - bend) : Math.min(laneX, tx + bend);
        d = `M ${sx} ${sy} C ${c1x} ${sy}, ${c2x} ${ty}, ${tx} ${ty}`;
      }
      return { id: c.id, d, branchPoint: Boolean(c.branchMessageId) };
    });

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      className={`canvas${isDraggingNode ? ' is-dragging-node' : ''}`}
    >
      <div className="canvas-hint">滚轮缩放 · 空白处拖拽平移 · 选中文字可「引用 / 深入了解」</div>
      <div className="canvas-tools">
        {selectedNodeIds.length > 1 && <Button variant="outline" size="sm" onClick={() => setSelectedNodeIds([])}>清除多选 · {selectedNodeIds.length}</Button>}
        <Button variant="outline" size="sm" onClick={centerActive} disabled={!activeId}>定位当前</Button>
        <Button variant="outline" size="sm" onClick={() => fit(true)}>适应视图</Button>
      </div>

      <div
        className={`canvas-world${isCameraAnimating ? ' is-camera-animating' : ''}`}
        style={{ transform: `translate(${tf.x}px, ${tf.y}px) scale(${tf.k})`, width: worldWidth, height: worldHeight }}
      >
        <svg className="canvas-edges" width={worldWidth} height={worldHeight}>
          {edges.map((e) => isDraggingNode ? (
            <path key={e.id} d={e.d} className={e.branchPoint ? 'edge branch' : 'edge'} />
          ) : (
            <motion.path
              key={e.id}
              d={e.d}
              animate={{ d: e.d }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className={e.branchPoint ? 'edge branch' : 'edge'}
            />
          ))}
        </svg>

        {convs.map((c) => {
          const p = pos.get(c.id);
          if (!p) return null;
          return (
            <motion.div
              key={c.id}
              layout={isDraggingNode ? false : 'position'}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduceMotion
                ? { duration: 0 }
                : {
                    layout: isDraggingNode ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 36, mass: 0.85 },
                    opacity: { duration: 0.18, ease: 'easeOut' },
                    y: { duration: 0.18, ease: 'easeOut' },
                  }}
              className={`node-frame${c.id === focusId ? ' focus-target' : ''}${selectedNodeIds.includes(c.id) ? ' is-selected' : ''}`}
              style={{ left: p.x, top: p.y, width: cardW, height: cardH }}
            >
              <NodeCard
                conv={c}
                messages={msgs[c.id] ?? []}
                active={c.id === activeId}
                streaming={c.id === streamingId}
                editing={c.id === editingId}
                focusMessageId={focusMessage?.convId === c.id ? focusMessage.msgId : null}
                pending={c.id === editingId && !(seed && seed.id === c.id)}
                seed={seed && seed.id === c.id ? seed.text : undefined}
                onSelect={() => onSelect(c.id)}
                onReturnToParent={() => onReturnToParent(c)}
                onSend={(text) => onSend(c.id, text)}
                onDiveIn={(msgId, text) => onDiveIn(c, msgId, text)}
                onBranch={() => onBranch(c)}
                onCommitEdit={(text) => onCommitEdit(c.id, text, true)}
                onCancelEdit={onCancelEdit}
                onHeightChange={reportNodeHeight}
              />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
