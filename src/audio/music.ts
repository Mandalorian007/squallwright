/**
 * The music director: plays the score's themes on the engine's beat grid (`createMusic`).
 *
 * A theme is a bed stem (always on) plus up to three tier stems in one intensity layer, so a
 * tension change is the engine's crossfade between tiers, started on the next beat. A melody
 * of seeded phrases rides on top: phrases start on bar lines and each note is handed to the
 * engine a quarter second ahead. A theme change waits for the next beat (the next bar when the
 * two themes share a grid, as the Maelstrom and the Engine do) and crossfades over two beats.
 *
 * Buffers: each theme is rendered once from its specs (`orchestra.ts`), when first asked for,
 * and kept while it is one of the last two themes used. Without an `OfflineAudioContext`
 * (Node, a very old browser) nothing renders and the director stays silent.
 *
 * Voices, at most: 4 stems per theme (8 during a crossfade), 4 melody notes, 2 stingers and
 * the bank's 2 fen sounds: 16. Typically 4 to 6.
 */
import {
  type AudioEngine,
  createMusic,
  type Music,
  renderSound,
  rng,
  type SoundSpec,
  type Voice,
} from '@thunderclap-engine/engine/audio';
import {
  HELD_VOICES,
  LEVELS,
  LONG_NOTE_BEATS,
  levelTo,
  noteSpec,
  type StemKey,
  stingerSpec,
  themeStems,
  wrapTail,
} from './orchestra';
import {
  beatSec,
  melodyNotes,
  planPhrase,
  STINGERS,
  type StingerName,
  THEMES,
  type Theme,
  type ThemeId,
  TIER_RANGES,
  type Tier,
  tierOf,
} from './score';

/** Beats a theme change crossfades over. */
export const SWITCH_BEATS = 2;
/** Beats a tension change crossfades over. */
export const INTENSITY_BEATS = 2;
/** Seconds ahead a melody note is handed to the engine. */
const LOOKAHEAD = 0.25;
/** Melody voices at once; the oldest is cut short past this. */
export const MELODY_VOICES = 4;
/** Seconds of a stinger's tail a theme may come in under. */
const STINGER_TAIL = 1.2;
/** Stingers at once. */
export const STINGER_VOICES = 2;
/** Themes kept rendered. */
const CACHE_THEMES = 2;

export interface ThemeBuffers {
  stems: { key: StemKey; buffer: AudioBuffer }[];
  /** Melody notes by `midi * 2 + (long ? 1 : 0)`. */
  notes: Map<number, AudioBuffer>;
}

/** Whether this runtime can render music at all. */
export const canRender = (): boolean =>
  typeof OfflineAudioContext !== 'undefined' && typeof AudioBuffer !== 'undefined';

const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Render a spec, fold its overhang onto a `loop`-second head (if given) and set its peak to
 * `level` (null: leave it for the caller).
 */
async function renderTo(
  spec: SoundSpec,
  level: number | null,
  loop?: number,
): Promise<AudioBuffer> {
  const raw = await renderSound(spec);
  const rate = raw.sampleRate;
  const channels: Float32Array[] = [];
  for (let c = 0; c < raw.numberOfChannels; c++) {
    const data = raw.getChannelData(c);
    channels.push(loop === undefined ? data : wrapTail(data, Math.round(loop * rate)));
  }
  if (level !== null) levelTo(channels, level);
  if (loop === undefined) return raw;
  const out = new AudioBuffer({
    length: channels[0]!.length,
    numberOfChannels: channels.length,
    sampleRate: rate,
  });
  for (let c = 0; c < channels.length; c++)
    out.copyToChannel(channels[c] as Float32Array<ArrayBuffer>, c);
  return out;
}

const channelsOf = (b: AudioBuffer): Float32Array[] => {
  const out: Float32Array[] = [];
  for (let c = 0; c < b.numberOfChannels; c++) out.push(b.getChannelData(c));
  return out;
};

/**
 * Render every stem and melody note of a theme, yielding between buffers. The tier stems are
 * levelled together (one gain for all three), so the score's own balance holds: a dire tier
 * written louder than the calm one plays louder.
 */
export async function renderTheme(t: Theme): Promise<ThemeBuffers> {
  const stems: ThemeBuffers['stems'] = [];
  const tiers: Float32Array[] = [];
  for (const s of themeStems(t)) {
    const bed = s.key === 'bed';
    const buffer = await renderTo(s.spec, bed ? LEVELS.bed : null, s.loop);
    if (!bed) tiers.push(...channelsOf(buffer));
    stems.push({ key: s.key, buffer });
    await yieldFrame();
  }
  levelTo(tiers, LEVELS.tier);
  const notes = new Map<number, AudioBuffer>();
  const held = HELD_VOICES.has(t.melodyVoice);
  for (const midi of melodyNotes(t)) {
    notes.set(midi * 2, await renderTo(noteSpec(t, midi, 'short'), LEVELS.note));
    if (held) notes.set(midi * 2 + 1, await renderTo(noteSpec(t, midi, 'long'), LEVELS.note));
  }
  await yieldFrame();
  return { stems, notes };
}

/** Render one stinger. */
export function renderStinger(name: StingerName): Promise<AudioBuffer> {
  return renderTo(stingerSpec(name), LEVELS.stinger);
}

/** Rendered buffers, per engine (a new director on the same engine reuses them). */
interface Cache {
  themes: Map<ThemeId, Promise<ThemeBuffers | null>>;
  ready: Map<ThemeId, ThemeBuffers>;
  /** Most recent last. */
  order: ThemeId[];
  stingers: Map<StingerName, Promise<AudioBuffer | null>>;
  stingerReady: Map<StingerName, AudioBuffer>;
}
const caches = new WeakMap<AudioEngine, Cache>();
function cacheOf(engine: AudioEngine): Cache {
  let c = caches.get(engine);
  if (!c) {
    c = {
      themes: new Map(),
      ready: new Map(),
      order: [],
      stingers: new Map(),
      stingerReady: new Map(),
    };
    caches.set(engine, c);
  }
  return c;
}

/** A melody note waiting to be handed to the engine. */
interface Pending {
  time: number;
  buffer: AudioBuffer | null;
  gain: number;
  pan: number;
}

/** The theme on the grid now. */
interface Live {
  id: ThemeId;
  theme: Theme;
  music: Music;
  /** Context time the next phrase starts (on a bar). */
  phraseAt: number;
  /** Grid beat count when the level was last checked. */
  beat: number;
  applied: number;
}

export interface DirectorStats {
  /** The theme playing (null: silence). */
  theme: ThemeId | null;
  /** The theme asked for (it may still be rendering, or waiting for the beat). */
  wanted: ThemeId | null;
  level: number;
  tier: Tier;
  /** Stems playing in the current theme. */
  stems: number;
  /** Themes fading out. */
  fading: number;
  melodyVoices: number;
  stingerVoices: number;
  cachedThemes: ThemeId[];
}

export class MusicDirector {
  private readonly cache: Cache;
  private readonly rand: () => number;
  private live: Live | null = null;
  private wantedId: ThemeId | null = null;
  private fadeBeats = SWITCH_BEATS;
  /** Context time the pending theme change happens (-1: not yet planned). */
  private switchAt = -1;
  private readonly retiring: { music: Music; at: number }[] = [];
  private lvl = 0;
  private enabled = true;
  private readonly pending: Pending[] = [];
  private pendingCount = 0;
  private readonly melody: (Voice | null)[] = new Array(MELODY_VOICES).fill(null);
  private melodyNext = 0;
  private readonly stingerVoices: (Voice | null)[] = new Array(STINGER_VOICES).fill(null);
  private stingerNext = 0;
  /** When each stinger last started (audio seconds): one stinger never stacks on itself. */
  private readonly stingerAt = new Map<StingerName, number>();
  /** When the last stinger ends (audio seconds): a theme starting from silence waits for it. */
  private stingerUntil = 0;
  private fenAt = 0;
  private disposed = false;

  constructor(
    private readonly engine: AudioEngine,
    seed = 7,
  ) {
    this.cache = cacheOf(engine);
    this.rand = rng(seed);
    for (let i = 0; i < 24; i++) this.pending.push({ time: 0, buffer: null, gain: 0, pan: 0 });
  }

  /** The theme playing now (null while silent or still rendering). */
  get theme(): ThemeId | null {
    return this.live?.id ?? null;
  }

  get wanted(): ThemeId | null {
    return this.wantedId;
  }

  get level(): number {
    return this.lvl;
  }

  get on(): boolean {
    return this.enabled;
  }

  /**
   * Ask for a theme (null: let the music end). The change waits for the theme's buffers and
   * then for the beat, and crossfades over `fadeBeats`.
   */
  setTheme(id: ThemeId | null, fadeBeats = SWITCH_BEATS): void {
    if (id === this.wantedId) return;
    this.wantedId = id;
    this.fadeBeats = fadeBeats;
    this.switchAt = -1;
    if (id) void this.prepare(id);
  }

  /** Tension, 0..1. Applied on the next beat. */
  setLevel(level: number): void {
    this.lvl = Math.min(1, Math.max(0, Number.isFinite(level) ? level : 0));
  }

  /** Music on or off (the wanted theme is kept, so turning it on resumes it). */
  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this.endLive(this.now(), 1);
    this.switchAt = -1;
  }

  /** Render a theme now (resolves true once it can play). */
  prepare(id: ThemeId): Promise<boolean> {
    const c = this.cache;
    this.touch(id);
    let p = c.themes.get(id);
    if (!p) {
      p =
        canRender() && this.engine.state !== 'unavailable'
          ? renderTheme(THEMES[id]).then(
              (b) => {
                c.ready.set(id, b);
                this.evict();
                return b;
              },
              (err: unknown) => {
                console.warn(`[audio] theme ${id} failed to render`, err);
                return null;
              },
            )
          : Promise.resolve(null);
      c.themes.set(id, p);
    }
    return p.then((b) => b !== null);
  }

  /** Render every stinger in the background. */
  async prepareStingers(): Promise<void> {
    for (const s of STINGERS) {
      await this.stingerBuffer(s);
      await yieldFrame();
    }
  }

  /** Play a stinger on the music bus, `delay` seconds from now. */
  stinger(name: StingerName, delay = 0): void {
    const ready = this.cache.stingerReady.get(name);
    if (ready) {
      this.fireStinger(name, ready, delay);
      return;
    }
    // Not rendered yet: render it and play it if it is still nearly on time.
    const asked = performance.now();
    void this.stingerBuffer(name).then((b) => {
      const late = (performance.now() - asked) / 1000 - delay;
      if (b && !this.disposed && late < 0.6) this.fireStinger(name, b, Math.max(0, -late));
    });
  }

  stats(): DirectorStats {
    const stems = this.live ? this.live.music.playing.length : 0;
    let mv = 0;
    for (const v of this.melody) if (v?.playing) mv++;
    let sv = 0;
    for (const v of this.stingerVoices) if (v?.playing) sv++;
    return {
      theme: this.theme,
      wanted: this.wantedId,
      level: this.lvl,
      tier: tierOf(this.lvl),
      stems,
      fading: this.retiring.length,
      melodyVoices: mv,
      stingerVoices: sv,
      cachedThemes: [...this.cache.ready.keys()],
    };
  }

  /** Once per frame. Times come from the audio clock, so calling it twice is harmless. */
  update(dt: number): void {
    if (this.disposed) return;
    const now = this.now();
    for (let i = this.retiring.length - 1; i >= 0; i--) {
      const r = this.retiring[i]!;
      r.music.update(dt);
      if (now >= r.at) {
        r.music.dispose();
        this.retiring.splice(i, 1);
      }
    }
    if (this.engine.state !== 'running') return;
    this.steer(now);
    const live = this.live;
    if (!live) return;
    live.music.update(dt);
    // Tension changes start on the beat.
    const beat = live.music.totalBeats;
    if (beat !== live.beat) {
      live.beat = beat;
      if (live.applied !== this.lvl) {
        live.applied = this.lvl;
        live.music.setIntensity(this.lvl);
      }
    }
    if (this.engine.paused) return;
    this.melodyTick(live, now);
    if (live.theme.fen && now >= this.fenAt) this.fen(now);
  }

  /** Let the music end and drop the grid. */
  dispose(): void {
    if (this.disposed) return;
    this.endLive(this.now(), 1);
    this.disposed = true;
    const fading = this.retiring.splice(0);
    setTimeout(() => {
      for (const r of fading) r.music.dispose();
    }, 1500);
  }

  // -------------------------------------------------------------------------------- internals

  private now(): number {
    return this.engine.context?.currentTime ?? 0;
  }

  /** Start, change or end the theme as the wanted one asks. */
  private steer(now: number): void {
    const want = this.enabled ? this.wantedId : null;
    const live = this.live;
    if (want === (live?.id ?? null)) return;
    if (!want) {
      this.endLive(now, this.fadeBeats);
      return;
    }
    const bufs = this.cache.ready.get(want);
    if (!bufs) return;
    if (!live) {
      // From silence. A stinger still ringing has the floor: the theme waits for its tail and
      // then comes in gently under it, rather than cutting across its last chord.
      if (now < this.stingerUntil - STINGER_TAIL) return;
      this.start(want, bufs, now, now < this.stingerUntil + 1 ? SWITCH_BEATS : 0.5);
      return;
    }
    if (this.switchAt < 0) {
      const next = THEMES[want];
      const sameGrid = next.bpm === live.theme.bpm && next.beatsPerBar === live.theme.beatsPerBar;
      this.switchAt = sameGrid ? live.music.nextBarTime() : live.music.nextBeatTime();
    }
    // A frame early rather than late: the beat is then at most a frame into the fade.
    if (now + 0.02 < this.switchAt) return;
    this.switchAt = -1;
    this.endLive(now, this.fadeBeats);
    this.start(want, bufs, now, this.fadeBeats);
  }

  private start(id: ThemeId, bufs: ThemeBuffers, now: number, fadeBeats: number): void {
    const theme = THEMES[id];
    const music = createMusic(this.engine, {
      bpm: theme.bpm,
      beatsPerBar: theme.beatsPerBar,
      intensityFadeBeats: INTENSITY_BEATS,
    });
    music.setIntensity(this.lvl);
    for (const s of bufs.stems) {
      const tier = s.key === 'bed' ? null : s.key;
      music.play(
        {
          name: s.key,
          buffer: s.buffer,
          layer: tier ? 'tier' : 'bed',
          ...(tier ? { intensity: TIER_RANGES[tier] } : {}),
        },
        { at: 'now', fadeBeats },
      );
    }
    const bar = theme.beatsPerBar * beatSec(theme);
    this.live = {
      id,
      theme,
      music,
      // The melody waits a bar or two for the bed to settle.
      phraseAt: now + bar * (1 + Math.floor(this.rand() * 2)),
      beat: music.totalBeats,
      applied: this.lvl,
    };
    this.pendingCount = 0;
    this.fenAt = now + 4 + this.rand() * 6;
    this.touch(id);
  }

  private endLive(now: number, fadeBeats: number): void {
    const live = this.live;
    if (!live) return;
    this.live = null;
    this.pendingCount = 0;
    live.music.stop(undefined, fadeBeats);
    this.retiring.push({ music: live.music, at: now + fadeBeats * beatSec(live.theme) + 0.3 });
  }

  private melodyTick(live: Live, now: number): void {
    const t = live.theme;
    const bufs = this.cache.ready.get(live.id);
    if (!bufs) return;
    // Plan the next phrase as it comes due.
    if (this.pendingCount === 0 && now + LOOKAHEAD >= live.phraseAt) {
      const bps = beatSec(t);
      const start = Math.max(live.phraseAt, now);
      const phrase = planPhrase(t, this.rand, this.lvl);
      for (const n of phrase.notes) {
        if (this.pendingCount >= this.pending.length) break;
        const long = n.beats >= LONG_NOTE_BEATS ? 1 : 0;
        const p = this.pending[this.pendingCount++]!;
        p.time = start + n.beat * bps;
        p.buffer = bufs.notes.get(n.midi * 2 + long) ?? bufs.notes.get(n.midi * 2) ?? null;
        p.gain = n.gain;
        p.pan = n.pan;
      }
      live.phraseAt = start + (phrase.bars + phrase.rest) * t.beatsPerBar * bps;
    }
    // Hand due notes to the engine; they are in time order.
    let done = 0;
    while (done < this.pendingCount && this.pending[done]!.time <= now + LOOKAHEAD) {
      const p = this.pending[done++]!;
      if (p.buffer) this.playNote(p, now);
    }
    if (done > 0) {
      for (let i = done; i < this.pendingCount; i++) {
        const a = this.pending[i - done]!;
        const b = this.pending[i]!;
        a.time = b.time;
        a.buffer = b.buffer;
        a.gain = b.gain;
        a.pan = b.pan;
      }
      this.pendingCount -= done;
    }
  }

  private playNote(p: Pending, now: number): void {
    const slot = this.melodyNext;
    this.melodyNext = (slot + 1) % MELODY_VOICES;
    const old = this.melody[slot];
    if (old?.playing) old.stop(0.12);
    this.melody[slot] = this.engine.play(p.buffer!, {
      bus: 'music',
      gain: p.gain,
      pan: p.pan,
      delay: Math.max(0, p.time - now),
    });
  }

  private fen(now: number): void {
    const curlew = this.rand() < 0.3;
    const name = curlew ? 'music.curlew' : 'music.frog';
    if (this.engine.has(name))
      this.engine.play(name, {
        bus: 'music',
        gain: curlew ? 0.25 : 0.35 + this.rand() * 0.2,
        rate: 0.9 + this.rand() * 0.2,
        pan: (this.rand() * 2 - 1) * 0.8,
      });
    this.fenAt = now + 7 + this.rand() * 14;
  }

  private fireStinger(name: StingerName, buffer: AudioBuffer, delay: number): void {
    if (this.engine.state !== 'running') return;
    // The same stinger asked twice while it still rings (two callers telling of one moment, or
    // an end replayed after a skip) plays once.
    const at = this.now() + delay;
    const last = this.stingerAt.get(name);
    if (last !== undefined && Math.abs(at - last) < buffer.duration - STINGER_TAIL) return;
    this.stingerAt.set(name, at);
    this.stingerUntil = Math.max(this.stingerUntil, at + buffer.duration);
    const slot = this.stingerNext;
    this.stingerNext = (slot + 1) % STINGER_VOICES;
    const old = this.stingerVoices[slot];
    if (old?.playing) old.stop(0.3);
    this.stingerVoices[slot] = this.engine.play(buffer, {
      bus: 'music',
      ...(delay > 0 ? { delay } : {}),
    });
  }

  private stingerBuffer(name: StingerName): Promise<AudioBuffer | null> {
    const c = this.cache;
    let p = c.stingers.get(name);
    if (!p) {
      p = canRender()
        ? renderStinger(name).then(
            (b) => {
              c.stingerReady.set(name, b);
              return b;
            },
            (err: unknown) => {
              console.warn(`[audio] stinger ${name} failed to render`, err);
              return null;
            },
          )
        : Promise.resolve(null);
      c.stingers.set(name, p);
    }
    return p;
  }

  /** Mark a theme as just used. */
  private touch(id: ThemeId): void {
    const o = this.cache.order;
    const i = o.indexOf(id);
    if (i >= 0) o.splice(i, 1);
    o.push(id);
  }

  /** Keep the last `CACHE_THEMES` themes (never the playing or the wanted one). */
  private evict(): void {
    const c = this.cache;
    for (let i = 0; i < c.order.length && c.ready.size > CACHE_THEMES; ) {
      const id = c.order[i]!;
      if (id === this.live?.id || id === this.wantedId || !c.ready.has(id)) {
        i++;
        continue;
      }
      c.order.splice(i, 1);
      c.ready.delete(id);
      c.themes.delete(id);
    }
  }
}

/**
 * Hand a theme's buffers to an engine's cache without rendering (tests, where Node has no
 * `OfflineAudioContext`).
 */
export function primeTheme(engine: AudioEngine, id: ThemeId, buffers: ThemeBuffers): void {
  const c = cacheOf(engine);
  c.ready.set(id, buffers);
  c.themes.set(id, Promise.resolve(buffers));
}

/** Hand a stinger's buffer to an engine's cache without rendering (tests). */
export function primeStinger(engine: AudioEngine, name: StingerName, buffer: AudioBuffer): void {
  const c = cacheOf(engine);
  c.stingerReady.set(name, buffer);
  c.stingers.set(name, Promise.resolve(buffer));
}

const shared = new WeakMap<AudioEngine, { director: MusicDirector; refs: number; timer: number }>();
/** Seconds a released director keeps playing, in case the next scene wants the same theme. */
const RELEASE_GRACE = 1.2;

/**
 * The engine's one director. Layers acquire it and release it when disposed; a director left
 * with no holders ends its theme after a short grace (a new battle in the same region keeps
 * the music going without a seam).
 */
export function acquireDirector(engine: AudioEngine, seed = 7): MusicDirector {
  let s = shared.get(engine);
  if (!s) {
    s = { director: new MusicDirector(engine, seed), refs: 0, timer: 0 };
    shared.set(engine, s);
  }
  s.refs++;
  if (s.timer) {
    clearTimeout(s.timer);
    s.timer = 0;
  }
  return s.director;
}

export function releaseDirector(engine: AudioEngine): void {
  const s = shared.get(engine);
  if (!s || s.refs <= 0) return;
  s.refs--;
  if (s.refs > 0 || s.timer) return;
  s.timer = setTimeout(() => {
    s.timer = 0;
    if (s.refs > 0) return;
    s.director.setTheme(null);
    // Nobody drives update any more: end the theme here, and drop its grid after the fade.
    s.director.update(0);
    setTimeout(() => s.director.update(0), 4000);
  }, RELEASE_GRACE * 1000) as unknown as number;
}
