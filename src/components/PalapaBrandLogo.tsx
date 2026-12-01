import { useState } from 'react';

export type PalapaLogoVariant = 'primary' | 'secondary' | 'wordmark' | 'app-icon';

interface PalapaBrandLogoProps {
  variant: PalapaLogoVariant;
  height?: number;
  tone?: 'dark' | 'light';
  className?: string;
  alt?: string;
}

const BRAND_SHEET_SRC =
  '/assets/aistudio/Gemini_Generated_Image_mwekvzmwekvzmwek_3d9dab38.jpeg';
const SHEET_WIDTH = 1200;
const SHEET_HEIGHT = 896;

const CROP_RECTS: Record<
  PalapaLogoVariant,
  { cx: number; cy: number; cw: number; ch: number; darkSurface: boolean }
> = {
  primary: { cx: 110, cy: 138, cw: 670, ch: 166, darkSurface: false },
  secondary: { cx: 918, cy: 138, cw: 172, ch: 166, darkSurface: false },
  wordmark: { cx: 342, cy: 446, cw: 518, ch: 76, darkSurface: false },
  'app-icon': { cx: 518, cy: 655, cw: 164, ch: 163, darkSurface: true },
};

const DEFAULT_ALTS: Record<PalapaLogoVariant, string> = {
  primary: 'PALAPA — Industrial Intelligence Platform',
  secondary: 'PALAPA Logo Mark',
  wordmark: 'PALAPA',
  'app-icon': 'PALAPA Application Icon',
};

export function PalapaBrandLogo({
  variant,
  height = 36,
  tone = 'dark',
  className = '',
  alt,
}: PalapaBrandLogoProps) {
  const [failed, setFailed] = useState(false);
  const rect = CROP_RECTS[variant];
  const width = Math.round((height * rect.cw) / rect.ch);
  const isLight = tone === 'light' && !rect.darkSurface;

  if (failed) {
    if (variant === 'wordmark' || variant === 'primary') {
      return (
        <span
          className={`inline-flex items-center font-display font-bold tracking-tight ${
            isLight ? 'text-white' : 'text-[#142B50]'
          } ${className}`}
          style={{ height }}
        >
          PALAPA
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg bg-[#142B50] font-display font-bold text-cyan-300 ${className}`}
        style={{ width, height }}
      >
        P
      </span>
    );
  }

  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden select-none ${
        rect.darkSurface ? 'rounded-[22%] shadow-sm' : ''
      } ${className}`}
      style={{ width, height }}
    >
      <img
        src={BRAND_SHEET_SRC}
        alt={alt ?? DEFAULT_ALTS[variant]}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
        className={`pointer-events-none absolute block ${
          rect.darkSurface
            ? ''
            : isLight
              ? 'mix-blend-screen'
              : 'mix-blend-multiply'
        }`}
        style={{
          maxWidth: 'none',
          width: `${(SHEET_WIDTH / rect.cw) * 100}%`,
          height: `${(SHEET_HEIGHT / rect.ch) * 100}%`,
          left: `${-(rect.cx / rect.cw) * 100}%`,
          top: `${-(rect.cy / rect.ch) * 100}%`,
          filter: isLight
            ? 'grayscale(1) invert(1) contrast(1.8) brightness(1.15)'
            : undefined,
        }}
      />
    </span>
  );
}
