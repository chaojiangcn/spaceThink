import Image from 'next/image';
import { useLocale } from '@/lib/locale';
import ExplorationAnimation from './ExplorationAnimation';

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
          Cutie Boo · {t('AI-powered knowledge exploration')}
        </div>

        <h1 className="landing-title">
          {t('Follow every new question.')}
          <br />
          {t('Keep your original thread.')}
        </h1>

        <p className="landing-sub">
          {t('Branch from any insight in an AI response and explore it independently.')}<br />
          {t('Your original conversation stays intact, ready whenever you want to return.')}
        </p>

        <ExplorationAnimation />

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
