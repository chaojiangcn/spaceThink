'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Handle,
  MiniMap,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type NodeProps,
  type ReactFlowInstance,
  type Viewport,
} from '@xyflow/react';
import { LocateFixed, Search, Workflow, X, ZoomIn, ZoomOut } from 'lucide-react';
import NodeCard from '@/features/workspace/NodeCard';
import { getNodeMessages, setNodeMessages } from '@/features/workspace/nodeMessageStore';
import { Button } from '@/components/ui/button';
import { db } from '@/lib/db';
import type { Conversation, Message } from '@/types';
import { useLocale } from '@/lib/locale';

const CARD_W = 440;
const CARD_H = 540;
const GAP_X = 104;
const GAP_Y = 84;
const NODE_ORIGIN: [number, number] = [0, 0];

interface Props {
  convs: Conversation[];
  msgs: Record<string, Message[]>;
  activeId: string | null;
  streamingIds: Record<string, boolean>;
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
  onDelete: (conv: Conversation) => void;
  onRename: (convId: string, title: string) => void;
}

interface Pos {
  x: number;
  y: number;
}

interface CanvasNodeData {
  [key: string]: unknown;
  conv: Conversation;
  active: boolean;
  streaming: boolean;
  editing: boolean;
  focusMessageId: string | null;
  sourcePreview?: string;
  seed?: string;
  pending: boolean;
  focusTarget: boolean;
  collapsed: boolean;
  descendantCount: number;
  onToggleCollapse: () => void;
  onZoomToNode: () => void;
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
  pathActive: boolean;
  rootNode: boolean;
  expanded: boolean;
}

type CanvasNode = Node<CanvasNodeData, 'conversation'>;

function ConversationNode({ data }: NodeProps<CanvasNode>) {
  return (
    <div
      className={`node-frame${data.active ? ' active' : ''}${data.focusTarget ? ' focus-target' : ''}${data.pathActive ? ' path-active' : ''}${data.rootNode ? ' root-node' : ''}${data.expanded ? ' expanded' : ''}`}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'visible' }}
    >
      <Handle type="target" position={Position.Left} className="canvas-handle" isConnectable={false} />
      <NodeCard
        conv={data.conv}
        active={data.active}
        streaming={data.streaming}
        editing={data.editing}
        focusMessageId={data.focusMessageId}
        sourcePreview={data.sourcePreview}
        pending={data.pending}
        seed={data.seed}
        onSelect={data.onSelect}
        onReturnToParent={data.onReturnToParent}
        onSend={data.onSend}
        onHeightChange={data.onHeightChange}
        onDiveIn={data.onDiveIn}
        onBranch={data.onBranch}
        onCommitEdit={data.onCommitEdit}
        onCancelEdit={data.onCancelEdit}
        onDelete={data.onDelete}
        onRename={data.onRename}
        collapsed={data.collapsed}
        descendantCount={data.descendantCount}
        onToggleCollapse={data.onToggleCollapse}
        onZoomToNode={data.onZoomToNode}
        expanded={data.expanded}
      />
      <Handle type="source" position={Position.Right} className="canvas-handle" isConnectable={false} />
    </div>
  );
}

const nodeTypes = { conversation: ConversationNode };

// A stream chunk changes only the active conversation's message array.
// Preserve the other nodes' data objects so React Flow does not needlessly
// reconcile every conversation card on every chunk.
function sameNodeCardInputs(a: CanvasNodeData, b: CanvasNodeData) {
  return a.conv === b.conv
    && a.active === b.active
    && a.streaming === b.streaming
    && a.editing === b.editing
    && a.focusMessageId === b.focusMessageId
    && a.sourcePreview === b.sourcePreview
    && a.pending === b.pending
    && a.seed === b.seed
    && a.focusTarget === b.focusTarget
    && a.collapsed === b.collapsed
    && a.descendantCount === b.descendantCount
    && a.pathActive === b.pathActive
    && a.rootNode === b.rootNode
    && a.expanded === b.expanded;
}

function fuzzyTextScore(query: string, value: string): number {
  if (!query || !value) return Number.POSITIVE_INFINITY;
  const q = query.toLocaleLowerCase().trim();
  const v = value.toLocaleLowerCase().trim();
  if (v === q) return 0;
  if (v.startsWith(q)) return 1;
  const containsAt = v.indexOf(q);
  if (containsAt >= 0) return 2 + containsAt / 100;

  // Ordered-character matching supports partial and slightly imprecise queries,
  // including Chinese input where word segmentation is not reliable.
  let cursor = 0;
  let first = -1;
  let last = -1;
  for (const char of q) {
    const found = v.indexOf(char, cursor);
    if (found < 0) return Number.POSITIVE_INFINITY;
    if (first < 0) first = found;
    last = found;
    cursor = found + 1;
  }
  const orderedScore = 4 + (last - first - q.length) / 20 + first / 100;

  // Allow a small number of character substitutions/omissions for longer
  // queries, so a minor typo still produces useful title suggestions.
  if (q.length >= 3) {
    const a = [...q];
    const b = [...v];
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      const current = [i];
      for (let j = 1; j <= b.length; j += 1) {
        current[j] = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
      }
      previous = current;
    }
    const distance = previous[b.length];
    const allowedDistance = q.length >= 6 ? 2 : 1;
    if (distance <= allowedDistance) return 5 + distance;
  }
  return orderedScore;

}

function layoutTree(convs: Conversation[], cardW: number, cardH: number, measuredHeights: Record<string, number>) {
  const pos = new Map<string, Pos>();
  const byParent = new Map<string | null, Conversation[]>();
  const byId = new Map(convs.map((conv) => [conv.id, conv]));

  for (const conv of convs) {
    const siblings = byParent.get(conv.parentId) ?? [];
    siblings.push(conv);
    byParent.set(conv.parentId, siblings);
  }
  for (const siblings of byParent.values()) {
    siblings.sort((a, b) => a.createdAt - b.createdAt);
  }

  // 先计算每棵子树占用的垂直空间，再把父节点放在所有子节点组的中心。
  // 这样同一分支的后代会作为整体占位，不会被其他分支插入列间空隙。
  const subtreeHeights = new Map<string, number>();
  const ownHeights = new Map<string, number>();
  const heightOf = (node: Conversation) => Math.max(
    1,
    measuredHeights[node.id] ?? cardH,
  );
  const measure = (node: Conversation): number => {
    const ownHeight = heightOf(node);
    ownHeights.set(node.id, ownHeight);
    const children = byParent.get(node.id) ?? [];
    if (!children.length) {
      subtreeHeights.set(node.id, ownHeight);
      return ownHeight;
    }
    const childrenHeight = children.reduce((total, child) => total + measure(child), 0)
      + GAP_Y * (children.length - 1);
    const height = Math.max(ownHeight, childrenHeight);
    subtreeHeights.set(node.id, height);
    return height;
  };

  const place = (node: Conversation, depth: number, top: number) => {
    const subtreeHeight = subtreeHeights.get(node.id) ?? heightOf(node);
    const ownHeight = ownHeights.get(node.id) ?? heightOf(node);
    pos.set(node.id, {
      x: depth * (cardW + GAP_X),
      y: top + (subtreeHeight - ownHeight) / 2,
    });

    const children = byParent.get(node.id) ?? [];
    const childrenHeight = children.reduce(
      (total, child) => total + (subtreeHeights.get(child.id) ?? heightOf(child)),
      0,
    ) + GAP_Y * Math.max(0, children.length - 1);
    let childTop = top + (subtreeHeight - childrenHeight) / 2;
    for (const child of children) {
      place(child, depth + 1, childTop);
      childTop += (subtreeHeights.get(child.id) ?? heightOf(child)) + GAP_Y;
    }
  };

  let rootTop = 0;
  for (const root of byParent.get(null) ?? []) {
    const height = measure(root);
    place(root, 0, rootTop);
    rootTop += height + GAP_Y;
  }

  // 兼容历史数据中缺少父节点的孤立节点，避免节点从画布中消失。
  for (const conv of convs) {
    if (pos.has(conv.id)) continue;
    const parent = conv.parentId ? byId.get(conv.parentId) : undefined;
    const parentPos = parent ? pos.get(parent.id) : undefined;
    pos.set(conv.id, {
      x: parentPos ? parentPos.x + cardW + GAP_X : 0,
      y: rootTop,
    });
    rootTop += heightOf(conv) + GAP_Y;
  }
  return pos;
}

export default function Canvas({
  convs,
  msgs,
  activeId,
  streamingIds,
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
  onDelete,
  onRename,
}: Props) {
  const { t } = useLocale();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const flowRef = useRef<ReactFlowInstance<CanvasNode, Edge> | null>(null);
  const [cardSize, setCardSize] = useState({ width: CARD_W, height: CARD_H });
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const preExpandViewportRef = useRef<Viewport | null>(null);
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const nodesRef = useRef<CanvasNode[]>([]);
  nodesRef.current = nodes;
  const knownConversationIdsRef = useRef<Set<string>>(new Set());
  const initializedPlacementRootRef = useRef<string | null>(null);
  const placementInitializedAtRef = useRef<number | null>(null);
  const autoPlacedChildIdsRef = useRef<Set<string>>(new Set());
  // nodeHeights tracks the live DOM measurement used to size each React Flow
  // node. layoutHeights is a stable layout snapshot: while a node streams, its
  // visible card may grow but sibling positions are not recalculated per chunk.
  const [nodeHeights, setNodeHeights] = useState<Record<string, number>>({});
  const [layoutHeights, setLayoutHeights] = useState<Record<string, number>>({});
  const previousStreamingIdsRef = useRef<Record<string, boolean>>(streamingIds);
  const pendingHeightCommitRef = useRef<Set<string>>(new Set());
  const previousBaseLayoutRef = useRef<{ rootId: string | null; positions: Map<string, Pos> } | null>(null);
  const [nodeOffsets, setNodeOffsets] = useState<Record<string, Pos>>({});
  const nodeOffsetsRef = useRef<Record<string, Pos>>({});
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<string[]>([]);
  const [layoutRootId, setLayoutRootId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [searchStatus, setSearchStatus] = useState('');
  const [savedViewport, setSavedViewport] = useState<{ rootId: string; viewport: Viewport } | null>(null);
  const viewportRef = useRef<{ rootId: string; viewport: Viewport } | null>(null);
  const fitRootRef = useRef<string | null>(null);
  const centeredRef = useRef<string | null>(null);
  const [zoomPercent, setZoomPercent] = useState(100);

  /**
   * 将 React Flow 的 zoom 同步为百分比展示。
   * @param {number} zoom React Flow viewport.zoom
   */
  const syncZoomPercent = useCallback((zoom: number) => {
    setZoomPercent(Math.round(zoom * 100));
  }, []);

  const cardW = cardSize.width;
  const cardH = cardSize.height;
  // Keep live DOM measurements separate from stable tree-layout heights.
  // The nodes-sync effect applies live measurements; layout slots are committed
  // separately so a streamed response does not reflow siblings on every chunk.
  const updateNodeHeight = useCallback((id: string, height: number) => {
    setNodeHeights((current) => (
      Math.abs((current[id] ?? 0) - height) < 1
        ? current
        : { ...current, [id]: height }
    ));
    // Non-streaming content can update its layout slot immediately. Streaming
    // content is committed once when generation ends, not on every token.
    // Expanded and inline-editing dimensions are temporary presentation states,
    // not the node's canonical tree-layout height.
    if (!streamingIds[id] && id !== expandedNodeId && id !== editingId) {
      setLayoutHeights((current) => (
        Math.abs((current[id] ?? 0) - height) < 1
          ? current
          : { ...current, [id]: height }
      ));
    }
  }, [streamingIds, expandedNodeId, editingId]);
  const basePos = useMemo(
    () => layoutTree(convs, cardW, cardH, layoutHeights),
    [convs, cardW, cardH, layoutHeights],
  );

  useEffect(() => {
    const previousStreamingIds = previousStreamingIdsRef.current;
    for (const [id, wasStreaming] of Object.entries(previousStreamingIds)) {
      if (wasStreaming && !streamingIds[id]) pendingHeightCommitRef.current.add(id);
    }
    previousStreamingIdsRef.current = streamingIds;

    const completedIds = [...pendingHeightCommitRef.current].filter(
      (id) => !streamingIds[id] && nodeHeights[id] > 0,
    );
    if (!completedIds.length) return;

    setLayoutHeights((current) => {
      let changed = false;
      const nextHeights = { ...current };
      for (const id of completedIds) {
        const height = nodeHeights[id];
        if (Math.abs((current[id] ?? 0) - height) < 1) continue;
        nextHeights[id] = height;
        changed = true;
      }
      return changed ? nextHeights : current;
    });
    for (const id of completedIds) pendingHeightCommitRef.current.delete(id);
  }, [streamingIds, nodeHeights]);

  // Layout-height changes may move the canonical tree. Rebase saved drag
  // offsets before paint so manually positioned nodes keep their canvas
  // coordinates instead of jumping with the new tree geometry.
  useLayoutEffect(() => {
    const previous = previousBaseLayoutRef.current;
    if (!fitKey || !previous || previous.rootId !== fitKey) {
      previousBaseLayoutRef.current = { rootId: fitKey, positions: basePos };
      return;
    }
    if (previous.positions === basePos) return;

    const currentOffsets = nodeOffsetsRef.current;
    let changed = false;
    const nextOffsets = { ...currentOffsets };
    for (const [id, offset] of Object.entries(currentOffsets)) {
      const oldBase = previous.positions.get(id);
      const nextBase = basePos.get(id);
      if (!oldBase || !nextBase) continue;
      const next = {
        x: oldBase.x + offset.x - nextBase.x,
        y: oldBase.y + offset.y - nextBase.y,
      };
      if (Math.abs(next.x - offset.x) > 0.01 || Math.abs(next.y - offset.y) > 0.01) {
        nextOffsets[id] = next;
        changed = true;
      }
    }
    previousBaseLayoutRef.current = { rootId: fitKey, positions: basePos };
    if (changed) {
      nodeOffsetsRef.current = nextOffsets;
      setNodeOffsets(nextOffsets);
      void db.canvasLayouts.update(fitKey, {
        nodeOffsets: nextOffsets,
        layoutHeights,
        updatedAt: Date.now(),
      }).catch((error) => console.error('Failed to persist rebased canvas positions:', error));
    }
  }, [basePos, fitKey, layoutHeights]);

  // Manual offsets are independent positions, not collision instructions.
  // Moving one node must never cause unrelated nodes to be repositioned.
  // Collision avoidance is handled only when a new child is created; the
  // explicit "整理节点" action is the only operation that resets the layout.
  const pos = useMemo(() => {
    const next = new Map<string, Pos>();
    for (const [id, point] of basePos) {
      const offset = nodeOffsets[id];
      next.set(id, offset
        ? { x: point.x + offset.x, y: point.y + offset.y }
        : point);
    }
    return next;
  }, [basePos, nodeOffsets]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      const bounds = host.getBoundingClientRect();
      setCanvasSize({ width: bounds.width, height: bounds.height });
      const compact = bounds.width < 700;
      const next = {
        width: compact ? Math.max(300, Math.min(360, host.clientWidth - 28)) : CARD_W,
        height: compact ? Math.max(420, Math.min(520, host.clientHeight - 132)) : CARD_H,
      };
      setCardSize((current) => (
        current.width === next.width && current.height === next.height ? current : next
      ));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setNodes([]);
    setNodeHeights({});
    setLayoutHeights({});
    previousBaseLayoutRef.current = null;
    pendingHeightCommitRef.current.clear();
    previousStreamingIdsRef.current = streamingIds;
    setLayoutRootId(null);
    setNodeOffsets({});
    setCollapsedNodeIds([]);
    nodeOffsetsRef.current = {};
    knownConversationIdsRef.current = new Set();
    initializedPlacementRootRef.current = null;
    placementInitializedAtRef.current = null;
    autoPlacedChildIdsRef.current = new Set();
    fitRootRef.current = null;
    centeredRef.current = null;
    setExpandedNodeId(null);
    preExpandViewportRef.current = null;
    viewportRef.current = null;
    setSavedViewport(null);
  }, [fitKey]);

  useEffect(() => {
    let cancelled = false;
    if (!fitKey || !convs.length || convs.some((conv) => conv.rootId !== fitKey)) return;
    if (layoutRootId === fitKey) return;

    db.canvasLayouts.get(fitKey).then((saved) => {
      if (cancelled) return;
      const validIds = new Set(convs.map((conv) => conv.id));
      const restored = Object.fromEntries(
        Object.entries(saved?.nodeOffsets ?? {}).filter(([id]) => validIds.has(id)),
      );
      nodeOffsetsRef.current = restored;
      setNodeOffsets(restored);
      const restoredHeights = saved?.layoutHeights ?? {};
      // Seed the rebase baseline with the exact geometry that these saved
      // offsets were calculated against; otherwise restoring a layout would
      // incorrectly shift manually positioned nodes on first load.
      previousBaseLayoutRef.current = {
        rootId: fitKey,
        positions: layoutTree(convs, cardW, cardH, restoredHeights),
      };
      setLayoutHeights(restoredHeights);
      setNodeHeights(restoredHeights);
      const restoredCollapsed = (saved?.collapsedNodeIds ?? []).filter((id) => validIds.has(id));
      setCollapsedNodeIds(restoredCollapsed);
      const restoredViewport = saved?.viewport ? { rootId: fitKey, viewport: saved.viewport } : null;
      viewportRef.current = restoredViewport;
      setSavedViewport(restoredViewport);
      setLayoutRootId(fitKey);
    }).catch((error) => {
      console.error('Failed to restore canvas layout:', error);
      if (!cancelled) setLayoutRootId(fitKey);
    });

    return () => { cancelled = true; };
  }, [fitKey, convs, layoutRootId, cardW, cardH]);

  useEffect(() => {
    if (!fitKey || layoutRootId !== fitKey) return;
    void db.canvasLayouts.update(fitKey, {
      layoutHeights,
      updatedAt: Date.now(),
    }).catch((error) => console.error('Failed to persist measured canvas heights:', error));
  }, [layoutHeights, fitKey, layoutRootId]);

  // New child nodes always appear directly to the parent's right, top-aligned.
  // Deliberately do not avoid collisions or move the viewport.
  useEffect(() => {
    if (!fitKey || layoutRootId !== fitKey) return;

    if (initializedPlacementRootRef.current !== fitKey) {
      knownConversationIdsRef.current = new Set(convs.map((conv) => conv.id));
      placementInitializedAtRef.current = Date.now();
      initializedPlacementRootRef.current = fitKey;
      return;
    }

    const initializedAt = placementInitializedAtRef.current ?? Date.now();
    const added = convs.filter((conv) =>
      !autoPlacedChildIdsRef.current.has(conv.id) && (
        !knownConversationIdsRef.current.has(conv.id) || conv.createdAt >= initializedAt
      )
    );
    if (!added.length) return;

    const nextOffsets = { ...nodeOffsetsRef.current };
    let changed = false;

    for (const child of added) {
      if (!child.parentId) {
        knownConversationIdsRef.current.add(child.id);
        autoPlacedChildIdsRef.current.add(child.id);
        continue;
      }

      const parentNode = flowRef.current?.getNode(child.parentId)
        ?? nodesRef.current.find((node) => node.id === child.parentId);
      const childBase = basePos.get(child.id);
      if (!parentNode || !childBase) continue;

      const parentWidth = parentNode.measured?.width ?? parentNode.width ?? cardW;
      const childHeight = nodeHeights[child.id] ?? cardH;
      // X is fixed to the immediate right-hand column. If occupied,
      // search downward only; never move to another column or side.
      const targetX = parentNode.position.x + parentWidth + GAP_X;
      let targetY = parentNode.position.y;
      const occupied = nodesRef.current
        .filter((node) => !node.hidden && node.id !== child.parentId && node.id !== child.id)
        .map((node) => ({
          x: node.position.x,
          y: node.position.y,
          width: node.measured?.width ?? node.width ?? cardW,
          height: nodeHeights[node.id] ?? node.measured?.height ?? node.height ?? cardH,
        }));
      let attempts = 0;
      while (attempts++ < 1000) {
        const collisions = occupied.filter((other) =>
          targetX < other.x + other.width &&
          targetX + cardW > other.x &&
          targetY < other.y + other.height &&
          targetY + childHeight > other.y
        );
        if (!collisions.length) break;
        targetY = Math.max(...collisions.map((item) => item.y + item.height)) + GAP_Y;
      }
      nextOffsets[child.id] = {
        x: targetX - childBase.x,
        y: targetY - childBase.y,
      };
      knownConversationIdsRef.current.add(child.id);
      autoPlacedChildIdsRef.current.add(child.id);
      changed = true;
    }

    if (!changed) return;
    nodeOffsetsRef.current = nextOffsets;
    setNodeOffsets(nextOffsets);
    void db.canvasLayouts.put({
      rootId: fitKey,
      nodeOffsets: nextOffsets,
      collapsedNodeIds,
      layoutHeights,
      ...(viewportRef.current?.rootId === fitKey ? { viewport: viewportRef.current.viewport } : {}),
      updatedAt: Date.now(),
    }).catch((error) => console.error('Failed to save child node placement:', error));
  }, [convs, nodes, fitKey, layoutRootId, basePos, cardW, collapsedNodeIds, layoutHeights]);
  const activePathIds = useMemo(() => {
    const path = new Set<string>();
    let current = convs.find((conv) => conv.id === activeId);
    while (current) {
      path.add(current.id);
      current = current.parentId ? convs.find((conv) => conv.id === current?.parentId) : undefined;
    }
    return path;
  }, [convs, activeId]);

  const descendantsById = useMemo(() => {
    const children = new Map<string, string[]>();
    for (const conv of convs) {
      if (!conv.parentId) continue;
      const siblings = children.get(conv.parentId) ?? [];
      siblings.push(conv.id);
      children.set(conv.parentId, siblings);
    }
    const result = new Map<string, string[]>();
    for (const conv of convs) {
      const descendants: string[] = [];
      const stack = [...(children.get(conv.id) ?? [])];
      while (stack.length) {
        const id = stack.pop()!;
        descendants.push(id);
        stack.push(...(children.get(id) ?? []));
      }
      result.set(conv.id, descendants);
    }
    return result;
  }, [convs]);

  const hiddenNodeIds = useMemo(() => {
    const hidden = new Set<string>();
    for (const id of collapsedNodeIds) {
      for (const descendantId of descendantsById.get(id) ?? []) hidden.add(descendantId);
    }
    return hidden;
  }, [collapsedNodeIds, descendantsById]);

  const persistCollapsedState = useCallback((next: string[]) => {
    if (!layoutRootId || layoutRootId !== fitKey) return;
    void db.canvasLayouts.put({
      rootId: layoutRootId,
      nodeOffsets: nodeOffsetsRef.current,
      collapsedNodeIds: next,
      layoutHeights,
      ...(viewportRef.current?.rootId === layoutRootId ? { viewport: viewportRef.current.viewport } : {}),
      updatedAt: Date.now(),
    }).catch((error) => console.error('Failed to save canvas collapse state:', error));
  }, [layoutRootId, fitKey, layoutHeights]);

  const toggleCollapse = useCallback((id: string) => {
    const next = collapsedNodeIds.includes(id)
      ? collapsedNodeIds.filter((item) => item !== id)
      : [...collapsedNodeIds, id];
    setCollapsedNodeIds(next);
    persistCollapsedState(next);
  }, [collapsedNodeIds, persistCollapsedState]);

  const zoomToNode = useCallback((id: string) => {
    const flow = flowRef.current;
    const node = flow?.getNode(id);
    if (!node || node.hidden || !flow) return;

    if (expandedNodeId === id) {
      const previousViewport = preExpandViewportRef.current;
      setExpandedNodeId(null);
      preExpandViewportRef.current = null;
      if (previousViewport) {
        window.requestAnimationFrame(() => {
          void flow.setViewport(previousViewport, { duration: 420 });
        });
      }
      return;
    }

    preExpandViewportRef.current = flow.getViewport();
    const width = Math.max(280, Math.min(800, canvasSize.width - (canvasSize.width < 700 ? 20 : 64)));
    const height = Math.max(320, canvasSize.height - 28);
    setExpandedNodeId(id);

    // Wait for React Flow to apply the expanded node dimensions before centering it.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const expandedNode = flow.getNode(id);
        if (!expandedNode) return;
        void flow.setCenter(
          expandedNode.position.x + width / 2,
          expandedNode.position.y + height / 2,
          { zoom: 1, duration: 460 },
        );
      });
    });
  }, [expandedNodeId, canvasSize]);

  const nodeData = useCallback((conv: Conversation): CanvasNodeData => ({
    conv,
    active: conv.id === activeId,
    streaming: Boolean(streamingIds[conv.id]),
    editing: conv.id === editingId,
    focusMessageId: focusMessage?.convId === conv.id ? focusMessage.msgId : null,
    pathActive: activePathIds.has(conv.id),
    rootNode: conv.parentId === null,
    expanded: expandedNodeId === conv.id,
    // The branch origin is a persisted, completed message. Read it from the
    // per-node store so streaming updates to the parent's unrelated messages
    // do not rebuild every node's data object.
    sourcePreview: conv.parentId && conv.branchMessageId
      ? getNodeMessages(conv.parentId).find((message) => message.id === conv.branchMessageId)?.content?.replace(/\s+/g, ' ').trim().slice(0, 160)
      : undefined,
    pending: conv.id === editingId && !(seed && seed.id === conv.id),
    seed: seed?.id === conv.id ? seed.text : undefined,
    focusTarget: conv.id === focusId,
    collapsed: collapsedNodeIds.includes(conv.id),
    descendantCount: descendantsById.get(conv.id)?.length ?? 0,
    onToggleCollapse: () => toggleCollapse(conv.id),
    onZoomToNode: () => zoomToNode(conv.id),
    onSelect: () => onSelect(conv.id),
    onReturnToParent: () => onReturnToParent(conv),
    onSend: (text) => {
      onSelect(conv.id);
      onSend(conv.id, text);
    },
    onHeightChange: (height) => updateNodeHeight(conv.id, height),
    onDiveIn: (msgId, text) => {
      onDiveIn(conv, msgId, text);
    },
    onBranch: () => onBranch(conv),
    onCommitEdit: (text) => onCommitEdit(conv.id, text, true),
    onCancelEdit,
    onDelete: () => onDelete(conv),
    onRename: (title) => onRename(conv.id, title),
  }), [
    activeId, streamingIds, editingId, focusMessage, seed, focusId, updateNodeHeight,
    collapsedNodeIds, descendantsById, activePathIds, toggleCollapse, zoomToNode, expandedNodeId,
    onSelect, onReturnToParent, onSend, onDiveIn, onBranch, onCommitEdit, onCancelEdit, onDelete, onRename,
  ]);

  useEffect(() => {
    for (const conv of convs) setNodeMessages(conv.id, msgs[conv.id] ?? []);
  }, [convs, msgs]);

  useEffect(() => {
    if (layoutRootId !== fitKey) return;
    setNodes((current) => {
      const currentById = new Map(current.map((node) => [node.id, node]));
      const nextNodes = convs.flatMap((conv) => {
        const existing = currentById.get(conv.id);
        const point = pos.get(conv.id);
        if (!point && !existing) return [];

        const position = point ?? existing?.position ?? { x: 0, y: 0 };
        const expanded = expandedNodeId === conv.id;
        const width = expanded
          ? Math.max(280, Math.min(800, canvasSize.width - (canvasSize.width < 700 ? 20 : 64)))
          : cardW;
        const height = expanded
          ? Math.max(320, canvasSize.height - 28)
          : conv.id === editingId ? 68 : nodeHeights[conv.id] ?? 150;
        const hidden = hiddenNodeIds.has(conv.id);
        const nextData = nodeData(conv);
        const data = existing && sameNodeCardInputs(existing.data, nextData)
          ? existing.data
          : nextData;

        if (
          existing
          && existing.position.x === position.x
          && existing.position.y === position.y
          && existing.style?.width === width
          && existing.style?.height === height
          && existing.hidden === hidden
          && existing.data === data
        ) return [existing];

        return [{
          id: conv.id,
          type: 'conversation' as const,
          position,
          style: { width, height },
          zIndex: expanded ? 100 : 2,
          dragHandle: '.nc-head',
          selected: existing?.selected ?? false,
          dragging: existing?.dragging ?? false,
          data,
          hidden,
        }];
      });
      return nextNodes.length === current.length
        && nextNodes.every((node, index) => node === current[index])
        ? current
        : nextNodes;
    });
  }, [convs, pos, cardW, cardH, nodeData, layoutRootId, fitKey, nodeOffsets, hiddenNodeIds, editingId, nodeHeights, expandedNodeId, canvasSize]);

  const edges = useMemo<Edge[]>(() => convs
    .filter((conv) => conv.parentId && pos.has(conv.id) && pos.has(conv.parentId))
    .map((conv) => ({
      id: `edge-${conv.parentId}-${conv.id}`,
      source: conv.parentId!,
      target: conv.id,
      type: 'bezier',
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      className: `edge${conv.branchMessageId ? ' branch' : ''}${activePathIds.has(conv.id) && activePathIds.has(conv.parentId!) ? ' active-path' : ''}`,
      zIndex: 1,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 16,
        height: 16,
        color: activePathIds.has(conv.id) && activePathIds.has(conv.parentId!)
          ? 'var(--accent)'
          : 'var(--border-strong)',
      },
      style: { stroke: activePathIds.has(conv.id) && activePathIds.has(conv.parentId!) ? 'var(--accent)' : 'var(--border-strong)', strokeWidth: 1.8 },
      selectable: false,
      focusable: false,
      hidden: hiddenNodeIds.has(conv.id) || hiddenNodeIds.has(conv.parentId!),
    })), [convs, pos, hiddenNodeIds, activePathIds]);

  const onNodesChange = useCallback((changes: NodeChange<CanvasNode>[]) => {
    if (changes.length === 0) return;
    setNodes((current) => {
      const next = applyNodeChanges(changes, current) as CanvasNode[];
      // React Flow may report dimensions/selection updates that do not actually
      // change the controlled node model. Returning the same array prevents
      // redundant controlled-state feedback renders.
      if (
        next.length === current.length &&
        next.every((node, index) => {
          const previous = current[index];
          return previous === node || (
            previous.id === node.id &&
            previous.type === node.type &&
            previous.position.x === node.position.x &&
            previous.position.y === node.position.y &&
            previous.width === node.width &&
            previous.height === node.height &&
            previous.hidden === node.hidden &&
            previous.selected === node.selected &&
            previous.dragging === node.dragging &&
            previous.measured?.width === node.measured?.width &&
            previous.measured?.height === node.measured?.height
          );
        })
      ) return current;
      return next;
    });
  }, []);

  const persistPositions = useCallback((draggedNodes: CanvasNode[]) => {
    if (!layoutRootId || layoutRootId !== fitKey) return;
    const next = { ...nodeOffsetsRef.current };
    for (const node of draggedNodes) {
      const base = basePos.get(node.id);
      if (!base) continue;
      next[node.id] = {
        x: node.position.x - base.x,
        y: node.position.y - base.y,
      };
    }
    nodeOffsetsRef.current = next;
    setNodeOffsets(next);
    void db.canvasLayouts.put({
      rootId: layoutRootId,
      nodeOffsets: next,
      collapsedNodeIds,
      layoutHeights,
      ...(viewportRef.current?.rootId === layoutRootId ? { viewport: viewportRef.current.viewport } : {}),
      updatedAt: Date.now(),
    }).catch((error) => console.error('Failed to save canvas layout:', error));
  }, [layoutRootId, fitKey, basePos, collapsedNodeIds, layoutHeights]);

  const fit = useCallback((animated = true) => {
    void flowRef.current?.fitView({
      padding: 0.16,
      duration: animated ? 520 : 0,
      minZoom: 0.2,
      maxZoom: 1,
    });
  }, []);

  const [arrangeVersion, setArrangeVersion] = useState(0);
  const arrangeNodes = useCallback(() => {
    if (!fitKey) return;

    // Restore the canonical parent/child tree layout, discarding manual offsets.
    nodeOffsetsRef.current = {};
    setNodeOffsets({});
    setCollapsedNodeIds([]);
    setExpandedNodeId(null);
    preExpandViewportRef.current = null;

    void db.canvasLayouts.put({
      rootId: fitKey,
      nodeOffsets: {},
      collapsedNodeIds: [],
      layoutHeights,
      updatedAt: Date.now(),
    }).catch((error) => console.error('Failed to save arranged canvas layout:', error));

    setArrangeVersion((version) => version + 1);
  }, [fitKey, layoutHeights]);

  useEffect(() => {
    if (!arrangeVersion) return;
    // Let the canonical positions and uncollapsed nodes reach React Flow first.
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => fit(true));
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
    };
  }, [arrangeVersion, fit]);

  /**
   * 将视口居中到当前探索的主节点（根节点），并选中它。
   */
  const centerRoot = useCallback(() => {
    if (!fitKey) return;
    const point = nodes.find((node) => node.id === fitKey)?.position;
    if (!point) return;
    onSelect(fitKey);
    void flowRef.current?.setCenter(
      point.x + cardW / 2,
      point.y + cardH / 2,
      { duration: 420 },
    );
  }, [fitKey, nodes, cardW, cardH, onSelect]);

  useEffect(() => {
    if (!fitKey || !convs.length || !nodes.length || layoutRootId !== fitKey || fitRootRef.current === fitKey) return;
    if (savedViewport?.rootId === fitKey) {
      const frame = window.requestAnimationFrame(() => {
        fitRootRef.current = fitKey;
        void flowRef.current?.setViewport(savedViewport.viewport, { duration: 0 });
      });
      return () => window.cancelAnimationFrame(frame);
    }
    if (focusId === fitKey) {
      fitRootRef.current = fitKey;
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      fit(false);
      fitRootRef.current = fitKey;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fitKey, convs.length, layoutRootId, focusId, nodes.length, fit, savedViewport]);

  // 聚焦目标可能位于折叠分支中，先展开所有祖先，再让 React Flow 接收可见节点。
  useEffect(() => {
    if (!focusId) {
      centeredRef.current = null;
      return;
    }
    const target = convs.find((conv) => conv.id === focusId);
    if (!target) return;
    const ancestors = new Set<string>();
    let parentId = target.parentId;
    while (parentId) {
      ancestors.add(parentId);
      parentId = convs.find((conv) => conv.id === parentId)?.parentId ?? null;
    }
    const expanded = collapsedNodeIds.filter((id) => !ancestors.has(id));
    if (expanded.length !== collapsedNodeIds.length) {
      setCollapsedNodeIds(expanded);
      persistCollapsedState(expanded);
    }
  }, [focusId, convs, collapsedNodeIds, persistCollapsedState]);

  // 等待目标节点进入 React Flow 的受控节点集合后再移动视口；业务聚焦始终由 activeId 管理。
  useEffect(() => {
    if (!focusId) {
      centeredRef.current = null;
      return;
    }
    if (centeredRef.current === focusId) return;
    const target = nodes.find((node) => node.id === focusId && !node.hidden);
    if (!target || !flowRef.current) return;
    centeredRef.current = focusId;
    void flowRef.current.setCenter(
      target.position.x + cardW / 2,
      target.position.y + 95,
      { zoom: 0.9, duration: 0 },
    );
  }, [focusId, nodes, cardW]);

  const searchResults = useMemo(() => {
    const query = searchQuery.trim();
    if (!query) return [];
    return convs
      .map((conv) => {
        const titleScore = fuzzyTextScore(query, conv.title);
        const matchingMessage = (msgs[conv.id] ?? []).find((message) =>
          message.content.toLocaleLowerCase().includes(query.toLocaleLowerCase())
        );
        const contentScore = matchingMessage ? 8 : Number.POSITIVE_INFINITY;
        const score = Math.min(titleScore, contentScore);
        return {
          conv,
          score,
          matchType: titleScore <= contentScore ? 'title' as const : 'content' as const,
          preview: matchingMessage?.content.replace(/\\s+/g, ' ').trim().slice(0, 90) ?? '',
        };
      })
      .filter((item) => Number.isFinite(item.score))
      .sort((a, b) => a.score - b.score || b.conv.updatedAt - a.conv.updatedAt)
      .slice(0, 6);
  }, [searchQuery, convs, msgs]);

  const locateNode = useCallback((targetId?: string) => {
    if (!searchQuery.trim()) {
      setSearchStatus(t('请输入要查找的内容'));
      return;
    }
    const match = targetId
      ? convs.find((conv) => conv.id === targetId)
      : searchResults[0]?.conv;
    if (!match) {
      setSearchStatus(t('没有找到匹配的节点或对话内容'));
      return;
    }
    // 搜索命中被折叠的节点时，自动展开其折叠祖先，确保目标可见。
    const ancestors = new Set<string>();
    let parentId = match.parentId;
    while (parentId) {
      ancestors.add(parentId);
      parentId = convs.find((item) => item.id === parentId)?.parentId ?? null;
    }
    const expanded = collapsedNodeIds.filter((id) => !ancestors.has(id));
    if (expanded.length !== collapsedNodeIds.length) {
      setCollapsedNodeIds(expanded);
      persistCollapsedState(expanded);
    }
    setSearchStatus(`${t('已定位：')}${match.title}`);
    setSearchQuery('');
    onSelect(match.id);
    const point = pos.get(match.id);
    if (point) {
      void flowRef.current?.setCenter(
        point.x + cardW / 2,
        point.y + cardH / 2,
        { zoom: 0.85, duration: 420 },
      );
    }
  }, [searchQuery, searchResults, convs, onSelect, pos, cardW, cardH, collapsedNodeIds, persistCollapsedState]);

  const onInit = useCallback((instance: ReactFlowInstance<CanvasNode, Edge>) => {
    flowRef.current = instance;
    syncZoomPercent(instance.getZoom());
  }, [syncZoomPercent]);

  const onNodeDragStop = useCallback((_: unknown, __: unknown, dragged: Node[]) => {
    persistPositions(dragged as CanvasNode[]);
  }, [persistPositions]);

  const persistViewport = useCallback((viewport: Viewport) => {
    if (!fitKey || layoutRootId !== fitKey || fitRootRef.current !== fitKey) return;
    const snapshot = { rootId: fitKey, viewport };
    viewportRef.current = snapshot;
    setSavedViewport(snapshot);
    void db.canvasLayouts.put({
      rootId: fitKey,
      nodeOffsets: nodeOffsetsRef.current,
      collapsedNodeIds,
      layoutHeights,
      viewport,
      updatedAt: Date.now(),
    }).catch((error) => console.error('Failed to save canvas viewport:', error));
  }, [fitKey, layoutRootId, collapsedNodeIds, layoutHeights]);

  return (
    <div ref={hostRef} className="canvas">
      <div className="canvas-tools">
        <div className="canvas-search-wrap">
          <div className="canvas-search-field">
            <Search className="canvas-search-icon" size={15} aria-hidden="true" />
            <input
              className="canvas-search"
              type="text"
              value={searchQuery}
              onChange={(event) => { setSearchQuery(event.target.value); setActiveSearchIndex(0); setSearchStatus(''); }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' && searchResults.length) {
                  event.preventDefault();
                  setActiveSearchIndex((index) => (index + 1) % searchResults.length);
                }
                if (event.key === 'ArrowUp' && searchResults.length) {
                  event.preventDefault();
                  setActiveSearchIndex((index) => (index - 1 + searchResults.length) % searchResults.length);
                }
                if (event.key === 'Enter') {
                  event.preventDefault();
                  locateNode(searchResults[activeSearchIndex]?.conv.id);
                }
                if (event.key === 'Escape') { setSearchQuery(''); setActiveSearchIndex(0); }
              }}
              placeholder={t("搜索节点或对话内容")}
              aria-label={t("搜索节点或对话内容")}
              aria-autocomplete="list"
              aria-expanded={Boolean(searchQuery.trim())}
              aria-controls="canvas-search-results"
              aria-activedescendant={searchResults[activeSearchIndex] ? `canvas-search-option-${searchResults[activeSearchIndex].conv.id}` : undefined}
            />
            {searchQuery && (
              <button type="button" className="canvas-search-clear" aria-label={t("清空搜索")} onClick={() => { setSearchQuery(""); setActiveSearchIndex(0); setSearchStatus(""); }}>
                <X size={14} />
              </button>
            )}
            {searchQuery.trim() && (
              <div className="canvas-search-results" id="canvas-search-results" role="listbox" aria-label={t("匹配的节点")}>
                <div className="canvas-search-results-head">
                  <span>{t("搜索结果")}</span>
                </div>
                {searchResults.length ? searchResults.map(({ conv, matchType, preview }, index) => (
                  <button
                    key={conv.id}
                    id={`canvas-search-option-${conv.id}`}
                    type="button"
                    className={`canvas-search-result${index === activeSearchIndex ? " is-active" : ""}`}
                    role="option"
                    aria-selected={index === activeSearchIndex}
                    onMouseEnter={() => setActiveSearchIndex(index)}
                    onClick={() => locateNode(conv.id)}
                  >
                    <span className="canvas-search-result-topline">
                      <span className="canvas-search-result-title">{conv.title || t("未命名节点")}</span>
                      <span className={`canvas-search-result-type ${matchType === "title" ? "is-title" : "is-content"}`}>
                        {matchType === "title" ? t("标题") : t("内容")}
                      </span>
                    </span>
                    {matchType === "content" && preview && (
                      <span className="canvas-search-result-meta">{preview}</span>
                    )}
                  </button>
                )) : (
                  <div className="canvas-search-empty"><Search size={15} /><span>{t("没有找到匹配的节点")}</span></div>
                )}
                {searchResults.length > 0 && (
                  <div className="canvas-search-results-foot">
                    <span>↑ ↓ {t("选择")}</span><span>↵ {t("定位")}</span><span>esc {t("清空")}</span>
                  </div>
                )}
              </div>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={() => locateNode()} disabled={!searchQuery.trim() || !searchResults.length}>
            <LocateFixed size={14} /> {t('定位')}
          </Button>
          {searchStatus && <span className="canvas-search-status" role="status">{searchStatus}</span>}
        </div>
        <Button variant="outline" size="sm" onClick={centerRoot} disabled={!fitKey}><LocateFixed size={14} /> {t("回到主节点")}</Button>
        <Button variant="outline" size="sm" onClick={arrangeNodes}><Workflow size={14} /> {t("整理节点")}</Button>
      </div>

      <ReactFlow<CanvasNode, Edge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onInit={onInit}
        onNodesChange={onNodesChange}
        onNodeDragStop={onNodeDragStop}
        onMove={(_, viewport) => syncZoomPercent(viewport.zoom)}
        onMoveEnd={(_, viewport) => {
          syncZoomPercent(viewport.zoom);
          persistViewport(viewport);
        }}
        nodeOrigin={NODE_ORIGIN}
        nodesDraggable
        nodesConnectable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        selectionOnDrag={false}
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        minZoom={0.15}
        maxZoom={1.6}
        deleteKeyCode={null}
        fitView={false}
        onlyRenderVisibleElements
        className="canvas-flow"
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--grid)" />
        <MiniMap style={{ width: 120, height: 86 }} pannable zoomable nodeColor="var(--st-color-accent)" maskColor="rgba(248, 248, 248, 0.72)" />
        <div className="canvas-zoom-controls nodrag nopan">
          <button type="button" title={t("放大画布")} aria-label={t("放大画布")} onClick={() => void flowRef.current?.zoomIn({ duration: 160 })}><ZoomIn size={16} /></button>
          <button
            type="button"
            className="canvas-zoom-percent"
            title={t("重置为 100%")}
            aria-label={`${t("当前缩放")} ${zoomPercent}%`}
            onClick={() => void flowRef.current?.zoomTo(1, { duration: 160 })}
          >
            {zoomPercent}%
          </button>
          <button type="button" title={t("缩小画布")} aria-label={t("缩小画布")} onClick={() => void flowRef.current?.zoomOut({ duration: 160 })}><ZoomOut size={16} /></button>
        </div>
      </ReactFlow>
    </div>
  );
}
