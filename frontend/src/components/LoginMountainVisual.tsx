import React from 'react';

/**
 * Full-bleed atmospheric pure-SVG backdrop for the Login stage:
 * subtle topographic elevation contours, 3-layer Arjuno-Welirang mountain ridges,
 * pine forest skyline, drifting valley mist, and rising warm ember sparks.
 */
export const LoginMountainVisual: React.FC = () => {
  const embers = [
    { cx: 180, cy: 760, r: 2.2, delay: '0s', dur: '7.5s' },
    { cx: 340, cy: 810, r: 1.8, delay: '1.4s', dur: '8.2s' },
    { cx: 520, cy: 780, r: 2.5, delay: '2.6s', dur: '6.8s' },
    { cx: 690, cy: 830, r: 1.7, delay: '0.8s', dur: '9.0s' },
    { cx: 880, cy: 790, r: 2.1, delay: '3.2s', dur: '7.4s' },
    { cx: 1120, cy: 820, r: 1.9, delay: '1.9s', dur: '8.6s' },
    { cx: 1310, cy: 770, r: 2.3, delay: '4.1s', dur: '7.2s' },
  ];

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none" aria-hidden="true">
      {/* Subtle Topographic Elevation Contours */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <radialGradient id="alpineSkyGlow" cx="22%" cy="20%" r="65%">
            <stop offset="0%" stopColor="#277a52" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#0f2419" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#07110c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="emberHorizonGlow" cx="35%" cy="88%" r="48%">
            <stop offset="0%" stopColor="#d94e1f" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#b53d16" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#07110c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ridgeLayerFar" x1="720" y1="420" x2="720" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1b4d34" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0a1710" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="ridgeLayerMid" x1="720" y1="530" x2="720" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#133826" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#08130d" stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id="mistGrad" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#d6ebe0" stopOpacity="0" />
            <stop offset="35%" stopColor="#d6ebe0" stopOpacity="0.09" />
            <stop offset="70%" stopColor="#d6ebe0" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#d6ebe0" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#alpineSkyGlow)" />
        <rect width="1440" height="900" fill="url(#emberHorizonGlow)" />

        {/* Organic Topographic Contour Rings (like a mountain hiking map) */}
        <g stroke="#6ee7b7" strokeOpacity="0.07" strokeWidth="1.2">
          <path d="M-80 210 C 120 120, 320 260, 540 175 C 740 95, 980 230, 1210 150 C 1340 105, 1440 160, 1540 140" />
          <path d="M-80 285 C 140 195, 340 335, 570 250 C 780 170, 1010 305, 1240 225 C 1370 180, 1460 235, 1540 215" />
          <path d="M-80 365 C 160 280, 370 415, 610 330 C 820 255, 1040 385, 1280 305 C 1400 265, 1470 310, 1540 290" />
          <ellipse cx="260" cy="240" rx="190" ry="72" />
          <ellipse cx="260" cy="240" rx="125" ry="44" />
          <ellipse cx="260" cy="240" rx="64" ry="22" />
        </g>

        {/* Layer 1: Far Twin Peaks (Welirang & Arjuno Silhouette) */}
        <path
          d="M0 640 L120 570 L240 595 L380 460 L495 545 L610 510 L760 415 L910 540 L1075 495 L1230 575 L1360 535 L1440 585 L1440 900 L0 900 Z"
          fill="url(#ridgeLayerFar)"
        />

        {/* Drifting Valley Mist Band */}
        <path
          d="M-200 660 Q 180 615, 520 655 T 1220 645 T 1700 670 L1700 760 L-200 760 Z"
          fill="url(#mistGrad)"
          className="login-mist-drift"
        />

        {/* Layer 2: Mid Forested Slopes */}
        <path
          d="M0 725 L150 650 L310 685 L470 605 L650 665 L830 595 L1020 675 L1210 620 L1350 675 L1440 650 L1440 900 L0 900 Z"
          fill="url(#ridgeLayerMid)"
        />

        {/* Layer 3: Pine Forest Foreground Skyline */}
        <path
          d="M0 900 L0 795 L22 768 L44 798 L68 758 L92 794 L118 762 L146 802 L176 752 L206 798 L242 768 L272 805 L308 755 L344 798 L382 770 L418 810 L460 764 L498 804 L540 774 L582 815 L628 760 L670 806 L718 776 L764 812 L810 758 L856 805 L904 772 L950 812 L998 762 L1046 808 L1096 774 L1146 814 L1196 764 L1246 808 L1296 770 L1348 812 L1398 766 L1440 802 L1440 900 Z"
          fill="#06100b"
        />

        {/* Subtle Rising Ember Sparks */}
        {embers.map((e, idx) => (
          <circle
            key={idx}
            cx={e.cx}
            cy={e.cy}
            r={e.r}
            fill="#fb923c"
            className="login-ember-float"
            style={{ animationDelay: e.delay, animationDuration: e.dur }}
          />
        ))}
      </svg>
    </div>
  );
};
