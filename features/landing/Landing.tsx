interface Props {
  leaving: boolean;
}

export default function Landing({ leaving }: Props) {
  return (
    <div className={`landing${leaving ? ' leaving' : ''}`}>
      <div className="landing-glow" />
      <div className="landing-inner">
        <div className="landing-tag">
          <span className="landing-dot" />
          spaceThink · 知识探索空间
        </div>

        <h1 className="landing-title">
          从一个知识点出发
          <br />
          展开新的探索路径
        </h1>

        <p className="landing-sub">
          沿着好奇心深入探索，让不同方向独立展开。<br />
          主体脉络始终保留，新的发现也能随时回溯。
        </p>

        <div className="landing-form landing-form-placeholder" aria-hidden="true">
          <span>想研究什么？例如：Transformer 的注意力机制到底怎么算</span>
          <span className="landing-btn">开始研究</span>
        </div>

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
