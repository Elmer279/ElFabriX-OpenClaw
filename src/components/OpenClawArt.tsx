import React from 'react';

export function OpenClawEmblem({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="oc-ring" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#2dd4bf" />
        </linearGradient>
        <linearGradient id="oc-claw-a" x1="18" y1="14" x2="36" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f0f9ff" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id="oc-claw-b" x1="32" y1="12" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#99f6e4" />
          <stop offset="100%" stopColor="#0ea5e9" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="#071633" stroke="url(#oc-ring)" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="23" stroke="rgba(125,211,252,0.22)" strokeWidth="1" strokeDasharray="3 3" />
      {/* Three precision claw arcs converging at core node */}
      <path d="M20 42C18 31 22 21 30 15C27 24 27 32 30 41L20 42Z" fill="url(#oc-claw-a)" />
      <path d="M32 45C31 32 33 20 39 13C38 23 39 33 43 42L32 45Z" fill="url(#oc-claw-b)" opacity="0.95" />
      <path d="M44 41C47 33 47 25 44 19C49 26 51 35 48 43L44 41Z" fill="#a78bfa" opacity="0.9" />
      <circle cx="32" cy="46" r="4" fill="#f8fafc" />
    </svg>
  );
}

export function OpenClawCrest({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 56" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="crest-center" x1="32" y1="6" x2="32" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5eead4" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="crest-side" x1="12" y1="18" x2="52" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="28" r="22" fill="rgba(45, 212, 191, 0.08)" />
      <path d="M32 8C26 19 25 32 32 44C39 32 38 19 32 8Z" fill="url(#crest-center)" />
      <path d="M16 21C16 32 22 41 30 45C27 34 23 26 16 21Z" fill="url(#crest-side)" />
      <path d="M48 21C48 32 42 41 34 45C37 34 41 26 48 21Z" fill="url(#crest-side)" />
      <path d="M8 32C12 40 19 45 27 46C22 39 15 34 8 32Z" fill="#0ea5e9" fillOpacity="0.65" />
      <path d="M56 32C52 40 45 45 37 46C42 39 49 34 56 32Z" fill="#0ea5e9" fillOpacity="0.65" />
    </svg>
  );
}

export function TopBannerBackdrop() {
  return (
    <svg
      viewBox="0 0 1440 88"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tb-sky" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#071636" />
          <stop offset="32%" stopColor="#163c6e" />
          <stop offset="52%" stopColor="#2a5d91" />
          <stop offset="72%" stopColor="#132e58" />
          <stop offset="100%" stopColor="#07122b" />
        </linearGradient>
        <radialGradient id="tb-glow" cx="50%" cy="100%" r="36%">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.38" />
          <stop offset="42%" stopColor="#38bdf8" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#071636" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tb-ridge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0e2c52" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#060f26" stopOpacity="1" />
        </linearGradient>
      </defs>
      <rect width="1440" height="88" fill="url(#tb-sky)" />
      <rect width="1440" height="88" fill="url(#tb-glow)" />
      {/* Subtle geometric horizon ridges matching atmospheric header silhouette */}
      <path
        d="M0 72 L130 48 L270 64 L410 38 L560 56 L720 42 L880 58 L1040 36 L1190 54 L1330 40 L1440 58 L1440 88 L0 88 Z"
        fill="rgba(16, 48, 88, 0.55)"
      />
      <path
        d="M0 80 L190 60 L360 72 L520 58 L690 74 L860 56 L1020 72 L1200 58 L1350 68 L1440 62 L1440 88 L0 88 Z"
        fill="url(#tb-ridge)"
      />
      {/* Subtle orbital grid lines */}
      <g stroke="rgba(147, 210, 255, 0.14)" strokeWidth="1" fill="none">
        <path d="M240 24 Q480 4 720 26 T1200 18" />
        <path d="M180 54 Q520 28 840 48 T1300 32" opacity="0.6" />
      </g>
      <g fill="#7dd3fc" opacity="0.45">
        <circle cx="410" cy="38" r="2" />
        <circle cx="560" cy="56" r="1.8" />
        <circle cx="880" cy="58" r="2" />
        <circle cx="1040" cy="36" r="2.2" />
        <circle cx="1190" cy="54" r="1.8" />
      </g>
      {/* Left and right scrims to guarantee crisp text readability */}
      <linearGradient id="tb-left-scrim" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#050e24" stopOpacity="0.88" />
        <stop offset="28%" stopColor="#050e24" stopOpacity="0.22" />
        <stop offset="72%" stopColor="#050e24" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#050e24" stopOpacity="0.82" />
      </linearGradient>
      <rect width="1440" height="88" fill="url(#tb-left-scrim)" />
    </svg>
  );
}

export function HeroBannerBackdrop() {
  return (
    <svg
      viewBox="0 0 920 180"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hb-bg" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="#0d3573" />
          <stop offset="48%" stopColor="#144b8f" />
          <stop offset="82%" stopColor="#0f566e" />
          <stop offset="100%" stopColor="#0a294d" />
        </linearGradient>
        <radialGradient id="hb-sun" cx="68%" cy="42%" r="38%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.42" />
          <stop offset="55%" stopColor="#2dd4bf" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#0d3573" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hb-warm" cx="84%" cy="76%" r="30%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#0a294d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hb-scrim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#071a3e" stopOpacity="0.92" />
          <stop offset="45%" stopColor="#09234f" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#09234f" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <rect width="920" height="180" fill="url(#hb-bg)" />
      <rect width="920" height="180" fill="url(#hb-sun)" />
      <rect width="920" height="180" fill="url(#hb-warm)" />

      {/* Layered digital terrain ridges */}
      <path
        d="M280 180 L390 112 L485 138 L610 74 L725 118 L845 64 L920 96 L920 180 Z"
        fill="rgba(8, 36, 74, 0.56)"
      />
      <path
        d="M350 180 L470 132 L575 148 L705 98 L815 132 L920 108 L920 180 Z"
        fill="rgba(6, 28, 60, 0.72)"
      />

      {/* Multi-agent orchestration graph motif on the right */}
      <g stroke="rgba(125, 211, 252, 0.36)" strokeWidth="1.5" fill="none">
        <path d="M585 96 L655 54 L736 74 L812 44" />
        <path d="M585 96 L668 122 L752 104 L842 128" />
        <path d="M655 54 L668 122" opacity="0.55" />
        <path d="M736 74 L752 104" opacity="0.7" />
        <path d="M736 74 L842 128" opacity="0.45" />
        <path d="M812 44 L842 128" opacity="0.4" />
      </g>

      {/* Node rings */}
      {[
        { cx: 585, cy: 96, r: 9, fill: '#38bdf8' },
        { cx: 655, cy: 54, r: 12, fill: '#60a5fa' },
        { cx: 668, cy: 122, r: 8, fill: '#2dd4bf' },
        { cx: 736, cy: 74, r: 16, fill: '#a78bfa' },
        { cx: 752, cy: 104, r: 7, fill: '#fbbf24' },
        { cx: 812, cy: 44, r: 10, fill: '#34d399' },
        { cx: 842, cy: 128, r: 11, fill: '#38bdf8' },
      ].map((node, idx) => (
        <g key={idx}>
          <circle cx={node.cx} cy={node.cy} r={node.r + 7} fill={node.fill} fillOpacity="0.14" />
          <circle cx={node.cx} cy={node.cy} r={node.r} fill="#0a2048" stroke={node.fill} strokeWidth="2" />
          <circle cx={node.cx} cy={node.cy} r={Math.max(2.5, node.r * 0.34)} fill={node.fill} />
        </g>
      ))}

      <rect width="920" height="180" fill="url(#hb-scrim)" />
    </svg>
  );
}

export function KpiSparkline({
  values,
  stroke,
  fillId,
}: {
  values: number[];
  stroke: string;
  fillId: string;
}) {
  const width = 96;
  const height = 40;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = Math.max(max - min, 1);

  const points = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - 4 - ((v - min) / range) * (height - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p}`).join(' ');
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-[74px] h-[34px] shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.34" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${fillId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function OperatorAvatar({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div
      className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-700 flex items-center justify-center text-xs font-bold text-white ring-2 ring-white/25 shrink-0 select-none"
      aria-hidden="true"
    >
      {initials || 'OC'}
    </div>
  );
}
