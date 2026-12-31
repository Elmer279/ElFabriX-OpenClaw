import React from 'react';
import { ORB_STATES, type OrbState } from '../data/elfabrixCommandData';

export const HIGH_TECH_ORB_SRC = '/src/assets/images/high_tech_ai_orb_1798693285946.jpg';

interface ElFabriXOrbProps {
  state: OrbState;
  isDark: boolean;
  reducedMotion: boolean;
  activeOperation: string;
  micActive?: boolean;
  audioLevel?: number;
  onToggleListen?: () => void;
  variant?: 'default' | 'deck';
}

const STATE_PALETTE: Record<
  OrbState,
  {
    primary: string;
    secondary: string;
    glow: string;
    coreFilter: string;
    labelDark: string;
    labelLight: string;
  }
> = {
  IDLE: {
    primary: '#22D3EE',
    secondary: '#38BDF8',
    glow: 'rgba(34, 211, 238, 0.42)',
    coreFilter: 'brightness(1.06) saturate(1.12)',
    labelDark: 'text-cyan-300',
    labelLight: 'text-cyan-700',
  },
  LISTENING: {
    primary: '#10B981',
    secondary: '#22D3EE',
    glow: 'rgba(16, 185, 129, 0.5)',
    coreFilter: 'hue-rotate(-38deg) brightness(1.14) saturate(1.25)',
    labelDark: 'text-emerald-300',
    labelLight: 'text-emerald-700',
  },
  THINKING: {
    primary: '#38BDF8',
    secondary: '#818CF8',
    glow: 'rgba(99, 102, 241, 0.48)',
    coreFilter: 'hue-rotate(28deg) brightness(1.18) saturate(1.3)',
    labelDark: 'text-sky-300',
    labelLight: 'text-sky-700',
  },
  SPEAKING: {
    primary: '#2DD4BF',
    secondary: '#22D3EE',
    glow: 'rgba(45, 212, 191, 0.52)',
    coreFilter: 'hue-rotate(-14deg) brightness(1.18) saturate(1.22)',
    labelDark: 'text-teal-300',
    labelLight: 'text-teal-700',
  },
  WORKING: {
    primary: '#0EA5E9',
    secondary: '#22D3EE',
    glow: 'rgba(14, 165, 233, 0.52)',
    coreFilter: 'brightness(1.2) saturate(1.28)',
    labelDark: 'text-cyan-200',
    labelLight: 'text-sky-700',
  },
  'NEEDS APPROVAL': {
    primary: '#F59E0B',
    secondary: '#FBBF24',
    glow: 'rgba(245, 158, 11, 0.48)',
    coreFilter: 'hue-rotate(168deg) brightness(1.14) saturate(1.45)',
    labelDark: 'text-amber-300',
    labelLight: 'text-amber-700',
  },
  ERROR: {
    primary: '#F43F5E',
    secondary: '#FB7185',
    glow: 'rgba(244, 63, 94, 0.52)',
    coreFilter: 'hue-rotate(142deg) brightness(1.14) saturate(1.6)',
    labelDark: 'text-rose-300',
    labelLight: 'text-rose-700',
  },
  OFFLINE: {
    primary: '#64748B',
    secondary: '#94A3B8',
    glow: 'rgba(100, 116, 139, 0.2)',
    coreFilter: 'grayscale(1) brightness(0.65)',
    labelDark: 'text-slate-400',
    labelLight: 'text-slate-600',
  },
};

const WAVE_HEIGHTS = [16, 26, 38, 28, 46, 34, 52, 34, 46, 28, 38, 26, 16];

function HighTechOrbCore({
  palette,
  isEnergetic,
  isStopped,
  clampedLevel,
  micActive,
  state,
  showWaveform = false,
}: {
  palette: (typeof STATE_PALETTE)[OrbState];
  isEnergetic: boolean;
  isStopped: boolean;
  clampedLevel: number;
  micActive: boolean;
  state: OrbState;
  showWaveform?: boolean;
}) {
  const pausedClass = isStopped ? 'efx-anim-paused' : '';
  const liveScale =
    !isStopped && (micActive || state === 'SPEAKING')
      ? 1 + clampedLevel * 0.14
      : 1;

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {/* Deep ambient plasma aura */}
      <div
        className="absolute -inset-4 rounded-full pointer-events-none transition-all duration-150"
        style={{
          background: `radial-gradient(circle, ${palette.glow} 0%, rgba(14,165,233,0.16) 44%, transparent 72%)`,
          opacity: state === 'OFFLINE' ? 0.25 : 0.9,
          transform: `scale(${liveScale.toFixed(3)})`,
        }}
      />

      {/* Outward sonar/neural ripple rings when active */}
      {!isStopped && (
        <>
          <div
            className={`absolute inset-3 rounded-full border pointer-events-none ${
              isEnergetic ? 'efx-sonar-ring' : ''
            }`}
            style={{
              borderColor: palette.primary,
              opacity: isEnergetic ? undefined : 0.18,
            }}
          />
          {isEnergetic && (
            <div
              className="absolute inset-3 rounded-full border pointer-events-none efx-sonar-ring-delay"
              style={{ borderColor: palette.secondary }}
            />
          )}
        </>
      )}

      {/* Edited High-Tech AI Neural Orb Image — screen-blended seamlessly */}
      <div
        className="absolute inset-[6%] rounded-full overflow-hidden pointer-events-none flex items-center justify-center transition-transform duration-100"
        style={{
          transform: `scale(${(1 + (micActive || state === 'SPEAKING' ? clampedLevel * 0.1 : 0)).toFixed(3)})`,
          mixBlendMode: 'screen',
          WebkitMaskImage:
            'radial-gradient(circle, rgba(0,0,0,1) 58%, rgba(0,0,0,0.85) 72%, rgba(0,0,0,0) 99%)',
          maskImage:
            'radial-gradient(circle, rgba(0,0,0,1) 58%, rgba(0,0,0,0.85) 72%, rgba(0,0,0,0) 99%)',
        }}
      >
        <img
          src={HIGH_TECH_ORB_SRC}
          alt=""
          referrerPolicy="no-referrer"
          className={`w-[116%] h-[116%] max-w-none object-cover select-none ${
            isEnergetic ? 'efx-core-image-active' : 'efx-core-image'
          } ${pausedClass}`}
          style={{
            filter: palette.coreFilter,
            opacity: state === 'OFFLINE' ? 0.48 : 0.96,
          }}
        />
      </div>

      {/* 3D Tumbling Gyroscopic Plasma Rings (J.A.R.V.I.S. / Ultron kinetic feel) */}
      <div className="efx-gyro-scene absolute inset-[4%] pointer-events-none z-10" aria-hidden="true">
        <div
          className={`absolute inset-0 rounded-full border-[1.8px] ${
            isEnergetic ? 'efx-gyro-a-fast' : 'efx-gyro-a'
          } ${pausedClass}`}
          style={{
            borderColor: palette.primary,
            boxShadow: `0 0 14px ${palette.glow}, inset 0 0 12px ${palette.glow}`,
            opacity: state === 'OFFLINE' ? 0.28 : 0.85,
          }}
        />
        <div
          className={`absolute inset-[4%] rounded-full border-[1.5px] border-dashed ${
            isEnergetic ? 'efx-gyro-b-fast' : 'efx-gyro-b'
          } ${pausedClass}`}
          style={{
            borderColor: palette.secondary,
            boxShadow: `0 0 12px ${palette.glow}`,
            opacity: state === 'OFFLINE' ? 0.25 : 0.78,
          }}
        />
        <div
          className={`absolute inset-[8%] rounded-full border-[1.3px] ${
            isEnergetic ? 'efx-gyro-c-fast' : 'efx-gyro-c'
          } ${pausedClass}`}
          style={{
            borderColor: '#e0f2fe',
            boxShadow: `0 0 10px ${palette.primary}`,
            opacity: state === 'OFFLINE' ? 0.2 : 0.65,
          }}
        />
      </div>

      {/* Outer Precision HUD Telemetry Arcs & Orbiting Nodes */}
      <svg
        viewBox="0 0 280 280"
        className="w-full h-full relative z-20 overflow-visible pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <filter id="efx-orb-hud-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer dashed compass ring */}
        <g
          style={{ transformOrigin: '140px 140px' }}
          className={`efx-ring-slow ${pausedClass}`}
        >
          <circle
            cx="140"
            cy="140"
            r="130"
            fill="none"
            stroke={palette.primary}
            strokeOpacity={state === 'OFFLINE' ? '0.2' : '0.38'}
            strokeWidth="1.2"
            strokeDasharray="4 8 18 8"
          />
          <circle cx="140" cy="10" r="3" fill={palette.primary} filter="url(#efx-orb-hud-glow)" />
          <circle cx="270" cy="140" r="2.2" fill="#e0f2fe" opacity="0.85" />
          <circle cx="10" cy="140" r="2.2" fill={palette.secondary} opacity="0.8" />
        </g>

        {/* Segmented JARVIS locking arc */}
        <g
          style={{ transformOrigin: '140px 140px' }}
          className={`${isEnergetic ? 'efx-ring-fast' : 'efx-ring-mid'} ${pausedClass}`}
          filter="url(#efx-orb-hud-glow)"
        >
          <circle
            cx="140"
            cy="140"
            r="116"
            fill="none"
            stroke={palette.primary}
            strokeWidth="2.8"
            strokeOpacity="0.86"
            strokeDasharray="62 48 16 42 54 68"
            strokeLinecap="round"
          />
          <circle
            cx="140"
            cy="140"
            r="109"
            fill="none"
            stroke="#e0f2fe"
            strokeWidth="1.1"
            strokeOpacity="0.58"
            strokeDasharray="36 60 22 46"
          />
        </g>

        {/* Inner counter-spinning tick ring */}
        <g
          style={{ transformOrigin: '140px 140px' }}
          className={`efx-ring-mid ${pausedClass}`}
        >
          <circle
            cx="140"
            cy="140"
            r="84"
            fill="none"
            stroke={palette.secondary}
            strokeOpacity={state === 'OFFLINE' ? '0.18' : '0.45'}
            strokeWidth="1.2"
            strokeDasharray="2 7"
          />
        </g>
      </svg>

      {/* Live voice waveform bars inside the Deck orb when active */}
      {showWaveform && (micActive || state === 'SPEAKING' || state === 'THINKING') && (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="flex items-center justify-center gap-[3px] h-5">
            {[0.55, 0.9, 1.2, 0.85, 1.35, 0.85, 1.2, 0.9, 0.55].map((mult, idx) => {
              const base = state === 'THINKING' ? 7 : 6 + clampedLevel * 12;
              const barHeight = Math.max(4, Math.min(20, Math.round(base * mult)));
              return (
                <span
                  key={idx}
                  className={`w-[2.5px] rounded-full transition-all duration-75 ${
                    !isStopped && clampedLevel < 0.05 ? 'efx-wave-bar' : ''
                  }`}
                  style={{
                    height: `${barHeight}px`,
                    backgroundColor: palette.primary,
                    boxShadow: `0 0 8px ${palette.primary}`,
                    animationDelay: `${(idx * 0.07).toFixed(2)}s`,
                    animationDuration:
                      state === 'LISTENING' || state === 'SPEAKING' ? '0.65s' : '1s',
                  }}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function ElFabriXOrb({
  state,
  isDark,
  reducedMotion,
  activeOperation,
  micActive = false,
  audioLevel = 0,
  onToggleListen,
  variant = 'default',
}: ElFabriXOrbProps) {
  const palette = STATE_PALETTE[state];
  const meta = ORB_STATES.find((s) => s.state === state) ?? ORB_STATES[0];
  const isEnergetic =
    state === 'LISTENING' ||
    state === 'THINKING' ||
    state === 'SPEAKING' ||
    state === 'WORKING';
  const isStopped = reducedMotion || state === 'OFFLINE';
  const clampedLevel = Math.max(0, Math.min(1, audioLevel));

  if (variant === 'deck') {
    return (
      <div className="relative flex flex-col items-center justify-center select-none w-full py-2">
        <button
          type="button"
          onClick={onToggleListen}
          aria-pressed={micActive}
          aria-label={
            micActive
              ? 'Stop listening to voice instruction'
              : `Tap ElFabriX to speak. Current state: ${meta.label}`
          }
          title={micActive ? 'Tap to stop & send' : 'Tap ElFabriX to speak'}
          className="relative flex items-center justify-center w-[min(calc(218px+2cm),88vw)] sm:w-[min(calc(248px+2cm),100%)] aspect-square rounded-full cursor-pointer transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <HighTechOrbCore
            palette={palette}
            isEnergetic={isEnergetic}
            isStopped={isStopped}
            clampedLevel={clampedLevel}
            micActive={micActive}
            state={state}
            showWaveform
          />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center select-none">
      {/* Orb Stage (clickable to talk when handler provided) */}
      {onToggleListen ? (
        <button
          type="button"
          onClick={onToggleListen}
          aria-pressed={micActive}
          aria-label={
            micActive
              ? 'Stop listening to voice instruction'
              : `Tap ElFabriX Orb to speak an instruction. Current state: ${meta.label}`
          }
          title={micActive ? 'Tap to stop & send' : 'Tap Orb to speak'}
          className="relative flex items-center justify-center w-[min(calc(236px+2cm),88vw)] sm:w-[min(calc(264px+2cm),100%)] aspect-square rounded-full cursor-pointer transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <HighTechOrbCore
            palette={palette}
            isEnergetic={isEnergetic}
            isStopped={isStopped}
            clampedLevel={clampedLevel}
            micActive={micActive}
            state={state}
          />
        </button>
      ) : (
        <div
          className="relative flex items-center justify-center w-[min(calc(236px+2cm),88vw)] sm:w-[min(calc(264px+2cm),100%)] aspect-square"
          role="img"
          aria-label={`ElFabriX visual orb in ${meta.label} state: ${meta.description}`}
        >
          <HighTechOrbCore
            palette={palette}
            isEnergetic={isEnergetic}
            isStopped={isStopped}
            clampedLevel={clampedLevel}
            micActive={micActive}
            state={state}
          />
        </div>
      )}

      {onToggleListen && (
        <p className={`text-[11px] font-mono mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {micActive ? 'Tap orb when finished speaking' : 'Tap orb to speak your instruction'}
        </p>
      )}

      {/* Animated Waveform */}
      <div className="flex items-center justify-center gap-1 h-12 mt-1" aria-hidden="true">
        {WAVE_HEIGHTS.map((h, i) => (
          <span
            key={i}
            className={`w-[3px] rounded-full efx-wave-bar ${
              isStopped || !isEnergetic ? 'efx-anim-paused' : ''
            }`}
            style={{
              height: `${
                isEnergetic
                  ? Math.min(58, Math.round(h * (0.72 + clampedLevel * 0.55)))
                  : Math.round(h * 0.32)
              }px`,
              backgroundColor: palette.primary,
              boxShadow: isEnergetic ? `0 0 8px ${palette.glow}` : undefined,
              opacity: state === 'OFFLINE' ? 0.3 : isEnergetic ? 0.92 : 0.45,
              animationDelay: `${(i * 0.08).toFixed(2)}s`,
              animationDuration:
                state === 'LISTENING' || state === 'SPEAKING'
                  ? '0.8s'
                  : state === 'THINKING'
                  ? '1.05s'
                  : '1.35s',
            }}
          />
        ))}
      </div>

      {/* Explicit State Readout */}
      <div className="mt-2 space-y-1 max-w-lg">
        <p
          className={`font-mono text-sm font-semibold tracking-wider ${
            isDark ? palette.labelDark : palette.labelLight
          }`}
        >
          {meta.label}
        </p>
        <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
          {activeOperation || meta.description}
        </p>
      </div>
    </div>
  );
}
