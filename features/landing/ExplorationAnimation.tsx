"use client";

import { useLocale } from "@/lib/locale";

export default function ExplorationAnimation() {
  const { t } = useLocale();

  return (
    <div
      className="exploration-visual exploration-visual-diagram"
      role="img"
      aria-label={t("A conversation branches into an independent exploration while the original thread remains intact.")}
    >
      <svg
        className="exploration-svg exploration-diagram-svg"
        viewBox="0 0 780 270"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="diagram-branch" x1="292" y1="132" x2="494" y2="62" gradientUnits="userSpaceOnUse">
            <stop stopColor="#A69BE8" stopOpacity=".45" />
            <stop offset="1" stopColor="#718CF5" />
          </linearGradient>
          <linearGradient id="diagram-card-accent" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#A99AF0" />
            <stop offset="1" stopColor="#7795F5" />
          </linearGradient>
          <filter id="diagram-card-shadow" x="-25%" y="-35%" width="150%" height="180%">
            <feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#28233D" floodOpacity=".07" />
          </filter>
        </defs>

        {/* Branching paths: the original route stays still while the new route animates. */}
        <path className="diagram-path diagram-path-original" d="M286 132H352C410 132 403 204 466 204H494" />
        <path className="diagram-path diagram-path-branch-base" d="M286 132H352C410 132 403 62 466 62H494" />
        <path className="diagram-path diagram-path-branch" d="M286 132H352C410 132 403 62 466 62H494" />
        <circle cx="352" cy="132" r="14" className="diagram-origin-halo" />
        <circle cx="352" cy="132" r="4" fill="#8D7DE8" />
        <circle className="diagram-particle" r="4" fill="#fff" stroke="#8375E8" strokeWidth="2">
          <animateMotion dur="3.2s" repeatCount="indefinite" path="M286 132H352C410 132 403 62 466 62H494" />
        </circle>

        {/* Starting conversation: abstract message shapes, no language-specific copy. */}
        <g filter="url(#diagram-card-shadow)">
          <rect x="24" y="57" width="262" height="150" rx="17" className="diagram-card" />
          <circle cx="49" cy="83" r="9" fill="#EDEAFB" />
          <path d="M45 83H53M49 79V87" stroke="#8375D8" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="67" y="78" width="83" height="6" rx="3" className="diagram-skeleton-strong" />
          <rect x="43" y="108" width="185" height="8" rx="4" className="diagram-skeleton-main" />
          <rect x="43" y="124" width="151" height="6" rx="3" className="diagram-skeleton-muted" />
          <rect x="43" y="148" width="219" height="39" rx="9" className="diagram-insight" />
          <circle cx="58" cy="167.5" r="4" fill="#8A7AE8" />
          <rect x="71" y="164" width="112" height="7" rx="3.5" className="diagram-skeleton-insight" />
          <rect x="71" y="176" width="72" height="4" rx="2" className="diagram-skeleton-muted" />
        </g>

        {/* New branch: highlighted but visually quiet. */}
        <g className="diagram-new-card" filter="url(#diagram-card-shadow)">
          <rect x="494" y="17" width="262" height="91" rx="16" className="diagram-card diagram-card-new" />
          <circle cx="519" cy="43" r="9" fill="#EEEAFE" />
          <path d="M515 43H523M519 39V47" stroke="#8171E5" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="537" y="40" width="94" height="6" rx="3" className="diagram-skeleton-strong" />
          <rect x="513" y="66" width="198" height="7" rx="3.5" className="diagram-skeleton-main" />
          <rect x="513" y="81" width="137" height="5" rx="2.5" className="diagram-skeleton-muted" />
          <circle cx="494" cy="62" r="4" fill="#8375E8" className="diagram-branch-end" />
        </g>

        {/* Original thread remains present and unchanged. */}
        <g filter="url(#diagram-card-shadow)">
          <rect x="494" y="158" width="262" height="91" rx="16" className="diagram-card" />
          <circle cx="519" cy="184" r="9" fill="#F0EEEA" />
          <path d="M515 182H523M515 186H521" stroke="#8B8178" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="537" y="181" width="78" height="6" rx="3" className="diagram-skeleton-strong" />
          <rect x="513" y="207" width="190" height="7" rx="3.5" className="diagram-skeleton-main" />
          <rect x="513" y="222" width="119" height="5" rx="2.5" className="diagram-skeleton-muted" />
        </g>
      </svg>
    </div>
  );
}
