import Image from 'next/image';
import { useLocale } from '@/lib/locale';

interface Props {
  leaving: boolean;
}

export default function Landing({ leaving }: Props) {
  const { t } = useLocale();
  return (
    <div className={`landing${leaving ? ' leaving' : ''}`}>
      <div className="landing-glow" />
      <div className="landing-inner">
        <Image className="landing-brand-mark" src="/brand/Cutie-Boo-Icon.png" alt="Cutie Boo" width={56} height={56} priority />
        <div className="landing-tag">
          <span className="landing-dot" />
          Cutie Boo · {t('AI Knowledge Exploration')}
        </div>

        <h1 className="landing-title">
          {t('Explore beyond')}
          <br />
          {t('the conversation')}
        </h1>

        <p className="landing-sub">
          {t('Follow your curiosity, branch into new directions, and keep the original conversation in view.')}<br />
          {t('Every idea can become a new path to explore.')}
        </p>

        <div className="landing-form landing-form-placeholder" aria-hidden="true">
          <span>{t('What would you like to explore?')}</span>
          <span className="landing-btn">{t('Start exploring')}</span>
        </div>

        <div className="landing-meta">
          <span>{t('Stored locally')}</span>
          <span className="dot">·</span>
          <span>{t('Bring your own API key')}</span>
          <span className="dot">·</span>
          <span>{t('No account or cloud sync')}</span>
        </div>
      </div>
    </div>
  );
}
