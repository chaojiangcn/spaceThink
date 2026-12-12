import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LLMConfig } from '@/lib/llm';

interface Props {
  open: boolean;
  config: LLMConfig;
  onSave: (cfg: LLMConfig) => boolean | void;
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
  const [keyDraft, setKeyDraft] = useState('');
  const [keyEditing, setKeyEditing] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(config);
      setKeyDraft('');
      setKeyEditing(false);
      setSaveError('');
    }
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
              onClick={() => {
                update({ baseUrl: p.baseUrl, model: p.model, apiKey: '' });
                setKeyDraft('');
                setKeyEditing(false);
                setSaveError('');
              }}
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
            name="spacethink-api-key-entry"
            value={keyDraft}
            readOnly={!keyEditing}
            onFocus={() => setKeyEditing(true)}
            onChange={(e) => setKeyDraft(e.target.value)}
            placeholder="输入服务商 API Key"
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
          />
          <small className="modal-key-hint">
            {form.apiKey ? '当前服务商已保存 Key；留空将保持原配置。切换服务商会清空 Key。' : '尚未保存 API Key。配置完成后会自动发送刚才的问题。'}
          </small>
          {saveError && <small role="alert" style={{ color: 'var(--danger, #dc2626)' }}>{saveError}</small>}
        </label>

        <div className="modal-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary" onClick={() => {
            const saved = onSave({ ...form, apiKey: keyDraft.trim() || form.apiKey });
            if (saved === false) setSaveError('请输入 API Key 后再继续。');
            else setSaveError('');
          }}>
            保存并继续
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
