import type { Message } from '@/types';

const EMPTY_MESSAGES: Message[] = [];
type Store = { messages: Message[]; listeners: Set<() => void> };
const stores = new Map<string, Store>();

function getStore(id: string): Store {
  let store = stores.get(id);
  if (!store) {
    store = { messages: EMPTY_MESSAGES, listeners: new Set() };
    stores.set(id, store);
  }
  return store;
}

export function getNodeMessages(id: string): Message[] {
  return getStore(id).messages;
}

export function subscribeNodeMessages(id: string, listener: () => void): () => void {
  const store = getStore(id);
  store.listeners.add(listener);
  return () => store.listeners.delete(listener);
}

export function setNodeMessages(id: string, messages: Message[]): void {
  const store = getStore(id);
  if (store.messages === messages) return;
  store.messages = messages;
  for (const listener of store.listeners) listener();
}
