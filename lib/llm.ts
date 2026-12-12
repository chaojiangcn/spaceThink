import type { ChatMessage } from './context';

export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

const KEY = 'spaceLearn.llm';

export const DEFAULT_CONFIG: LLMConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
};

export function loadConfig(): LLMConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    return { ...DEFAULT_CONFIG, ...(JSON.parse(raw) as Partial<LLMConfig>) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(cfg: LLMConfig) {
  localStorage.setItem(KEY, JSON.stringify(cfg));
}

export function isConfigured(cfg: LLMConfig): boolean {
  return Boolean(cfg.apiKey.trim() && cfg.baseUrl.trim() && cfg.model.trim());
}

type StreamChunk = {
  choices?: Array<{
    delta?: { content?: unknown };
    message?: { content?: unknown };
    finish_reason?: string | null;
  }>;
  error?: { message?: string; type?: string };
  message?: string;
};

function extractText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) return '';
  return value.map((part) => {
    if (typeof part === 'string') return part;
    if (!part || typeof part !== 'object') return '';
    const item = part as { type?: string; text?: unknown };
    return typeof item.text === 'string' ? item.text : '';
  }).join('');
}

function parseSSEEvent(event: string): { text: string; done: boolean } {
  const dataLines: string[] = [];
  for (const line of event.split(/\r\n|\n|\r/)) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    if (field !== 'data') continue;
    let value = colon < 0 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    dataLines.push(value);
  }

  if (!dataLines.length) return { text: '', done: false };
  const data = dataLines.join('\n').trim();
  if (!data) return { text: '', done: false };
  if (data === '[DONE]') return { text: '', done: true };

  let payload: StreamChunk;
  try {
    payload = JSON.parse(data) as StreamChunk;
  } catch {
    return { text: '', done: false };
  }

  if (payload.error) throw new Error(payload.error.message || '模型服务返回错误');

  const choice = payload.choices?.[0];
  return {
    text: extractText(choice?.delta?.content ?? choice?.message?.content),
    done: false,
  };
}

/**
 * Stream OpenAI-compatible Chat Completions responses.
 * Supports LF / CRLF / CR framing, multi-line data, keepalives,
 * empty role-only chunks, text-part content, and the [DONE] marker.
 */
export async function streamChat(
  cfg: LLMConfig,
  messages: ChatMessage[],
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + cfg.apiKey.trim(),
    },
    body: JSON.stringify({
      model: cfg.model,
      messages,
      stream: true,
      temperature: 0.6,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      '请求失败 ' + res.status + (text ? '：' + text.slice(0, 200) : '') + '（检查 Key、模型名和 baseUrl）',
    );
  }
  if (!res.body) throw new Error('当前环境不支持流式响应');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  let streamDone = false;

  const consumeEvent = (event: string) => {
    const parsed = parseSSEEvent(event);
    if (parsed.text) {
      full += parsed.text;
      onDelta(parsed.text);
    }
    if (parsed.done) streamDone = true;
  };

  try {
    while (!streamDone) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const separator = /\r\n\r\n|\n\n|\r\r/;
      let boundary: RegExpExecArray | null;
      while ((boundary = separator.exec(buffer)) !== null) {
        const event = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        consumeEvent(event);
        if (streamDone) break;
      }
    }

    buffer += decoder.decode();
    if (buffer.trim() && !streamDone) consumeEvent(buffer);
  } catch (error) {
    if (signal?.aborted) throw error;
    throw error instanceof Error ? error : new Error('读取模型流式响应失败');
  } finally {
    reader.releaseLock();
  }

  return full;
}
