export const GAP_X = 104;
export const GAP_Y = 84;

export interface LayoutConversation {
  id: string;
  parentId: string | null;
  createdAt: number;
}

export interface CanvasPosition {
  x: number;
  y: number;
}

// Lay out each conversation subtree as one vertical block. Node heights come
// from the stable measurement snapshot, not live token-by-token measurements.
export function layoutTree(convs: LayoutConversation[], cardW: number, cardH: number, measuredHeights: Record<string, number>): Map<string, CanvasPosition> {
  const pos = new Map<string, CanvasPosition>();
  const byParent = new Map<string | null, LayoutConversation[]>();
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
  // A regular node frame is never shorter than the base card height.
  // Clamp stale measurements from older layouts so the reserved tree slot
  // cannot be shorter than the node rendered by React Flow.
  const heightOf = (node: LayoutConversation) => Math.max(
    cardH,
    measuredHeights[node.id] ?? cardH,
  );
  const measure = (node: LayoutConversation): number => {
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

  const place = (node: LayoutConversation, depth: number, top: number) => {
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
