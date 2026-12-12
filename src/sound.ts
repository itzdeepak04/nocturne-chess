export type ChessSound = 'move' | 'capture' | 'check' | 'checkmate' | 'draw';

const SOUND_KEY = 'nocturne_sound';
const VOLUME_KEY = 'nocturne_volume';

export function getSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
  } catch {}
  if (!enabled && audioCtx && audioCtx.state === 'running') {
    void audioCtx.suspend().catch(() => {});
  }
}

export function getSoundVolume(): number {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    if (stored === null) return 75;
    const raw = Number(stored);
    if (Number.isFinite(raw)) return Math.max(0, Math.min(100, Math.round(raw)));
  } catch {}
  return 75;
}

export function setSoundVolume(volume: number): number {
  const clamped = Math.max(0, Math.min(100, Math.round(volume)));
  try {
    localStorage.setItem(VOLUME_KEY, String(clamped));
    if (clamped > 0) localStorage.setItem(SOUND_KEY, 'on');
  } catch {}
  if (clamped <= 0 && audioCtx && audioCtx.state === 'running') {
    void audioCtx.suspend().catch(() => {});
  }
  return clamped;
}

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.1);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

function playTone(
  ctx: AudioContext,
  start: number,
  freq: number,
  endFreq: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playFilteredNoise(
  ctx: AudioContext,
  start: number,
  centerFreq: number,
  q: number,
  duration: number,
  gainPeak: number,
) {
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(centerFreq, start);
  filter.Q.setValueAtTime(q, start);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(start);
  source.stop(start + duration + 0.01);
}

/** Light single wooden tap for a regular step. */
function playMoveTap(ctx: AudioContext, start: number, scale: number) {
  playTone(ctx, start, 310, 135, 0.038, 0.14 * scale, 'sine');
  playFilteredNoise(ctx, start, 900, 2.0, 0.018, 0.11 * scale);
}

/** Heavy double-impact snap + bass thump for capturing an opponent's piece. */
function playCaptureImpact(ctx: AudioContext, start: number, scale: number) {
  playTone(ctx, start, 175, 48, 0.095, 0.32 * scale, 'sine');
  playFilteredNoise(ctx, start, 2600, 1.4, 0.04, 0.38 * scale);
  playTone(ctx, start + 0.032, 480, 190, 0.048, 0.18 * scale, 'triangle');
  playFilteredNoise(ctx, start + 0.032, 3400, 1.8, 0.025, 0.24 * scale);
}

export function playChessSound(
  kind: ChessSound,
  options: { enabled?: boolean; volume?: number; capture?: boolean; castle?: boolean; won?: boolean; skipImpact?: boolean } = {},
) {
  const { enabled = getSoundEnabled(), volume = getSoundVolume(), capture = false, castle = false, won = true, skipImpact = false } = options;
  const scale = Math.max(0, Math.min(1, volume / 100));
  if (!enabled || !getSoundEnabled() || scale <= 0 || getSoundVolume() <= 0) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const isCapture = kind === 'capture' || capture;

  if (!skipImpact) {
    if (isCapture) {
      playCaptureImpact(ctx, now, scale);
    } else {
      playMoveTap(ctx, now, scale);
      if (castle) playMoveTap(ctx, now + 0.085, scale);
    }
  }

  if (kind === 'check') {
    const offset = isCapture ? 0.07 : 0.045;
    playTone(ctx, now + offset, 659.25, 659.25, 0.14, 0.13 * scale, 'sine');
    playTone(ctx, now + offset + 0.075, 880, 880, 0.19, 0.14 * scale, 'triangle');
    return;
  }

  if (kind === 'checkmate') {
    const offset = skipImpact ? 0 : isCapture ? 0.08 : 0.05;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 311.13, 261.63];
    const step = won ? 0.09 : 0.12;
    notes.forEach((freq, i) => {
      const isLast = i === notes.length - 1;
      playTone(ctx, now + offset + i * step, freq, freq, isLast ? 0.48 : 0.18, (isLast ? 0.16 : 0.12) * scale, 'triangle');
    });
    return;
  }

  if (kind === 'draw') {
    const offset = skipImpact ? 0 : isCapture ? 0.08 : 0.05;
    playTone(ctx, now + offset, 587.33, 587.33, 0.18, 0.11 * scale, 'sine');
    playTone(ctx, now + offset + 0.13, 440.0, 440.0, 0.32, 0.11 * scale, 'sine');
  }
}
