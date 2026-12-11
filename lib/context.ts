import { db } from './db';
import type { Conversation } from '@/types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const TEACHER_PROMPT = `你是一位耐心的学科老师。回答时：
1. 先用一两句话给出结论，再展开讲清楚；
2. 出现的专业名词先用一句人话解释；
3. 主动指出这个概念的前置知识和常见误区；
4. 不罗列无关信息，控制篇幅，除非对方要求展开。`;

/**
 * 沿父链组装上下文：每个祖先只取到“它作为分叉点的那条消息”为止。
 * 因此旁支的探索不会污染主干，主干也不会污染旁支。
 */
export async function buildContext(conv: Conversation): Promise<ChatMessage[]> {
  const chain: Conversation[] = [conv];
  let cur: Conversation | undefined = conv;

  while (cur?.parentId) {
    const parent: Conversation | undefined = await db.conversations.get(cur.parentId);
    if (!parent) break;
    chain.unshift(parent);
    cur = parent;
  }

  const out: ChatMessage[] = [{ role: 'system', content: TEACHER_PROMPT }];

  for (let i = 0; i < chain.length; i++) {
    const c = chain[i];
    const msgs = await db.messages.where('convId').equals(c.id).sortBy('createdAt');
    const next = chain[i + 1];

    for (const m of msgs) {
      if (!m.content.trim() || m.status === 'error') continue;
      out.push({ role: m.role, content: m.content });
      if (next && next.branchMessageId === m.id) break;
    }
  }

  return out;
}

/** 上下文条数，用于界面展示“这条枝继承了多少历史” */
export async function countContext(conv: Conversation): Promise<number> {
  return (await buildContext(conv)).length - 1; // 不含系统提示
}
