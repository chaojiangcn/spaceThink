import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LLMConfig } from '@/lib/llm';

interface Props {
  open: boolean;
  config: LLMConfig;
  onSave: (cfg: LLMConfig) => void;
  onClose: () => void;
}

const PRESETS: { name: string; baseUrl: string; model: string }[] = [
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-chat' },
];

export default function SettingsModal({ open, config, onSave, onClose }: Props) {
  const [form, setForm] = useState<LLMConfig>(config);

  useEffect(() => {
    if (open) setForm(config);
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const update = (patch: Partial<LLMConfig>) => setForm((f) => ({ ...f, ...patch }));

  return createPortal(
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="model-settings-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="model-settings-title">模型接口</h3>
        <p className="modal-desc">
          把 Key 存在本机浏览器里，请求由你的浏览器直连服务商。spaceLearn 不上传任何数据。
        </p>

        <div className="preset-row">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              className={`chip${form.baseUrl === p.baseUrl ? ' on' : ''}`}
              onClick={() => update({ baseUrl: p.baseUrl, model: p.model })}
            >
              {p.name}
            </button>
          ))}
        </div>

        <label>
          <span>Base URL</span>
          <input value={form.baseUrl} onChange={(e) => update({ baseUrl: e.target.value })} placeholder="https://api.deepseek.com/v1" />
        </label>

        <label>
          <span>Model</span>
          <input value={form.model} onChange={(e) => update({ model: e.target.value })} placeholder="deepseek-chat" />
        </label>

        <label>
          <span>API Key</span>
          <input
            type="password"
            value={form.apiKey}
            onChange={(e) => update({ apiKey: e.target.value })}
            placeholder="sk-..."
            autoComplete="off"
          />
        </label>

        <div className="modal-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary" onClick={() => onSave(form)}>
            保存
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
