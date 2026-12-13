import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { LLMConfig } from '@/lib/llm';
import styles from './SettingsModal.module.css';

interface Props {
  open: boolean;
  tab?: 'model' | 'personalization';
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

export default function SettingsModal({ open, tab = 'model', config, onSave, onClose }: Props) {
  const [form, setForm] = useState<LLMConfig>(config);
  const [keyDraft, setKeyDraft] = useState('');
  const [keyEditing, setKeyEditing] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system');
  const [accent, setAccent] = useState('blue');

  useEffect(() => {
    if (open) {
      setForm(config);
      setKeyDraft('');
      setKeyEditing(false);
      setSaveError('');
      const savedTheme = localStorage.getItem('spaceThink.theme');
      const savedAccent = localStorage.getItem('spaceThink.accent');
      setTheme(savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system' ? savedTheme : 'system');
      setAccent(savedAccent || 'blue');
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
  const applyTheme = (next: 'light' | 'dark' | 'system') => {
    setTheme(next);
    localStorage.setItem('spaceThink.theme', next);
    document.documentElement.dataset.theme = next === 'system' ? 'system' : next;
  };
  const applyAccent = (next: string) => {
    const accents: Record<string, { color: string; soft: string }> = {
      blue: { color: '#2f6bff', soft: 'rgba(47, 107, 255, 0.08)' },
      purple: { color: '#8157e7', soft: 'rgba(129, 87, 231, 0.10)' },
      green: { color: '#2d9d78', soft: 'rgba(45, 157, 120, 0.10)' },
      orange: { color: '#d97706', soft: 'rgba(217, 119, 6, 0.10)' },
    };
    const value = accents[next] ?? accents.blue;
    setAccent(next);
    localStorage.setItem('spaceThink.accent', next);
    document.documentElement.style.setProperty('--st-color-accent', value.color);
    document.documentElement.style.setProperty('--st-color-accent-soft', value.soft);
  };

  return createPortal(
    <div className={styles.mask} onClick={onClose}>
      <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="settings-title">{tab === 'model' ? '模型接口' : '个性化'}</h3>

        {tab === 'personalization' ? (
          <>
            <p className={styles.description}>选择外观主题和强调色，设置会保存到这台设备。</p>
            <div className={styles.section}>
              <span className={styles.sectionTitle}>主题</span>
              <div className={styles.themeGrid}>
                {([
                  ['system', '跟随系统'],
                  ['light', '浅色'],
                  ['dark', '深色'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`${styles.themeOption}${theme === value ? ` ${styles.active}` : ''}`}
                    onClick={() => applyTheme(value)}
                    aria-pressed={theme === value}
                  >
                    <span className={`${styles.themePreview} ${styles[value]}`} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.section}>
              <span className={styles.sectionTitle}>强调色</span>
              <div className={styles.accentRow}>
                {[
                  ['blue', '#2f6bff'],
                  ['purple', '#8157e7'],
                  ['green', '#2d9d78'],
                  ['orange', '#d97706'],
                ].map(([value, color]) => (
                  <button
                    key={value}
                    type="button"
                    className={`${styles.accentOption}${accent === value ? ` ${styles.activeAccent}` : ''}`}
                    style={{ '--accent-color': color } as CSSProperties}
                    onClick={() => applyAccent(value)}
                    aria-label={`${value} accent`}
                  />
                ))}
              </div>
            </div>

            <div className={styles.actions}>
              <button type="button" onClick={onClose}>完成</button>
            </div>
          </>
        ) : (
          <>
            <p className={styles.description}>
              把 Key 存在本机浏览器里，请求由你的浏览器直连服务商。Cutie Boo 不上传任何数据。
            </p>

            <div className={styles.presetRow}>
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  className={`${styles.chip}${form.baseUrl === p.baseUrl ? ` ${styles.chipActive}` : ''}`}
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

            <label className={styles.field}>
              <span>Base URL</span>
              <input value={form.baseUrl} onChange={(e) => update({ baseUrl: e.target.value })} placeholder="https://api.deepseek.com/v1" />
            </label>

            <label className={styles.field}>
              <span>Model</span>
              <input value={form.model} onChange={(e) => update({ model: e.target.value })} placeholder="deepseek-chat" />
            </label>

            <label className={styles.field}>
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
              <small className={styles.keyHint}>
                {form.apiKey ? '当前服务商已保存 Key；留空将保持原配置。切换服务商会清空 Key。' : '尚未保存 API Key。配置完成后会自动发送刚才的问题。'}
              </small>
              {saveError && <small role="alert" className={styles.error}>{saveError}</small>}
            </label>

            <div className={styles.actions}>
              <button type="button" onClick={onClose}>取消</button>
              <button type="button" className={styles.primary} onClick={() => {
                const saved = onSave({ ...form, apiKey: keyDraft.trim() || form.apiKey });
                if (saved === false) setSaveError('请输入 API Key 后再继续。');
                else setSaveError('');
              }}>
                保存并继续
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
