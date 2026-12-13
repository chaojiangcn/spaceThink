"use client";

import { useLocale } from "@/lib/locale";

export default function ExplorationAnimation() {
  const { t } = useLocale();

  return (
    <div className="exploration-visual" role="img" aria-label={t("A conversation branches into an independent exploration while the original thread remains intact.")}>
      <svg className="exploration-svg" viewBox="0 0 780 270" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="explore-branch" x1="306" y1="150" x2="486" y2="66" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8B7CF6" stopOpacity=".45" />
            <stop offset="1" stopColor="#6C8CFF" />
          </linearGradient>
          <linearGradient id="explore-glow" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#A78BFA" />
            <stop offset="1" stopColor="#6D8CFF" />
          </linearGradient>
          <filter id="explore-shadow" x="-30%" y="-40%" width="160%" height="190%">
            <feDropShadow dx="0" dy="9" stdDeviation="12" floodColor="#25213A" floodOpacity=".09" />
          </filter>
          <filter id="explore-halo" x="-300%" y="-300%" width="700%" height="700%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        <g className="explore-connectors">
          <path className="explore-line explore-line-main" d="M294 151H350C399 151 398 205 456 205H484" />
          <path className="explore-line explore-line-branch" d="M294 151H350C399 151 398 67 456 67H484" />
          <path className="explore-line explore-line-branch-draw" d="M294 151H350C399 151 398 67 456 67H484" />
          <circle cx="350" cy="151" r="13" fill="#8B7CF6" opacity=".12" className="explore-pulse-halo" />
          <circle cx="350" cy="151" r="4.5" fill="#8576E8" />
          <circle className="explore-traveler" r="4" fill="#fff" stroke="#8274E8" strokeWidth="2">
            <animateMotion dur="2.6s" repeatCount="indefinite" path="M294 151H350C399 151 398 67 456 67H484" />
          </circle>
        </g>

        <g className="explore-card explore-origin" filter="url(#explore-shadow)">
          <rect x="24" y="78" width="270" height="146" rx="16" className="explore-card-bg" />
          <rect x="42" y="96" width="25" height="25" rx="8" fill="#F0EEFA" />
          <path d="M50 108.5H59M50 113H56" stroke="#8375D8" strokeWidth="1.5" strokeLinecap="round" />
          <text x="76" y="106" className="explore-eyebrow">{t("ORIGINAL CONVERSATION")}</text>
          <text x="42" y="146" className="explore-card-title">{t("Why do ideas connect?")}</text>
          <text x="42" y="166" className="explore-card-copy">{t("AI response · 3 insights")}</text>
          <rect x="42" y="184" width="218" height="25" rx="7" fill="#F3F0FC" className="explore-insight-bg" />
          <circle cx="54" cy="196.5" r="3" fill="#8979E9" />
          <text x="64" y="200" className="explore-insight-text">{t("A new question emerges")}</text>
          <path d="M260 196.5H278" stroke="#8979E9" strokeWidth="1.5" strokeLinecap="round" />
        </g>

        <g className="explore-card explore-branch-card" filter="url(#explore-shadow)">
          <rect x="484" y="20" width="270" height="94" rx="16" className="explore-card-bg explore-branch-bg" />
          <rect x="502" y="38" width="25" height="25" rx="8" fill="#F0EDFF" />
          <path d="M510 50.5H519M514.5 46V55" stroke="#8171E5" strokeWidth="1.5" strokeLinecap="round" />
          <text x="536" y="48" className="explore-eyebrow explore-accent-text">{t("NEW EXPLORATION")}</text>
          <text x="502" y="82" className="explore-card-title">{t("Follow the new question")}</text>
          <text x="502" y="99" className="explore-card-copy">{t("A separate path, your own context")}</text>
          <circle className="explore-branch-arrival" cx="484" cy="67" r="4" fill="#8171E5" />
        </g>

        <g className="explore-card explore-original-card" filter="url(#explore-shadow)">
          <rect x="484" y="158" width="270" height="94" rx="16" className="explore-card-bg" />
          <rect x="502" y="176" width="25" height="25" rx="8" fill="#F3F1ED" />
          <path d="M510 188.5H519M510 193H516" stroke="#8B8178" strokeWidth="1.5" strokeLinecap="round" />
          <text x="536" y="186" className="explore-eyebrow">{t("ORIGINAL THREAD")}</text>
          <text x="502" y="220" className="explore-card-title">{t("Pick up right where you left off")}</text>
          <text x="502" y="237" className="explore-card-copy">{t("Nothing lost. Always here to return to.")}</text>
        </g>
      </svg>
      <div className="exploration-mobile" aria-hidden="true">
        <div className="exploration-mobile-card exploration-mobile-origin">
          <span className="exploration-mobile-kicker">{t("ORIGINAL CONVERSATION")}</span>
          <strong>{t("Why do ideas connect?")}</strong>
          <span>{t("AI response · 3 insights")}</span>
          <div className="exploration-mobile-insight">{t("A new question emerges")}</div>
        </div>
        <div className="exploration-mobile-fork">
          <span />
          <span />
        </div>
        <div className="exploration-mobile-branches">
          <div className="exploration-mobile-card exploration-mobile-new">
            <span className="exploration-mobile-kicker">{t("NEW EXPLORATION")}</span>
            <strong>{t("Follow the new question")}</strong>
            <span>{t("A separate path, your own context")}</span>
          </div>
          <div className="exploration-mobile-card exploration-mobile-return">
            <span className="exploration-mobile-kicker">{t("ORIGINAL THREAD")}</span>
            <strong>{t("Pick up right where you left off")}</strong>
            <span>{t("Nothing lost. Always here to return to.")}</span>
          </div>
        </div>
      </div>
      <div className="exploration-caption">
        <span className="exploration-caption-dot" />
        <span>{t("One thought becomes many. The original stays yours.")}</span>
      </div>
    </div>
  );
}
