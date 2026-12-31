export type OrbVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type OrbVoiceLanguage = 'Taglish' | 'English' | 'Filipino';

export const ORB_VOICES: Array<{ id: OrbVoiceName; label: string; style: string }> = [
  { id: 'Kore', label: 'Kore', style: 'Calm executive' },
  { id: 'Zephyr', label: 'Zephyr', style: 'Bright & clear' },
  { id: 'Puck', label: 'Puck', style: 'Warm & upbeat' },
  { id: 'Charon', label: 'Charon', style: 'Deep & composed' },
  { id: 'Fenrir', label: 'Fenrir', style: 'Direct & crisp' },
];

export const ORB_VOICE_STORAGE_KEYS = {
  voice: 'elfabrix_orb_voice',
  language: 'elfabrix_orb_language',
  rate: 'elfabrix_orb_rate',
  muted: 'elfabrix_orb_muted',
} as const;

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult:
    | ((e: {
        results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((ev?: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

export function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function loadSavedVoiceName(): OrbVoiceName {
  if (typeof window === 'undefined') return 'Kore';
  try {
    const saved = window.localStorage.getItem(ORB_VOICE_STORAGE_KEYS.voice) || '';
    if (ORB_VOICES.some((v) => v.id === saved)) return saved as OrbVoiceName;
  } catch {
    // ignore storage access errors
  }
  return 'Kore';
}

export function loadSavedVoiceLanguage(): OrbVoiceLanguage {
  if (typeof window === 'undefined') return 'Taglish';
  try {
    const saved = window.localStorage.getItem(ORB_VOICE_STORAGE_KEYS.language);
    if (saved === 'English' || saved === 'Filipino' || saved === 'Taglish') return saved;
  } catch {
    // ignore storage access errors
  }
  return 'Taglish';
}

export function loadSavedSpeechRate(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const parsed = Number(window.localStorage.getItem(ORB_VOICE_STORAGE_KEYS.rate));
    if (Number.isFinite(parsed) && parsed >= 0.75 && parsed <= 1.5) return parsed;
  } catch {
    // ignore storage access errors
  }
  return 1;
}

export function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export async function transcribeOrbAudioBlob(
  blob: Blob
): Promise<{ transcript: string; error?: string }> {
  const audioBase64 = await blobToBase64(blob);
  const res = await fetch('/api/elfabrix/orb/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType: blob.type || 'audio/webm',
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { transcript?: string; error?: string };
  if (!res.ok) {
    return { transcript: '', error: data.error || 'Could not transcribe voice clip.' };
  }
  return { transcript: (data.transcript || '').trim() };
}

export function createMicLevelMonitor(
  stream: MediaStream,
  onLevel: (level: number) => void
): () => void {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) return () => undefined;

  let ctx: AudioContext | null = null;
  let rafId = 0;
  let stopped = false;

  try {
    ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;
    source.connect(analyser);
    const bins = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (stopped) return;
      analyser.getByteFrequencyData(bins);
      let sum = 0;
      const sampleCount = Math.min(bins.length, 40);
      for (let i = 0; i < sampleCount; i++) {
        sum += bins[i];
      }
      const avg = sampleCount > 0 ? sum / (sampleCount * 255) : 0;
      onLevel(Math.min(1, avg * 2.2));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  } catch {
    // Graceful no-op if Web Audio is blocked
  }

  return () => {
    stopped = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    onLevel(0);
    if (ctx) {
      ctx.close().catch(() => undefined);
      ctx = null;
    }
  };
}

export function describeMicError(err: unknown): string {
  const errName = String((err as { name?: string })?.name || '');
  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    return 'Microphone permission was denied. Allow mic access in your browser settings and try again.';
  }
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return 'No microphone device was found. Connect a microphone or type your instruction.';
  }
  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return 'Your microphone is busy in another app or tab. Close it and try again.';
  }
  return 'Microphone access was blocked or unavailable. Allow mic access or type your instruction.';
}

export async function fetchOrbSpeechAudio(
  text: string,
  language: OrbVoiceLanguage,
  voice: OrbVoiceName
): Promise<{ blob: Blob; voice: string } | null> {
  const res = await fetch('/api/elfabrix/orb/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language, voice }),
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as {
    audioBase64?: string;
    mimeType?: string;
    voice?: string;
  };
  if (!data.audioBase64) return null;
  const binary = atob(data.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return {
    blob: new Blob([bytes], { type: data.mimeType || 'audio/wav' }),
    voice: data.voice || voice,
  };
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

/**
 * Call synchronously inside a click / keydown / mic gesture handler so Chrome
 * permits playback after async /api/elfabrix/orb and /api/elfabrix/orb/speak calls.
 */
export function unlockOrbAudio(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    if (!audioUnlocked) {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
      audioUnlocked = true;
    }
  } catch {
    // ignore unlock failures
  }
}

export interface OrbPlaybackResult {
  started: boolean;
  blockedByAutoplay: boolean;
  stop: () => void;
}

export async function playOrbAudioBlob(
  blob: Blob,
  rate: number,
  callbacks: { onEnded: () => void; onError: () => void }
): Promise<OrbPlaybackResult> {
  const clampedRate = Number.isFinite(rate) ? Math.min(1.5, Math.max(0.75, rate)) : 1;
  const ctx = getSharedAudioContext();

  // Primary path: Web Audio API (survives async fetch delays inside iframes once unlocked)
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        const arrayBuf = await blob.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
        const source = ctx.createBufferSource();
        source.buffer = audioBuf;
        source.playbackRate.value = clampedRate;
        source.connect(ctx.destination);
        let stopped = false;
        source.onended = () => {
          if (!stopped) callbacks.onEnded();
        };
        source.start(0);
        return {
          started: true,
          blockedByAutoplay: false,
          stop: () => {
            if (stopped) return;
            stopped = true;
            try {
              source.stop();
            } catch {
              // already stopped
            }
            try {
              source.disconnect();
            } catch {
              // ignore
            }
          },
        };
      }
    } catch {
      // Fall through to HTMLAudioElement fallback
    }
  }

  // Secondary path: HTMLAudioElement
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.playbackRate = clampedRate;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    URL.revokeObjectURL(url);
  };
  audio.onended = () => {
    cleanup();
    callbacks.onEnded();
  };
  audio.onerror = () => {
    cleanup();
    callbacks.onError();
  };
  try {
    await audio.play();
    return {
      started: true,
      blockedByAutoplay: false,
      stop: () => {
        audio.pause();
        cleanup();
      },
    };
  } catch (err: any) {
    cleanup();
    const blocked = String(err?.name || '') === 'NotAllowedError';
    return {
      started: false,
      blockedByAutoplay: blocked,
      stop: () => undefined,
    };
  }
}

