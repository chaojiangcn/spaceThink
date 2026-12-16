import type { NodeKnowledge } from '@/types';

export type ParsedNodeKnowledge = Omit<NodeKnowledge, 'updatedAt'>;

function cleanList(value: unknown, limit: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>(); const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const text = item.replace(/\s+/g, ' ').trim().slice(0, maxLength);
    const key = text.toLocaleLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key); result.push(text); if (result.length >= limit) break;
  }
  return result;
}

export function parseNodeKnowledgeResponse(raw: string): ParsedNodeKnowledge {
  const unfenced = raw.trim().replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  const start = unfenced.indexOf('{'); const end = unfenced.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('模型没有返回有效的 JSON 知识卡片');
  let value: unknown;
  try { value = JSON.parse(unfenced.slice(start, end + 1)); } catch { throw new Error('模型返回的知识卡片格式无法解析，请重新整理'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('模型返回的知识卡片结构无效');
  const record = value as Record<string, unknown>;
  const summary = typeof record.summary === 'string' ? record.summary.replace(/\s+/g, ' ').trim().slice(0, 1200) : '';
  if (!summary) throw new Error('知识摘要为空，请重新整理');
  return { summary, conclusions: cleanList(record.conclusions, 5, 300), openQuestions: cleanList(record.openQuestions, 5, 240), concepts: cleanList(record.concepts, 8, 48) };
}