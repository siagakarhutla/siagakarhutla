import React from 'react';

interface LogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
  variant?: 'light' | 'dark';
}

/**
 * Pure SVG Brand Logo for SiagaKarhutla (shield + Arjuno-Welirang twin ridge + hotspot signal).
 * Never uses PNG or emoji placeholders.
 */
export const Logo: React.FC<LogoProps> = ({
  size = 36,
  showText = true,
  subtitle = 'Tahura Raden Soerjo',
  variant = 'light',
}) => {
  const titleColor = variant === 'dark' ? 'text-white' : 'text-slate-900';
  const subColor = variant === 'dark' ? 'text-emerald-300' : 'text-emerald-700';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Logo SiagaKarhutla"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="skShieldGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#065F46" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
          <linearGradient id="skFlameGrad" x1="32" y1="14" x2="32" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="55%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <linearGradient id="skRidgeGrad" x1="12" y1="38" x2="52" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
        </defs>
        <path
          d="M32 4L54 12.5V30.5C54 44.6 44.6 55.6 32 60C19.4 55.6 10 44.6 10 30.5V12.5L32 4Z"
          fill="url(#skShieldGrad)"
          stroke="#34D399"
          strokeWidth="2"
        />
        <circle
          cx="32"
          cy="27"
          r="14"
          stroke="#34D399"
          strokeOpacity="0.3"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <path
          d="M32 13C32 13 40.5 21.2 40.5 28.5C40.5 33.4 36.7 37.3 32 37.3C27.3 37.3 23.5 33.4 23.5 28.5C23.5 25.1 25.4 21.8 27.6 19.6C27.5 22.1 28.8 23.8 30.2 24.4C29.4 20.6 30.5 16.2 32 13Z"
          fill="url(#skFlameGrad)"
        />
        <path
          d="M32 24.5C32 24.5 35.4 28.1 35.4 31.1C35.4 33.1 33.9 34.7 32 34.7C30.1 34.7 28.6 33.1 28.6 31.1C28.6 29.2 30.2 26.8 32 24.5Z"
          fill="#FEF3C7"
        />
        <path
          d="M14.5 41.5L24.5 31.5L31.5 38.5L39.5 29.5L49.5 41.5C46 49.2 39.6 54.4 32 57.1C24.4 54.4 18 49.2 14.5 41.5Z"
          fill="url(#skRidgeGrad)"
        />
        <path
          d="M20 45.5L28 41.5L36 44.5L44 39.5"
          stroke="#ECFDF5"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="45.5" r="2" fill="#FBBF24" />
        <circle cx="44" cy="39.5" r="2" fill="#34D399" />
      </svg>

      {showText && (
        <div className="leading-tight">
          <div className={`font-bold tracking-tight text-lg ${titleColor}`}>
            Siaga<span className="text-orange-500">Karhutla</span>
          </div>
          {subtitle && <div className={`text-[11px] font-medium ${subColor}`}>{subtitle}</div>}
        </div>
      )}
    </div>
  );
};
