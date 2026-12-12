import Image from 'next/image';

interface Props {
  leaving: boolean;
}

export default function Landing({ leaving }: Props) {
  return (
    <div className={`landing${leaving ? ' leaving' : ''}`}>
      <div className="landing-glow" />
      <div className="landing-inner">
        <Image className="landing-brand-mark" src="/brand/SpaceThink-Icon.svg" alt="SpaceThink" width={56} height={56} priority />
        <div className="landing-tag">
          <span className="landing-dot" />
          SpaceThink · AI Knowledge Exploration
        </div>

        <h1 className="landing-title">
          Explore beyond
          <br />
          the conversation
        </h1>

        <p className="landing-sub">
          Follow your curiosity, branch into new directions, and keep the original conversation in view.<br />
          Every idea can become a new path to explore.
        </p>

        <div className="landing-form landing-form-placeholder" aria-hidden="true">
          <span>What would you like to explore? e.g. How does attention work in Transformers?</span>
          <span className="landing-btn">Start exploring</span>
        </div>

        <div className="landing-meta">
          <span>Stored locally</span>
          <span className="dot">·</span>
          <span>Bring your own API key</span>
          <span className="dot">·</span>
          <span>No account or cloud sync</span>
        </div>
      </div>
    </div>
  );
}
