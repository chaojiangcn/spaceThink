import Dexie, { type Table } from 'dexie';
import type { CanvasLayout, Conversation, Message } from '@/types';

export const db = new Dexie('spaceLearn') as Dexie & {
  conversations: Table<Conversation, string>;
  messages: Table<Message, string>;
  canvasLayouts: Table<CanvasLayout, string>;
};

db.version(1).stores({
  conversations: 'id, rootId, parentId, depth, createdAt, updatedAt',
  messages: 'id, convId, createdAt',
});

db.version(2).stores({
  conversations: 'id, rootId, parentId, depth, createdAt, updatedAt',
  messages: 'id, convId, createdAt',
  canvasLayouts: 'rootId',
});
