/**
 * sound.ts — soft machine-room sounds, synthesised with the Web Audio API
 * (no audio files). Each machine animation (RoomState.pulse) plays a matching
 * sound for as long as it runs: keypunch clacks, reader ticks, tape whirr,
 * printer chatter, sorter thunks.
 *
 * Silent where Web Audio isn't available (e.g. tests), and when muted. The
 * mute setting is remembered on this device.
 */

export const SOUND_KEY = 'punchline.sound.v1';

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let noise: AudioBuffer | null = null;
let muted = readMuted();
const voices = new Map<string, GainNode>();
const listeners = new Set<(muted: boolean) => void>();

function readMuted(): boolean {
  try {
    return globalThis.localStorage?.getItem(SOUND_KEY) === 'off';
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  try {
    globalThis.localStorage?.setItem(SOUND_KEY, next ? 'off' : 'on');
  } catch {
    /* ignore */
  }
  if (next) for (const k of [...voices.keys()]) stopVoice(k);
  for (const l of listeners) l(next);
}

export function onMutedChange(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function audio(): Ctx | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const C =
      (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    try {
      ctx = new C();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

function noiseBuffer(c: Ctx): AudioBuffer {
  if (noise) return noise;
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = b;
  return b;
}

/** A short filtered noise burst (clicks, clacks, paper). */
function burst(
  c: Ctx,
  out: AudioNode,
  t: number,
  o: { freq: number; q?: number; dur: number; gain: number; type?: BiquadFilterType },
) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.value = o.freq;
  f.Q.value = o.q ?? 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(o.gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5, o.dur + 0.02);
}

/** A short tone (thunks, blips). */
function tone(
  c: Ctx,
  out: AudioNode,
  t: number,
  o: { freq: number; to?: number; dur: number; gain: number; type?: OscillatorType },
) {
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  const g = c.createGain();
  g.gain.setValueAtTime(o.gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + o.dur + 0.02);
}

/** A steady whirr for `dur` seconds (tape reels). */
function whirr(c: Ctx, out: AudioNode, t: number, dur: number, gain: number) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 520;
  f.Q.value = 2;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.25);
  g.gain.setValueAtTime(gain, t + Math.max(0.3, dur - 0.35));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  // A gentle wobble, like reels speeding up and slowing down.
  const lfo = c.createOscillator();
  lfo.frequency.value = 6;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 120;
  lfo.connect(lfoGain).connect(f.frequency);
  src.connect(f).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
  lfo.start(t);
  lfo.stop(t + dur + 0.05);
}

function stopVoice(key: string) {
  const v = voices.get(key);
  if (!v || !ctx) return;
  const t = ctx.currentTime;
  v.gain.cancelScheduledValues(t);
  v.gain.setValueAtTime(v.gain.value, t);
  v.gain.linearRampToValueAtTime(0, t + 0.05);
  window.setTimeout(() => v.disconnect(), 120);
  voices.delete(key);
}

/**
 * Play the sound for a machine activity, lasting about `ms` milliseconds.
 * A new sound for the same machine replaces the old one.
 */
export function playMachineSound(station: string, kind: string, ms: number): void {
  if (muted) return;
  const c = audio();
  if (!c) return;
  stopVoice(station);
  const out = c.createGain();
  out.gain.value = 0.8;
  out.connect(c.destination);
  voices.set(station, out);

  const t0 = c.currentTime + 0.02;
  const dur = Math.min(Math.max(ms, 200), 9000) / 1000;
  const end = t0 + dur;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);

  switch (kind) {
    case 'punch': {
      // Keypunch / card punch: steady clacks, with a thunk as each card moves on.
      for (let t = t0, i = 0; t < end; t += rnd(0.09, 0.13), i++) {
        burst(c, out, t, { freq: rnd(1700, 2600), q: 1.4, dur: 0.035, gain: 0.32 });
        if (i % 9 === 8) tone(c, out, t, { freq: 150, to: 90, dur: 0.08, gain: 0.18 });
      }
      break;
    }
    case 'read': {
      // Card reader: fast, light ticking.
      for (let t = t0; t < end; t += 0.045) burst(c, out, t, { freq: 3200, q: 2, dur: 0.02, gain: 0.12 });
      break;
    }
    case 'wind':
    case 'rewind': {
      whirr(c, out, t0, dur, 0.09);
      break;
    }
    case 'print': {
      // Line printer: a chattering burst for each line.
      for (let t = t0; t < end; t += 0.14) {
        burst(c, out, t, { freq: 900, q: 0.8, dur: 0.06, gain: 0.22 });
        tone(c, out, t, { freq: 260, dur: 0.03, gain: 0.04, type: 'square' });
      }
      break;
    }
    case 'sort': {
      // Sorter: cards dropping into pockets.
      for (let t = t0; t < end; t += rnd(0.15, 0.22)) {
        tone(c, out, t, { freq: rnd(110, 150), to: 70, dur: 0.09, gain: 0.2 });
        burst(c, out, t, { freq: 1200, dur: 0.025, gain: 0.12 });
      }
      break;
    }
    case 'add': {
      // A deck landing on the stack: a short paper shuffle.
      burst(c, out, t0, { freq: 2500, type: 'highpass', q: 0.7, dur: 0.18, gain: 0.12 });
      burst(c, out, t0 + 0.12, { freq: 2200, type: 'highpass', q: 0.7, dur: 0.12, gain: 0.08 });
      break;
    }
    case 'store':
    case 'load':
    case 'delete': {
      // Tape rack: a reel clunking in or out.
      tone(c, out, t0, { freq: 180, to: 110, dur: 0.12, gain: 0.2 });
      burst(c, out, t0, { freq: 1500, dur: 0.03, gain: 0.15 });
      break;
    }
    case 'busy': {
      // CPU: very quiet blips while it works.
      for (let t = t0; t < end; t += rnd(0.2, 0.35)) {
        tone(c, out, t, { freq: rnd(900, 1800), dur: 0.04, gain: 0.02 });
      }
      break;
    }
    default:
      burst(c, out, t0, { freq: 2000, dur: 0.03, gain: 0.15 });
  }

  window.setTimeout(() => {
    if (voices.get(station) === out) {
      voices.delete(station);
      out.disconnect();
    }
  }, (dur + 0.4) * 1000);
}

/** One crisp punch click (used as the title letters pop in). */
export function playPunchClick(): void {
  if (muted) return;
  const c = audio();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.005;
  burst(c, c.destination, t, { freq: 2200, q: 1.4, dur: 0.035, gain: 0.25 });
}
