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
import { MASTER_LIMITER } from './master';
import { ambienceMix } from './mix';
import {
  renderChunked,
  renderStinger,
  renderTheme,
  safeStarts,
  stemChunks,
  type ThemeBuffers,
} from './music';
import { themeStems } from './orchestra';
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
    src.buffer = await renderSound(safeStarts(def.spec));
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
    const buf = await renderSound(safeStarts(def.spec));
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

// ---------------------------------------------------------------------------- master limiter

/** A master limiter to measure: the compressor's settings and the trim in front of it. */
export interface LimiterSetting {
  threshold: number;
  knee: number;
  ratio: number;
  attack: number;
  release: number;
  /** Linear gain on the master bus before the compressor (1: none). */
  trim: number;
}

/**
 * A loud battle beat at fast playback: everything a big chain turn can land in one beat, on the
 * sfx bus, with its delays squeezed (seconds, sound, gain, rate).
 */
export const STACK: readonly (readonly [number, string, number, number])[] = [
  [0, 'bolt.crack', 1, 1],
  [0.01, 'thunder.near', 1, 1],
  [0.02, 'chain.zap', 1, 1],
  [0.04, 'chain.zap', 1, 1.12],
  [0.06, 'chain.zap', 1, 1.26],
  [0.03, 'hit.drowned', 1, 1],
  [0.05, 'hit.drowned', 1, 1.05],
  [0.07, 'death.drowned', 1, 1],
  [0.08, 'house.hit', 1, 1],
  [0.09, 'glass.clink', 1, 1],
  [0.1, 'push.slide', 1, 1],
  [0.11, 'bump.thud', 1, 1],
  [0.12, 'bolt.crack', 1, 1.06],
  [0.13, 'water.splash', 1, 1],
  [0.15, 'attack.claw', 1, 1],
  [0.16, 'attack.claw', 1, 0.94],
  [0.18, 'hit.wright', 1, 1],
  [0.2, 'chain.arc', 1, 1],
];

const RENDER_RATE = 48000;

/** One sound on the sfx bus, at the default volumes. */
async function sfxOn(
  ctx: BaseAudioContext,
  out: AudioNode,
  name: string,
  at: number,
  gain = 1,
  rate = 1,
) {
  const def = BANK[name];
  if (!def) return;
  const src = ctx.createBufferSource();
  src.buffer = await renderSound(safeStarts(def.spec));
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain * busGain(def.bus === 'music' ? 'music' : 'sfx');
  src.connect(g).connect(out);
  src.start(at);
}

/** Copy a rendered mix into a context as a source starting at 0. */
function bufferOn(ctx: BaseAudioContext, out: AudioNode, buf: AudioBuffer) {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(out);
  src.start(0);
}

/** Render `seconds` through a limiter (null: master straight to the output). */
async function throughLimiter(
  seconds: number,
  lim: LimiterSetting | null,
  feed: (ctx: OfflineAudioContext, into: AudioNode) => Promise<void>,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * RENDER_RATE), RENDER_RATE);
  const master = ctx.createGain();
  master.gain.value = lim ? lim.trim : 1;
  if (lim) {
    const c = ctx.createDynamicsCompressor();
    c.threshold.value = lim.threshold;
    c.knee.value = lim.knee;
    c.ratio.value = lim.ratio;
    c.attack.value = lim.attack;
    c.release.value = lim.release;
    master.connect(c).connect(ctx.destination);
  } else master.connect(ctx.destination);
  await feed(ctx, master);
  return ctx.startRendering();
}

export interface LimiterReport {
  /** The loud beat over the act tier of a theme and the rain: sample peak in and out. */
  stackPeakIn: number;
  stackPeakOut: number;
  /** Gain (dB) the limiter puts on the music alone and on the rain alone (loudest 400 ms RMS). */
  musicDb: number;
  ambienceDb: number;
  /** One bolt crack alone: peak in and out. */
  boltPeakIn: number;
  boltPeakOut: number;
}

/**
 * Measure a master limiter on the game's mix: the loud beat (`STACK`) over a theme and the rain,
 * and the music and the rain on their own (the balance should not move).
 */
export async function measureLimiter(
  lim: LimiterSetting,
  theme: ThemeId = 'maelstrom',
): Promise<LimiterReport> {
  const seconds = 4;
  const music = await mixTheme(theme, 0.6, seconds);
  const { ambience } = await mixSfx();
  const stack = async (ctx: OfflineAudioContext, into: AudioNode) => {
    bufferOn(ctx, into, music);
    bufferOn(ctx, into, ambience);
    for (const [at, name, gain, rate] of STACK) await sfxOn(ctx, into, name, 1 + at, gain, rate);
  };
  const bolt = (ctx: OfflineAudioContext, into: AudioNode) => sfxOn(ctx, into, 'bolt.crack', 0.5);
  const only = (buf: AudioBuffer) => async (ctx: OfflineAudioContext, into: AudioNode) =>
    bufferOn(ctx, into, buf);
  const [sIn, sOut, mIn, mOut, aIn, aOut, bIn, bOut] = await Promise.all([
    throughLimiter(seconds, null, stack),
    throughLimiter(seconds, lim, stack),
    throughLimiter(seconds, null, only(music)),
    throughLimiter(seconds, lim, only(music)),
    throughLimiter(seconds, null, only(ambience)),
    throughLimiter(seconds, lim, only(ambience)),
    throughLimiter(2, null, bolt),
    throughLimiter(2, lim, bolt),
  ]);
  const dB = (a: AudioBuffer, b: AudioBuffer) => levelOf(b).db - levelOf(a).db;
  return {
    stackPeakIn: levelOf(sIn).peak,
    stackPeakOut: levelOf(sOut).peak,
    musicDb: dB(mIn, mOut),
    ambienceDb: dB(aIn, aOut),
    boltPeakIn: levelOf(bIn).peak,
    boltPeakOut: levelOf(bOut).peak,
  };
}

// ---------------------------------------------------------------------------------- clicks

/** The hand check's click detector: a one-sample jump over `ratio` x the last 2048 samples' RMS. */
export function sharpJumps(
  buf: AudioBuffer,
  ratio = 6,
  floor = 0.08,
): { at: number; jump: number; rms: number }[] {
  const win = 2048;
  const out: { at: number; jump: number; rms: number }[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    let acc = 0;
    let quiet = 0;
    for (let i = 1; i < d.length; i++) {
      acc += d[i - 1]! * d[i - 1]!;
      if (i > win) acc -= d[i - 1 - win]! * d[i - 1 - win]!;
      if (i < quiet) continue;
      const rms = Math.sqrt(Math.max(0, acc) / Math.min(i, win));
      const jump = Math.abs(d[i]! - d[i - 1]!);
      if (jump > floor && jump > ratio * rms) {
        out.push({ at: i / buf.sampleRate, jump, rms });
        quiet = i + win; // one report per event
      }
    }
  }
  return out;
}

export interface ClickRow {
  sound: string;
  /** |first sample| and the largest |sample| in the last 2 ms (a sound must start and end at 0). */
  start: number;
  end: number;
  /** The detector's hits with the sound alone over the rain bed at the default volumes. */
  jumps: { at: number; jump: number; rms: number }[];
}

/** Every sfx bank sound: does it start and end at silence, and does it trip the click detector. */
export async function scanClicks(names?: readonly string[]): Promise<ClickRow[]> {
  const { ambience } = await mixSfx();
  const rows: ClickRow[] = [];
  for (const sound of names ?? Object.keys(BANK)) {
    const def = BANK[sound];
    if (!def || def.spec.loop) continue;
    const raw = await renderSound(safeStarts(def.spec));
    let start = 0;
    let end = 0;
    const tail = Math.round(0.002 * raw.sampleRate);
    for (let c = 0; c < raw.numberOfChannels; c++) {
      const d = raw.getChannelData(c);
      start = Math.max(start, Math.abs(d[0]!));
      for (let i = Math.max(0, d.length - tail); i < d.length; i++)
        end = Math.max(end, Math.abs(d[i]!));
    }
    const mixed = await throughLimiter(2.5, { ...MASTER_LIMITER }, async (ctx, into) => {
      bufferOn(ctx, into, ambience);
      await sfxOn(ctx, into, sound, 1);
    });
    rows.push({ sound, start, end, jumps: sharpJumps(mixed).filter((j) => j.at >= 0.99) });
  }
  return rows;
}

// ---------------------------------------------------------------------------------- spikes

/**
 * One-sample spikes: a sample standing more than 0.15 off the line through its neighbours, and
 * four times further off than they are from each other. Music never does that (a one-sample
 * spike is a fault, not a note); it is what a source started a hair past a whole sample made.
 */
export function spikesIn(channels: readonly Float32Array[]): number {
  let n = 0;
  for (const d of channels)
    for (let i = 1; i < d.length - 1; i++) {
      const off = Math.abs(d[i]! - (d[i - 1]! + d[i + 1]!) / 2);
      if (off > 0.15 && off > 4 * (Math.abs(d[i - 1]! - d[i + 1]!) + 0.01)) n++;
    }
  return n;
}

const chans = (b: AudioBuffer): Float32Array[] =>
  Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

/** Spikes in every buffer the director plays (stems, melody notes, stingers) and every sfx. */
export async function scanSpikes(
  themes: readonly ThemeId[],
  stingers: readonly StingerName[],
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const id of themes) {
    const bufs = await renderTheme(THEMES[id]);
    for (const s of bufs.stems) out[`${id}/${s.key}`] = spikesIn(chans(s.buffer));
    let notes = 0;
    for (const b of bufs.notes.values()) notes += spikesIn(chans(b));
    out[`${id}/notes`] = notes;
  }
  for (const name of stingers) out[`stinger ${name}`] = spikesIn(chans(await renderStinger(name)));
  for (const [name, def] of Object.entries(BANK))
    out[`sfx ${name}`] = spikesIn(chans(await renderSound(safeStarts(def.spec))));
  return out;
}

export interface ChunkRow {
  stem: string;
  chunks: number;
  /** Largest chunk, in layers. */
  maxLayers: number;
  /** Peak of the whole render and the largest |chunked - whole| sample. */
  peak: number;
  maxDiff: number;
  /** Energy of the difference against the whole render's, dB. */
  diffDb: number;
}

/** The chunked render of each stem against one whole render of it (both with safe starts). */
export async function checkChunks(themes: readonly ThemeId[]): Promise<ChunkRow[]> {
  const rows: ChunkRow[] = [];
  for (const id of themes) {
    for (const s of themeStems(THEMES[id])) {
      const whole = chans(await renderSound(safeStarts(s.spec)));
      const parts = await renderChunked(s.spec);
      const chunks = stemChunks(s.spec);
      let peak = 0;
      let maxDiff = 0;
      let e = 0;
      let ed = 0;
      for (let c = 0; c < whole.length; c++) {
        const a = whole[c]!;
        const b = parts[c]!;
        for (let i = 0; i < a.length; i++) {
          const d = a[i]! - b[i]!;
          peak = Math.max(peak, Math.abs(a[i]!));
          maxDiff = Math.max(maxDiff, Math.abs(d));
          e += a[i]! * a[i]!;
          ed += d * d;
        }
      }
      rows.push({
        stem: `${id}/${s.key}`,
        chunks: chunks.length,
        maxLayers: Math.max(...chunks.map((c) => c.spec.layers.length)),
        peak,
        maxDiff,
        diffDb: 10 * Math.log10(Math.max(1e-30, ed) / Math.max(1e-30, e)),
      });
    }
  }
  return rows;
}

/**
 * The old way, for the record: the longest synchronous task (ms) of rendering a theme's stems
 * whole (`renderSound` on the whole spec builds every node and fills every noise buffer at once).
 */
export async function wholeStemTask(theme: ThemeId): Promise<number> {
  let worst = 0;
  for (const s of themeStems(THEMES[theme])) {
    const t = performance.now();
    const p = renderSound(safeStarts(s.spec));
    worst = Math.max(worst, performance.now() - t);
    await p;
  }
  return worst;
}

/**
 * The same measure for the way the game renders now: the longest synchronous task (ms) of
 * rendering a theme's stems chunk by chunk (`stemChunks`, as `renderChunked` does).
 */
export async function chunkedStemTask(theme: ThemeId): Promise<number> {
  let worst = 0;
  for (const s of themeStems(THEMES[theme])) {
    for (const ch of stemChunks(s.spec)) {
      const t = performance.now();
      const p = renderSound(ch.spec);
      worst = Math.max(worst, performance.now() - t);
      await p;
    }
  }
  return worst;
}
