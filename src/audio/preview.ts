/**
 * Offline measurement of the music against the sfx, for the dev scene and the e2e check.
 * Each theme is mixed in an `OfflineAudioContext` the way the director plays it (the bed, the
 * tier stems at their crossfade gains for a level, melody phrases on the bar) and scaled by
 * the default bus gains; the sfx references (the rain ambience, a bolt, a house hit) are mixed
 * the same way on the sfx bus. The reverb send is left out of both.
 *
 * Loudness is the loudest 400 ms window's RMS (short-term), in dBFS; `peak` is the sample peak.
 */
import { renderSound, volumeToGain } from '@thunderclap-engine/engine/audio';
import { BANK } from './bank';
import { ambienceMix } from './mix';
import { renderStinger, renderTheme, type ThemeBuffers } from './music';
import {
  beatSec,
  patternRand,
  planPhrase,
  type StingerName,
  THEMES,
  type ThemeId,
  type Tier,
  tierGains,
} from './score';

export interface Level {
  /** Loudest 400 ms RMS, linear. */
  rms: number;
  /** Mean RMS over the whole render, linear. */
  mean: number;
  peak: number;
  /** `rms` in dBFS. */
  db: number;
}

/** Default bus volumes (the engine's): master 0.8, music 0.7, sfx 0.9. */
export const DEFAULT_VOLUMES = { master: 0.8, music: 0.7, sfx: 0.9 } as const;
const RATE = 44100;
const WINDOW = 0.4;

const busGain = (bus: 'music' | 'sfx') =>
  volumeToGain(DEFAULT_VOLUMES.master) * volumeToGain(DEFAULT_VOLUMES[bus]);

/** Short-term loudness and peak of a render. */
export function levelOf(buf: AudioBuffer): Level {
  const n = buf.length;
  const ch: Float32Array[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
  let peak = 0;
  let total = 0;
  // A sound shorter than the window is measured over its whole length.
  const win = Math.max(1, Math.min(n, Math.round(WINDOW * buf.sampleRate)));
  let acc = 0;
  let best = 0;
  const sq = (i: number) => {
    let s = 0;
    for (const d of ch) s += d[i]! * d[i]!;
    return s / ch.length;
  };
  for (let i = 0; i < n; i++) {
    for (const d of ch) peak = Math.max(peak, Math.abs(d[i]!));
    const s = sq(i);
    total += s;
    acc += s;
    if (i >= win) acc -= sq(i - win);
    if (i >= win - 1) best = Math.max(best, acc / win);
  }
  const rms = Math.sqrt(best);
  return {
    rms,
    mean: Math.sqrt(total / Math.max(1, n)),
    peak,
    db: 20 * Math.log10(Math.max(1e-9, rms)),
  };
}

const themeCache = new Map<ThemeId, Promise<ThemeBuffers>>();
const themeBuffers = (id: ThemeId) => {
  let p = themeCache.get(id);
  if (!p) {
    p = renderTheme(THEMES[id]);
    themeCache.set(id, p);
  }
  return p;
};

/** Render `seconds` of a theme at a tension level, as the director would play it. */
export async function mixTheme(
  id: ThemeId,
  level: number,
  seconds = 8,
  seed = 1,
): Promise<AudioBuffer> {
  const t = THEMES[id];
  const b = await themeBuffers(id);
  const ctx = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const out = ctx.createGain();
  out.gain.value = busGain('music');
  out.connect(ctx.destination);
  const gains: Record<Tier, number> = { calm: 0, act: 0, dire: 0 };
  tierGains(level, gains);
  if (!t.tiers.act) gains.calm = 1;
  for (const s of b.stems) {
    const g = s.key === 'bed' ? 1 : gains[s.key];
    if (g <= 0) continue;
    const src = ctx.createBufferSource();
    src.buffer = s.buffer;
    src.loop = true;
    const gn = ctx.createGain();
    gn.gain.value = g;
    src.connect(gn).connect(out);
    src.start(0);
  }
  // Melody: phrases on bar lines, from the second bar.
  const rand = patternRand(seed);
  const bps = beatSec(t);
  const bar = t.beatsPerBar * bps;
  let at = bar;
  while (at < seconds) {
    const p = planPhrase(t, rand, level);
    for (const n of p.notes) {
      const time = at + n.beat * bps;
      if (time >= seconds) break;
      const buf = b.notes.get(n.midi * 2 + (n.beats >= 1.5 ? 1 : 0)) ?? b.notes.get(n.midi * 2);
      if (!buf) continue;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gn = ctx.createGain();
      gn.gain.value = n.gain;
      const pan = ctx.createStereoPanner();
      pan.pan.value = n.pan;
      src.connect(gn).connect(pan).connect(out);
      src.start(time);
    }
    at += (p.bars + p.rest) * bar;
  }
  return ctx.startRendering();
}

/** A stinger on the music bus. */
export async function mixStinger(name: StingerName): Promise<AudioBuffer> {
  const buf = await renderStinger(name);
  const ctx = new OfflineAudioContext(2, buf.length * (RATE / buf.sampleRate) + 1, RATE);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = busGain('music');
  src.connect(g).connect(ctx.destination);
  src.start(0);
  return ctx.startRendering();
}

/** The sfx references on the sfx bus: the rain ambience bed, and single big events. */
export async function mixSfx(): Promise<{
  ambience: AudioBuffer;
  events: Record<string, AudioBuffer>;
}> {
  const seconds = 6;
  const mix = ambienceMix('rain');
  const ctx = new OfflineAudioContext(2, seconds * RATE, RATE);
  const out = ctx.createGain();
  out.gain.value = busGain('sfx');
  out.connect(ctx.destination);
  for (const [k, g] of Object.entries(mix.gains)) {
    if (g <= 0) continue;
    const def = BANK[`amb.${k}`];
    if (!def) continue;
    const src = ctx.createBufferSource();
    src.buffer = await renderSound(def.spec);
    src.loop = true;
    const gn = ctx.createGain();
    gn.gain.value = g;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = mix.cutoff;
    src.connect(gn).connect(lp).connect(out);
    src.start(0);
  }
  const ambience = await ctx.startRendering();
  const events: Record<string, AudioBuffer> = {};
  for (const name of ['bolt.crack', 'house.hit', 'attack.claw', 'chain.zap']) {
    const def = BANK[name];
    if (!def) continue;
    const buf = await renderSound(def.spec);
    const c2 = new OfflineAudioContext(2, buf.length + 1, buf.sampleRate);
    const src = c2.createBufferSource();
    src.buffer = buf;
    const g = c2.createGain();
    g.gain.value = busGain(def.bus === 'music' ? 'music' : 'sfx');
    src.connect(g).connect(c2.destination);
    src.start(0);
    events[name] = await c2.startRendering();
  }
  return { ambience, events };
}

export interface MusicReport {
  themes: Record<string, Record<Tier, Level>>;
  stingers: Record<string, Level>;
  sfx: { ambience: Level; events: Record<string, Level> };
}

/** Measure every theme at every tier, every stinger and the sfx references. */
export async function measureAll(
  themes: readonly ThemeId[],
  stingers: readonly StingerName[],
  seconds = 8,
): Promise<MusicReport> {
  const sfx = await mixSfx();
  const report: MusicReport = {
    themes: {},
    stingers: {},
    sfx: { ambience: levelOf(sfx.ambience), events: {} },
  };
  for (const [k, b] of Object.entries(sfx.events)) report.sfx.events[k] = levelOf(b);
  for (const id of themes) {
    const levels = { calm: 0, act: 0.6, dire: 1 } as const;
    const row = {} as Record<Tier, Level>;
    for (const tier of ['calm', 'act', 'dire'] as const)
      row[tier] = levelOf(await mixTheme(id, levels[tier], seconds));
    report.themes[id] = row;
  }
  for (const s of stingers) report.stingers[s] = levelOf(await mixStinger(s));
  return report;
}
