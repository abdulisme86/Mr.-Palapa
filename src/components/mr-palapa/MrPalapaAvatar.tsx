import { useState } from 'react';
import type { MrPalapaAnimationState } from './MrPalapaAnimationController';

interface MrPalapaAvatarProps {
  animationState: MrPalapaAnimationState;
  size: number;
  tiltDeg?: number;
  isChatOpen: boolean;
  onClick: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
}

const MR_PALAPA_IMAGE_SRC = '/assets/aistudio/PhotoRoom-20261130_081402_67201f36.png';

export function MrPalapaAvatar({
  animationState,
  size,
  tiltDeg = 0,
  isChatOpen,
  onClick,
  onPointerDown,
}: MrPalapaAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const stateBodyClass = (() => {
    switch (animationState) {
      case 'thinking':
        return 'animate-mr-palapa-think';
      case 'greeting':
        return 'animate-mr-palapa-greet';
      case 'success':
        return 'animate-mr-palapa-success';
      case 'listening':
        return 'scale-[1.04]';
      case 'speaking':
        return 'animate-mr-palapa-breathe';
      case 'error':
        return '-rotate-2';
      case 'idle':
      default:
        return 'animate-mr-palapa-breathe';
    }
  })();

  const visorGlowStyle = (() => {
    switch (animationState) {
      case 'listening':
        return 'drop-shadow(0 0 12px rgba(34, 211, 238, 0.45)) drop-shadow(0 10px 14px rgba(11, 22, 44, 0.28))';
      case 'thinking':
        return 'drop-shadow(0 0 16px rgba(56, 189, 248, 0.58)) drop-shadow(0 10px 16px rgba(11, 22, 44, 0.3))';
      case 'success':
        return 'drop-shadow(0 0 12px rgba(22, 163, 74, 0.35)) drop-shadow(0 10px 14px rgba(11, 22, 44, 0.25))';
      case 'error':
        return 'drop-shadow(0 0 10px rgba(217, 119, 6, 0.28)) drop-shadow(0 10px 14px rgba(11, 22, 44, 0.25))';
      default:
        return 'drop-shadow(0 10px 14px rgba(11, 22, 44, 0.24))';
    }
  })();

  return (
    <div
      className="relative flex flex-col items-center justify-start select-none"
      style={{
        width: Math.max(size, 112),
        transform: `rotate(${tiltDeg.toFixed(1)}deg)`,
      }}
    >
      <button
        type="button"
        onPointerDown={onPointerDown}
        onClick={onClick}
        aria-label={
          isChatOpen
            ? 'Mr. Palapa — Click to minimize chat'
            : 'Mr. Palapa — Click to open Ask Mr. Palapa chat'
        }
        title="Mr. Palapa — Your Intelligent Industrial Companion"
        style={{ width: size, height: size }}
        className={`pointer-events-auto group relative flex shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-cyan-500 ${stateBodyClass}`}
      >
        {imageFailed ? (
          <div className="flex h-full w-full items-center justify-center rounded-full border-2 border-[#45DDF5] bg-[#142B50] font-display text-xl font-bold text-[#45DDF5] shadow-lg">
            P
          </div>
        ) : (
          <div className="relative h-full w-full animate-mr-palapa-sway">
            <img
              src={MR_PALAPA_IMAGE_SRC}
              alt="Mr. Palapa — Your Intelligent Industrial Companion"
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setImageFailed(true)}
              style={{ filter: visorGlowStyle }}
              className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
            />

            {/* Subtle blinking & eye glance visor overlay aligned to Mr. Palapa's cyan visor */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[27%] top-[33%] flex h-[17%] items-center justify-between px-[6%]"
            >
              <span
                className={`h-[34%] w-[36%] origin-center rounded-full bg-[#09283B]/80 ${
                  animationState === 'idle' || animationState === 'speaking'
                    ? 'animate-mr-palapa-blink'
                    : 'scale-y-0 opacity-0'
                }`}
              />
              <span
                className={`h-[34%] w-[36%] origin-center rounded-full bg-[#09283B]/80 ${
                  animationState === 'idle' || animationState === 'speaking'
                    ? 'animate-mr-palapa-blink'
                    : 'scale-y-0 opacity-0'
                }`}
              />
            </div>

            {/* Subtle cyan eye illumination highlight during listening / thinking */}
            {(animationState === 'listening' || animationState === 'thinking') && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-[28%] top-[33%] h-[18%] rounded-full bg-cyan-300/20 blur-[4px] ${
                  animationState === 'thinking' ? 'animate-mr-palapa-glance' : ''
                }`}
              />
            )}
          </div>
        )}
      </button>

      {/* Subtle hover thruster glow beneath Mr. Palapa */}
      <div
        aria-hidden="true"
        className={`mt-0.5 h-1.5 w-10 rounded-full blur-[2px] transition-colors duration-200 ${
          animationState === 'thinking' || animationState === 'listening'
            ? 'bg-[#45DDF5]/60'
            : 'bg-[#45DDF5]/30'
        }`}
      />

      {/* Floating label directly under the robot */}
      <button
        type="button"
        onClick={onClick}
        className="pointer-events-auto mt-1 rounded-md border border-[#45DDF5]/60 bg-[#142B50]/95 px-2.5 py-0.5 font-display text-[11px] font-semibold tracking-wide text-white shadow-[0_6px_16px_rgba(20,43,80,0.35)] backdrop-blur-sm transition-colors hover:border-[#45DDF5] hover:bg-[#2776B9] focus-visible:outline-2 focus-visible:outline-[#45DDF5] whitespace-nowrap"
      >
        Ask Mr. Palapa
      </button>
    </div>
  );
}
