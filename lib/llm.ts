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

/**
 * 以 SSE 方式流式调用 OpenAI 兼容接口（DeepSeek / OpenAI / 智谱 / OpenRouter 均可）。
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
      Authorization: `Bearer ${cfg.apiKey.trim()}`,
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
      `请求失败 ${res.status}${text ? `：${text.slice(0, 200)}` : ''}（检查 Key、模型名和 baseUrl）`,
    );
  }
  if (!res.body) throw new Error('当前环境不支持流式响应');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  const consumeLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const data = trimmed.slice(5).trim();
    if (!data || data === '[DONE]') return;
    try {
      const json = JSON.parse(data);
      const delta: string = json.choices?.[0]?.delta?.content ?? '';
      if (delta) {
        full += delta;
        onDelta(delta);
      }
    } catch {
      // Ignore heartbeats and invalid/incomplete events.
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) consumeLine(line);
    }

    // Process the final event even if the provider closes without a newline.
    buffer += decoder.decode();
    if (buffer.trim()) consumeLine(buffer);
  } finally {
    reader.releaseLock();
  }

  return full;
}
