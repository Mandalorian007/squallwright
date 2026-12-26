/**
 * The audio critic pass (audiopass), offline and in the browser: every bank sound rendered and
 * measured (level, peak, attack, how much of it sits in the harsh top band), and a busy enemy
 * turn rendered through the master limiter over the music and the rain, the way the layer would
 * play it. Dev only: `?scene=audio` exposes it as `window.__swCritic`, and docs/audio.md keeps the
 * numbers. Not an ear test, but it finds the sounds an ear would flinch at.
 */
import { renderSound, volumeToGain } from '@thunderclap-engine/engine/audio';
import type { GameEvent, GameState } from '../rules/types';
import { BANK } from './bank';
import { planCues, spreadLoud } from './cues';
import { MASTER_LIMITER, UI_OF_SFX } from './master';
import { safeStarts } from './music';
import { DEFAULT_VOLUMES, levelOf, mixSfx, mixTheme } from './preview';

const RATE = 48000;
const dB = (x: number) => 20 * Math.log10(Math.max(1e-9, x));
const busGain = (bus: string) =>
  volumeToGain(DEFAULT_VOLUMES.master) *
  volumeToGain(
    bus === 'music' ? DEFAULT_VOLUMES.music : DEFAULT_VOLUMES.sfx * (bus === 'ui' ? UI_OF_SFX : 1),
  );

export interface SoundRow {
  name: string;
  bus: string;
  seconds: number;
  /** Sample peak at the default bus gain, dBFS. */
  peakDb: number;
  /** Loudest 400 ms RMS at the default bus gain, dBFS. */
  db: number;
  /** Share of the energy above 5 kHz, 0..1 (harshness on a phone speaker). */
  top: number;
  /** Milliseconds from the start to 90 % of the peak. */
  attackMs: number;
}

async function topShare(buf: AudioBuffer): Promise<number> {
  const ctx = new OfflineAudioContext(1, buf.length, buf.sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 5000;
  hp.Q.value = 0.7;
  src.connect(hp).connect(ctx.destination);
  src.start(0);
  const out = await ctx.startRendering();
  const e = (b: AudioBuffer) => {
    let s = 0;
    for (let c = 0; c < b.numberOfChannels; c++) for (const x of b.getChannelData(c)) s += x * x;
    return s / b.numberOfChannels;
  };
  return e(out) / Math.max(1e-12, e(buf));
}

/** Every one-shot in the bank (no ambience loops, no music phrases), measured. */
export async function measureBank(filter = (n: string) => !/^(amb|music)\./.test(n)) {
  const rows: SoundRow[] = [];
  for (const [name, d] of Object.entries(BANK)) {
    if (!filter(name)) continue;
    const buf = await renderSound(safeStarts(d.spec));
    const g = busGain(d.bus);
    const lv = levelOf(buf);
    let peak = 0;
    let at = 0;
    const ch = buf.getChannelData(0);
    for (const x of ch) peak = Math.max(peak, Math.abs(x));
    for (let i = 0; i < ch.length; i++)
      if (Math.abs(ch[i]!) >= 0.9 * peak) {
        at = i;
        break;
      }
    rows.push({
      name,
      bus: d.bus,
      seconds: +buf.duration.toFixed(2),
      peakDb: +dB(lv.peak * g).toFixed(1),
      db: +dB(lv.rms * g).toFixed(1),
      top: +(await topShare(buf)).toFixed(3),
      attackMs: Math.round((at / buf.sampleRate) * 1000),
    });
  }
  return rows;
}

export interface TurnReport {
  /** Sample peak before and after the limiter. */
  peakIn: number;
  peakOut: number;
  /** Loudest 400 ms RMS of the mix after the limiter, dBFS. */
  db: number;
  /** Most loud-sound onsets (kill, damage, house) inside any 120 ms. */
  pileUp: number;
  plays: number;
}

/**
 * A turn as groups of events, `gap` seconds apart (fast playback ≈ 0.3, normal ≈ 0.7), planned
 * by `planCues` and mixed through the master limiter over the act tier and the rain.
 */
export async function renderTurn(
  groups: readonly (readonly GameEvent[])[],
  state: GameState,
  gap: number,
  /** Apply the layer's cross-group loud spread (index.ts), as the game does. */
  spread = true,
): Promise<TurnReport> {
  const seconds = Math.max(3, groups.length * gap + 2.5);
  const music = await mixTheme('drowned-bay', 0.6, seconds);
  const { ambience } = await mixSfx();
  const ctx = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const master = ctx.createGain();
  master.gain.value = MASTER_LIMITER.trim;
  const c = ctx.createDynamicsCompressor();
  c.threshold.value = MASTER_LIMITER.threshold;
  c.knee.value = MASTER_LIMITER.knee;
  c.ratio.value = MASTER_LIMITER.ratio;
  c.attack.value = MASTER_LIMITER.attack;
  c.release.value = MASTER_LIMITER.release;
  master.connect(c).connect(ctx.destination);
  const dry = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  for (const [cx, into] of [
    [ctx, master],
    [dry, dry.destination],
  ] as const) {
    for (const b of [music, ambience]) {
      const s = cx.createBufferSource();
      s.buffer = b;
      s.connect(into);
      s.start(0);
    }
  }
  const loud: number[] = [];
  const recent: number[] = [];
  let n = 0;
  const cache = new Map<string, AudioBuffer>();
  for (let gi = 0; gi < groups.length; gi++) {
    const plan = planCues(groups[gi]!, state, () => 0.5);
    const start = 0.5 + gi * gap;
    const plays = spread ? spreadLoud(plan.plays, recent, start) : plan.plays;
    for (const p of plays) {
      const d = BANK[p.sound];
      if (!d) continue;
      let buf = cache.get(p.sound);
      if (!buf) {
        buf = await renderSound(safeStarts(d.spec));
        cache.set(p.sound, buf);
      }
      const t = start + p.delay;
      if (/^(death\.|hit\.|house\.|sting\.kill|ice\.shatter|glass\.)/.test(p.sound)) loud.push(t);
      n++;
      for (const [cx, into] of [
        [ctx, master],
        [dry, dry.destination],
      ] as const) {
        const s = cx.createBufferSource();
        s.buffer = buf;
        s.playbackRate.value = p.rate;
        const g = cx.createGain();
        g.gain.value = p.gain * busGain(d.bus);
        const pan = cx.createStereoPanner();
        pan.pan.value = p.pan;
        s.connect(g).connect(pan).connect(into);
        s.start(t);
      }
    }
  }
  const [out, inn] = await Promise.all([ctx.startRendering(), dry.startRendering()]);
  loud.sort((a, b) => a - b);
  let pileUp = 0;
  for (let i = 0; i < loud.length; i++) {
    let j = i;
    while (j < loud.length && loud[j]! - loud[i]! < 0.12) j++;
    pileUp = Math.max(pileUp, j - i);
  }
  return {
    peakIn: +levelOf(inn).peak.toFixed(3),
    peakOut: +levelOf(out).peak.toFixed(3),
    db: +levelOf(out).db.toFixed(1),
    pileUp,
    plays: n,
  };
}
