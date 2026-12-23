export type Role = 'user' | 'assistant';

export interface Message {
  id: string;
  convId: string;
  role: Role;
  content: string;
  createdAt: number;
  /** Failed assistant responses remain visible after reload but are excluded from model context. */
  status?: 'streaming' | 'interrupted' | 'error';
}

export interface CanvasLayout {
  rootId: string;
  nodeOffsets: Record<string, { x: number; y: number }>;
  /** Stable measured node heights used to reconstruct the canonical tree layout. */
  layoutHeights?: Record<string, number>;
  /** Per-topic React Flow viewport; optional for layouts saved by older versions. */
  viewport?: { x: number; y: number; zoom: number };
  collapsedNodeIds?: string[];
  updatedAt: number;
}

export interface NodeKnowledge { summary: string; conclusions: string[]; openQuestions: string[]; concepts: string[]; updatedAt: number; }

export interface Conversation {
  id: string;
  rootId: string;
  parentId: string | null;
  /** 用父会话里的哪条消息作为分叉点；null 表示不设分叉点（继承父会话全部） */
  branchMessageId: string | null;
  /** Exact selected passage that created this branch, when branching from a selection. */
  branchQuote?: string;
  /** 分叉代数，仅用于展示 */
  depth: number;
  title: string;
  model: string;
  knowledge?: NodeKnowledge;
  createdAt: number;
  updatedAt: number;
}

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const DEFAULT_TITLE = '新主题';
