// Звуки-заглушки, синтезируются WebAudio. Позже заменим на записанные файлы.
import { profile } from './state';

let ctx: AudioContext | null = null;
let sfxBus: GainNode, musicBus: GainNode;
const loops: Record<string, number> = {};
let drone: { stop: () => void } | null = null;

function ac(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    sfxBus = ctx.createGain(); sfxBus.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.connect(ctx.destination);
    applyVolumes();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function applyVolumes(): void {
  if (!ctx) return;
  sfxBus.gain.value = profile.volSfx;
  musicBus.gain.value = profile.volMusic * 0.6;
}

function tone(freq: number, dur: number, opt: { type?: OscillatorType; gain?: number; slide?: number; delay?: number; bus?: GainNode } = {}): void {
  const c = ac(); const t0 = c.currentTime + (opt.delay ?? 0);
  const o = c.createOscillator(); const g = c.createGain();
  o.type = opt.type ?? 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (opt.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opt.slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opt.gain ?? 0.3, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(opt.bus ?? sfxBus); o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise(dur: number, opt: { gain?: number; freq?: number; q?: number; delay?: number; attack?: number; bus?: GainNode } = {}): void {
  const c = ac(); const t0 = c.currentTime + (opt.delay ?? 0);
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = opt.freq ?? 1000; f.Q.value = opt.q ?? 1;
  const g = c.createGain();
  const a = opt.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(opt.gain ?? 0.3, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(opt.bus ?? sfxBus); src.start(t0); src.stop(t0 + dur + 0.05);
}

export const sfx = {
  click: () => tone(900, 0.05, { type: 'square', gain: 0.05 }),
  hover: () => tone(1400, 0.03, { type: 'sine', gain: 0.02 }),
  pick: () => { tone(520, 0.08, { gain: 0.12 }); tone(780, 0.1, { gain: 0.08, delay: 0.05 }); },
  attach: () => { noise(0.25, { freq: 300, q: 2, gain: 0.35 }); tone(90, 0.3, { gain: 0.25, slide: 0.6 }); },
  wrong: () => tone(180, 0.18, { type: 'sawtooth', gain: 0.06 }),
  heartbeat: () => { tone(55, 0.18, { gain: 0.5 }); tone(50, 0.16, { gain: 0.35, delay: 0.22 }); },
  tick: () => tone(3000, 0.015, { type: 'square', gain: 0.015 }),
  knock: () => { for (let i = 0; i < 3; i++) { noise(0.12, { freq: 180, q: 3, gain: 0.9, delay: i * 0.42 }); tone(70, 0.15, { gain: 0.5, delay: i * 0.42 }); } },
  squeak: () => { tone(2400, 0.12, { type: 'triangle', gain: 0.08, slide: 1.4 }); tone(2600, 0.1, { type: 'triangle', gain: 0.06, slide: 1.3, delay: 0.18 }); },
  chirp: () => { for (let i = 0; i < 3; i++) tone(3200 + i * 300, 0.06, { gain: 0.05, slide: 1.3, delay: i * 0.09 }); },
  cut: () => { noise(0.5, { freq: 2500, q: 0.8, gain: 0.4 }); tone(60, 0.6, { gain: 0.5, slide: 0.5, delay: 0.1 }); },
  breath: () => { noise(1.4, { freq: 600, q: 0.7, gain: 0.08, attack: 0.6 }); noise(1.2, { freq: 400, q: 0.7, gain: 0.06, attack: 0.5, delay: 1.6 }); },
  drip: () => tone(1200, 0.12, { gain: 0.05, slide: 0.4 }),
  buzz: () => noise(0.3, { freq: 120, q: 8, gain: 0.12 }),
  crunch: () => { noise(0.18, { freq: 900, q: 1.5, gain: 0.4 }); noise(0.15, { freq: 500, q: 2, gain: 0.3, delay: 0.12 }); },
  thud: () => { tone(80, 0.25, { gain: 0.4, slide: 0.5 }); noise(0.1, { freq: 400, q: 1, gain: 0.2 }); },
  scare: () => { noise(1.2, { freq: 800, q: 0.5, gain: 0.5 }); tone(110, 1.2, { type: 'sawtooth', gain: 0.15, slide: 0.5 }); },
  fall: () => { tone(600, 0.35, { type: 'triangle', gain: 0.06, slide: 0.3 }); noise(0.12, { freq: 300, q: 2, gain: 0.25, delay: 0.38 }); },
};

/** Повторяющийся звук (сердцебиение, тиканье, дыхание). */
export function loop(name: string, fn: () => void, everyMs: number): void {
  stopLoop(name);
  fn();
  loops[name] = window.setInterval(fn, everyMs);
}
export function stopLoop(name: string): void { if (loops[name]) { clearInterval(loops[name]); delete loops[name]; } }
export function stopAllLoops(): void { for (const k of Object.keys(loops)) stopLoop(k); }

/** Тихий фоновый гул вместо музыки. */
export function startDrone(level = 1): void {
  stopDrone();
  const c = ac();
  const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
  o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 55; o2.frequency.value = 55.6 + level * 0.4;
  f.type = 'lowpass'; f.frequency.value = 180 + level * 40;
  g.gain.value = 0.05;
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(musicBus); o1.start(); o2.start();
  drone = { stop: () => { try { o1.stop(); o2.stop(); } catch { /* */ } } };
}
export function stopDrone(): void { if (drone) { drone.stop(); drone = null; } }

export function unlockAudio(): void { ac(); }
