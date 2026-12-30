import React from 'react';
import { ORB_STATES, type OrbState } from '../data/elfabrixCommandData';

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
    labelDark: string;
    labelLight: string;
  }
> = {
  IDLE: {
    primary: '#22D3EE',
    secondary: '#38BDF8',
    glow: 'rgba(34, 211, 238, 0.34)',
    labelDark: 'text-cyan-300',
    labelLight: 'text-cyan-700',
  },
  LISTENING: {
    primary: '#10B981',
    secondary: '#22D3EE',
    glow: 'rgba(16, 185, 129, 0.42)',
    labelDark: 'text-emerald-300',
    labelLight: 'text-emerald-700',
  },
  THINKING: {
    primary: '#38BDF8',
    secondary: '#818CF8',
    glow: 'rgba(56, 189, 248, 0.4)',
    labelDark: 'text-sky-300',
    labelLight: 'text-sky-700',
  },
  SPEAKING: {
    primary: '#2DD4BF',
    secondary: '#22D3EE',
    glow: 'rgba(45, 212, 191, 0.42)',
    labelDark: 'text-teal-300',
    labelLight: 'text-teal-700',
  },
  WORKING: {
    primary: '#0EA5E9',
    secondary: '#22D3EE',
    glow: 'rgba(14, 165, 233, 0.42)',
    labelDark: 'text-cyan-200',
    labelLight: 'text-sky-700',
  },
  'NEEDS APPROVAL': {
    primary: '#F59E0B',
    secondary: '#FBBF24',
    glow: 'rgba(245, 158, 11, 0.4)',
    labelDark: 'text-amber-300',
    labelLight: 'text-amber-700',
  },
  ERROR: {
    primary: '#F43F5E',
    secondary: '#FB7185',
    glow: 'rgba(244, 63, 94, 0.4)',
    labelDark: 'text-rose-300',
    labelLight: 'text-rose-700',
  },
  OFFLINE: {
    primary: '#64748B',
    secondary: '#94A3B8',
    glow: 'rgba(100, 116, 139, 0.2)',
    labelDark: 'text-slate-400',
    labelLight: 'text-slate-600',
  },
};

const WAVE_HEIGHTS = [16, 26, 38, 28, 46, 34, 52, 34, 46, 28, 38, 26, 16];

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
          className="relative flex items-center justify-center w-[210px] h-[210px] sm:w-[238px] sm:h-[238px] rounded-full cursor-pointer transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          {/* Ambient blue halo (pulses with live voice level) */}
          <div
            className="absolute -inset-3 rounded-full pointer-events-none transition-transform duration-100"
            style={{
              background: `radial-gradient(circle, ${palette.glow} 0%, rgba(14,165,233,0.18) 45%, transparent 72%)`,
              opacity: state === 'OFFLINE' ? 0.3 : 0.92 + clampedLevel * 0.08,
              transform:
                !isStopped && (micActive || state === 'SPEAKING')
                  ? `scale(${(1 + clampedLevel * 0.16).toFixed(3)})`
                  : undefined,
            }}
          />

          <svg viewBox="0 0 280 280" className="w-full h-full relative z-10 overflow-visible" aria-hidden="true">
            <defs>
              <radialGradient id="efx-deck-core" cx="50%" cy="46%" r="58%">
                <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.45" />
                <stop offset="55%" stopColor="#06224e" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#020a1f" stopOpacity="0.98" />
              </radialGradient>
              <linearGradient id="efx-deck-metal" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
                <stop offset="28%" stopColor="#38bdf8" stopOpacity="0.9" />
                <stop offset="52%" stopColor="#0f2957" stopOpacity="0.92" />
                <stop offset="78%" stopColor="#22d3ee" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#081a3d" stopOpacity="0.95" />
              </linearGradient>
              <filter id="efx-deck-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Outer segmented metallic housing ring */}
            <g
              style={{ transformOrigin: '140px 140px' }}
              className={`efx-ring-slow ${isStopped ? 'efx-anim-paused' : ''}`}
            >
              <circle
                cx="140"
                cy="140"
                r="122"
                fill="none"
                stroke="url(#efx-deck-metal)"
                strokeWidth="12"
                strokeDasharray="110 22 46 18 90 20 34 24"
                strokeLinecap="round"
                opacity="0.92"
              />
              <circle
                cx="140"
                cy="140"
                r="128"
                fill="none"
                stroke={palette.primary}
                strokeWidth="1.4"
                strokeDasharray="18 14 48 16"
                opacity="0.7"
              />
            </g>

            {/* Electric cyan bright inner arc segments */}
            <g
              style={{ transformOrigin: '140px 140px' }}
              className={`${isEnergetic ? 'efx-ring-fast' : 'efx-ring-mid'} ${isStopped ? 'efx-anim-paused' : ''}`}
              filter="url(#efx-deck-glow)"
            >
              <circle
                cx="140"
                cy="140"
                r="102"
                fill="none"
                stroke={palette.primary}
                strokeWidth="7"
                strokeDasharray="76 58 34 52 84 44"
                strokeLinecap="round"
              />
              <circle
                cx="140"
                cy="140"
                r="88"
                fill="none"
                stroke="#e0f2fe"
                strokeWidth="2.2"
                strokeDasharray="64 42 28 38"
                opacity="0.88"
              />
            </g>

            {/* Inner dark armored core */}
            <circle
              cx="140"
              cy="140"
              r="76"
              fill="url(#efx-deck-core)"
              stroke={palette.primary}
              strokeWidth="2"
              strokeOpacity="0.8"
            />
            <circle
              cx="140"
              cy="140"
              r="68"
              fill="none"
              stroke="#7dd3fc"
              strokeOpacity="0.35"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
          </svg>

          {/* Centered Bold Metallic Typography + Live Voice Waveform */}
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center">
            <span
              className="text-xl sm:text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_0_16px_rgba(34,211,238,0.85)]"
            >
              ElFabriX AI
            </span>
            <span className={`text-[10px] font-mono uppercase tracking-[0.22em] mt-1 ${palette.labelDark}`}>
              {meta.label}
            </span>
            {(micActive || state === 'SPEAKING' || state === 'THINKING') && (
              <div className="flex items-center justify-center gap-[3px] h-5 mt-1.5" aria-hidden="true">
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
                        animationDelay: `${(idx * 0.07).toFixed(2)}s`,
                        animationDuration: state === 'LISTENING' || state === 'SPEAKING' ? '0.65s' : '1s',
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </button>

        {/* Holographic Glowing Pedestal Base */}
        <div className="relative -mt-3 w-48 sm:w-56 h-8 flex items-center justify-center pointer-events-none" aria-hidden="true">
          <div
            className="w-full h-5 rounded-[100%] border-2"
            style={{
              borderColor: palette.primary,
              boxShadow: `0 0 24px ${palette.glow}, inset 0 0 18px ${palette.glow}`,
              background: `radial-gradient(ellipse at center, ${palette.glow} 0%, transparent 72%)`,
            }}
          />
          <div
            className="absolute w-32 h-3 rounded-[100%] border"
            style={{
              borderColor: '#e0f2fe',
              opacity: 0.7,
              boxShadow: `0 0 14px ${palette.primary}`,
            }}
          />
        </div>
      </div>
    );
  }

  const orbStageContent = (
    <>
        {/* Ambient radial field */}
        <div
          className="absolute inset-4 rounded-full pointer-events-none transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle, ${palette.glow} 0%, transparent 70%)`,
            opacity: state === 'OFFLINE' ? 0.35 : 0.9,
          }}
        />

        {/* Rotating SVG Rings & Orbital Nodes */}
        <svg
          viewBox="0 0 260 260"
          className="w-full h-full relative z-10 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="efx-core-grad" cx="42%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity={state === 'OFFLINE' ? '0.28' : '0.88'} />
              <stop offset="32%" stopColor={palette.primary} stopOpacity={state === 'OFFLINE' ? '0.4' : '0.92'} />
              <stop offset="72%" stopColor={palette.secondary} stopOpacity={state === 'OFFLINE' ? '0.2' : '0.52'} />
              <stop offset="100%" stopColor={isDark ? '#0B1220' : '#E2E8F0'} stopOpacity="0.15" />
            </radialGradient>
            <linearGradient id="efx-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.95" />
              <stop offset="50%" stopColor={palette.secondary} stopOpacity="0.18" />
              <stop offset="100%" stopColor={palette.primary} stopOpacity="0.72" />
            </linearGradient>
          </defs>

          {/* Outer orbital ring with ticks */}
          <g
            style={{ transformOrigin: '130px 130px' }}
            className={`efx-ring-slow ${isStopped ? 'efx-anim-paused' : ''}`}
          >
            <circle
              cx="130"
              cy="130"
              r="116"
              fill="none"
              stroke={palette.primary}
              strokeOpacity={isDark ? '0.24' : '0.32'}
              strokeWidth="1.2"
              strokeDasharray="6 10"
            />
            <circle cx="130" cy="14" r="3" fill={palette.primary} opacity="0.9" />
            <circle cx="246" cy="130" r="2.2" fill={palette.secondary} opacity="0.75" />
            <circle cx="14" cy="130" r="2.2" fill={palette.secondary} opacity="0.65" />
          </g>

          {/* Middle counter-rotating geometric ring */}
          <g
            style={{ transformOrigin: '130px 130px' }}
            className={`efx-ring-mid ${isStopped ? 'efx-anim-paused' : ''}`}
          >
            <circle
              cx="130"
              cy="130"
              r="98"
              fill="none"
              stroke="url(#efx-ring-grad)"
              strokeWidth="2"
              strokeDasharray="78 34 26 30"
            />
            <circle cx="130" cy="228" r="3.4" fill={palette.secondary} />
          </g>

          {/* Inner fast precision arc */}
          <g
            style={{ transformOrigin: '130px 130px' }}
            className={`${isEnergetic ? 'efx-ring-fast' : 'efx-ring-slow'} ${
              isStopped ? 'efx-anim-paused' : ''
            }`}
          >
            <circle
              cx="130"
              cy="130"
              r="80"
              fill="none"
              stroke={palette.primary}
              strokeOpacity="0.65"
              strokeWidth="2.5"
              strokeDasharray="48 64 20 52"
              strokeLinecap="round"
            />
            <circle cx="210" cy="130" r="2.5" fill="#FFFFFF" opacity="0.85" />
          </g>

          {/* Subtle core housing */}
          <circle
            cx="130"
            cy="130"
            r="64"
            fill={isDark ? '#0D172B' : '#F8FAFC'}
            fillOpacity={isDark ? '0.68' : '0.82'}
            stroke={palette.primary}
            strokeOpacity="0.35"
            strokeWidth="1"
          />

          {/* Glowing core sphere */}
          <g
            style={{ transformOrigin: '130px 130px' }}
            className={`${isEnergetic ? 'efx-orb-core-active' : 'efx-orb-core'} ${
              isStopped ? 'efx-anim-paused' : ''
            }`}
          >
            <circle cx="130" cy="130" r="56" fill="url(#efx-core-grad)" />
            {/* Original geometric monogram mark inside orb */}
            <polygon
              points="130,96 156,112 156,148 130,164 104,148 104,112"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={state === 'OFFLINE' ? '0.25' : '0.62'}
              strokeWidth="1.4"
            />
            <circle
              cx="130"
              cy="130"
              r="14"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={state === 'OFFLINE' ? '0.25' : '0.78'}
              strokeWidth="1.4"
            />
            <circle
              cx="130"
              cy="130"
              r="4.5"
              fill="#FFFFFF"
              opacity={state === 'OFFLINE' ? '0.35' : '0.95'}
            />
          </g>
        </svg>
    </>
  );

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
          className="relative flex items-center justify-center w-[228px] h-[228px] sm:w-[256px] sm:h-[256px] rounded-full cursor-pointer transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          {orbStageContent}
        </button>
      ) : (
        <div
          className="relative flex items-center justify-center w-[228px] h-[228px] sm:w-[256px] sm:h-[256px]"
          role="img"
          aria-label={`ElFabriX visual orb in ${meta.label} state: ${meta.description}`}
        >
          {orbStageContent}
        </div>
      )}

      {onToggleListen && (
        <p className={`text-[11px] font-mono mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {micActive ? 'Tap orb when finished speaking' : 'Tap orb to speak your instruction'}
        </p>
      )}

      {/* Animated Waveform */}
      <div
        className="flex items-center justify-center gap-1 h-12 mt-1"
        aria-hidden="true"
      >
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
