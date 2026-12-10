import { useState } from 'react';

interface Props {
  leaving: boolean;
  onSubmit: (text: string, rect: DOMRect) => void;
}

export default function Landing({ leaving, onSubmit }: Props) {
  const [text, setText] = useState('');

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t || leaving) return;
    const el = document.getElementById('landing-input');
    const rect = el?.getBoundingClientRect();
    if (rect) onSubmit(t, rect);
  };

  return (
    <div className={`landing${leaving ? ' leaving' : ''}`}>
      <div className="landing-glow" />
      <div className="landing-inner">
        <div className="landing-tag">
          <span className="landing-dot" />
          spaceLearn · 学习树
        </div>

        <h1 className="landing-title">
          把一次追问
          <br />
          长成一棵知识树
        </h1>

        <p className="landing-sub">
          主干往下是课程，枝往右是好奇。<br />
          追问一个新概念，不会弄丢主线，也不会污染上下文。
        </p>

        <form className="landing-form" onSubmit={submit}>
          <input
            id="landing-input"
            className="landing-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="想研究什么？例如：Transformer 的注意力机制到底怎么算"
            autoFocus
            maxLength={120}
          />
          <button className="landing-btn" type="submit" disabled={!text.trim()}>
            开始研究
          </button>
        </form>

        <div className="landing-meta">
          <span>数据只存在本机</span>
          <span className="dot">·</span>
          <span>自带 API Key</span>
          <span className="dot">·</span>
          <span>无账号、无云端</span>
        </div>
      </div>
    </div>
  );
}
