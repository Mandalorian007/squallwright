/**
 * What `pnpm perf` measures, where and how hard. Add a scene here and it joins the matrix.
 *
 * Environment overrides (all optional):
 *   PERF_SCENES=fx-heaviest,units      only these scene ids
 *   PERF_VIEWPORTS=844x390,1280x720    only these viewports (by size)
 *   PERF_THROTTLES=4                   only these CPU throttle rates
 *   PERF_COLD_MS / PERF_WARMUP_MS / PERF_MEASURE_MS   the three windows, ms
 *   PERF_P95_MS=22                     the gate: warm p95 frame time limit, ms (D-025)
 *   PERF_LONG33_SHARE=0.01             the gate: share of warm frames over 33 ms (D-025)
 *   PERF_ALLOC_BUDGET=8192             flag update or render allocating more B/frame, mean (the
 *                                      engine alone: about 2 KB p95 and 2-5 KB mean, title/hud)
 *   PERF_FAIL_ON_ALLOC=1               also fail rows whose update/render allocate over budget
 *   PERF_GPU_EVERY=1                   GPU timing sample every N frames (0: off)
 *   PERF_PROFILE=0                     skip the sampled allocation profile
 *   PERF_PROFILE_CPU=1                 the throttle the profile runs at
 *   PERF_PROFILE_TOP=8                 allocation sites listed per profiled row
 *   PERF_REPEAT=1                      measure each row this many times (noisy rows, repeat runs)
 *   PERF_PROFILE_VIEWPORT=844x390      the viewport the profile runs on
 *   PERF_HEADLESS=1                    run headless (numbers are not comparable to headed)
 */

import type { RowKind } from './report';

/** A scene to measure. `ready` and `drive` run in the page (serialised: no closures). */
export interface PerfScene {
  id: string;
  /** Player rows are gated; bot and dev rows only flag (report.ts `RowKind`). */
  kind: RowKind;
  /** The dev server query, without `?` (empty: the title). */
  query: string;
  /**
   * Run once in the page after `#app[data-ready]`, before `ready` is awaited: reach the scene
   * through the real route (for example, tap New run on the title).
   */
  setup?: () => unknown;
  /**
   * Truthy once the scene can be measured (after `#app[data-ready]` and `setup`). It is polled
   * every animation frame, and the time it first holds (ms since navigation) is the row's first
   * frame time.
   */
  ready?: () => unknown;
  /**
   * This row's warm-up, ms, in place of `PERF_WARMUP_MS`: for scenes V8 needs longer to optimise
   * (the units animators allocate about 7.7 KB per update before that, 1.2 KB after; units3).
   */
  warmupMs?: number;
  /** Report `ready` as the scene's first-frame time (title and battle rows). */
  firstFrame?: boolean;
  /** Called every `driveEveryMs` from the start of the cold window: keep the scene busy. */
  drive?: () => void;
  driveEveryMs?: number;
  /** What the row shows. */
  what: string;
  /** False: listed for later, not run (say why in `what`). */
  enabled?: boolean;
}

export interface PerfViewport {
  id: string;
  width: number;
  height: number;
  dpr: number;
  /** A phone: emulated with touch, and held to the gate. */
  phone: boolean;
}

// biome-ignore lint/suspicious/noExplicitAny: the page's dev globals are untyped here.
type Win = any;

/** The region bosses' maps and the-eye: each gets a bot row and a bot-free (player) row. */
export const BOSS_MAPS = ['mill-dam', 'blowhole', 'still-pool', 'the-eye'] as const;

export const SCENES: PerfScene[] = [
  {
    id: 'fx-heaviest',
    kind: 'dev',
    query: 'scene=fx',
    what: "fx: the staged 'heaviest' moment (squall, boss phase, chains, wide rain), on repeat",
    ready: () => (window as Win).__swFx,
    drive: () => {
      const fx = (window as Win).__swFx;
      if (fx && !fx.busy()) fx.run('heaviest');
    },
    driveEveryMs: 100,
  },
  {
    id: 'fx-s6',
    kind: 'dev',
    query: 'scene=fx',
    what: 'fx: situation 6 best line (move, gust, bolt chain, three deaths) from real rules, on repeat',
    ready: () => (window as Win).__swFx,
    drive: () => {
      const fx = (window as Win).__swFx;
      if (fx && !fx.busy()) fx.run('s6-2');
    },
    driveEveryMs: 100,
  },
  {
    id: 'units',
    kind: 'dev',
    query: 'scene=units',
    what: 'units: every wright and Drowned on a full board, turntable on',
    // Measure from about 10 s after load (2.5 s cold + 7.5 s warm-up), once V8 has optimised.
    warmupMs: 7500,
    ready: () => (window as Win).__swUnits?.ready,
  },
  {
    id: 'hud',
    kind: 'dev',
    query: 'scene=hud',
    what: 'hud: the HUD over the stand-in board, Millrace from real rules, idle',
    ready: () => (window as Win).__swHud,
  },
  {
    id: 'title',
    kind: 'player',
    query: '',
    what: 'title: the title screen over its backdrop (diorama, storm, governed strikes), idle',
    // The backdrop's veil lifts once its first frame is drawn (scenes/title-art/scrim.ts).
    ready: () => document.querySelector('.sw-title-art--up'),
    firstFrame: true,
  },
  {
    id: 'battle',
    kind: 'bot',
    query: 'scene=battle&seed=1&bot=1',
    ready: () => {
      const sw = (window as unknown as { __sw?: { battle?: { state(): unknown } | null } }).__sw;
      return !!sw?.battle?.state();
    },
    firstFrame: true,
    what: 'battle: seed 1, the controller bot plays (intents, chains, the Drowned turn)',
  },
  {
    id: 'battle-idle',
    kind: 'player',
    query: 'scene=battle&seed=1',
    ready: () => {
      const sw = (window as unknown as { __sw?: { battle?: { state(): unknown } | null } }).__sw;
      return !!sw?.battle?.state();
    },
    what: 'battle-idle: seed 1, no bot: the first battle waiting on the player (the per-frame floor)',
  },
  {
    id: 'run',
    kind: 'player',
    query: 'seed=1',
    what: 'run: the real route, title then New run, the region map (choose a region), idle',
    setup: () => (document.querySelector('[data-testid="start"]') as HTMLElement | null)?.click(),
    ready: () =>
      document.querySelector('#app[data-scene="run"]') &&
      document.querySelector('[data-testid="run"]'),
  },
  ...BOSS_MAPS.flatMap((map): PerfScene[] => [
    {
      id: map,
      kind: 'bot',
      query: `scene=maps&map=${map}&seed=1`,
      what: `${map}: the boss map as a real battle (scenes/dev/maps.ts), the controller bot plays`,
      ready: () => document.querySelector('#app[data-scene="dev:maps"]'),
    },
    {
      id: `${map}-idle`,
      kind: 'player',
      query: `scene=maps&map=${map}&seed=1&hand=1`,
      what: `${map}-idle: the boss map as a real battle with no bot, waiting on the player`,
      ready: () =>
        document.querySelector('#app[data-scene="dev:maps"]') &&
        document.querySelector('.sw-battle'),
    },
  ]),
];

export const VIEWPORTS: PerfViewport[] = [
  { id: '844x390', width: 844, height: 390, dpr: 3, phone: true },
  { id: '667x375', width: 667, height: 375, dpr: 3, phone: true },
  { id: '390x844', width: 390, height: 844, dpr: 3, phone: true },
  { id: '1280x720', width: 1280, height: 720, dpr: 1, phone: false },
];

export const THROTTLES = [1, 4];

const num = (name: string, fallback: number): number => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};
const list = (name: string): string[] | null => {
  const v = process.env[name];
  return v ? v.split(',').map((s) => s.trim()) : null;
};

export interface PerfConfig {
  scenes: PerfScene[];
  viewports: PerfViewport[];
  throttles: number[];
  /** Each (scene, viewport, throttle) is measured this many times in a row. */
  repeat: number;
  /** First-use window right after load, driver on: cold hitches are reported apart. */
  coldMs: number;
  /** Driven, between cold and warm: GPU time is read here (its readbacks allocate). */
  warmupMs: number;
  /** The warm window the gate reads. */
  measureMs: number;
  gate: {
    /** Warm p95 frame time limit, ms, on phone viewports at the throttles below. */
    p95Ms: number;
    /** Largest share of warm frames over 33 ms, on the same rows (D-025: 1%). */
    long33Share: number;
    throttles: number[];
    phoneOnly: boolean;
    /** Fail (not only flag) a row whose update or render allocates over budget. */
    failOnAlloc: boolean;
  };
  flags: {
    /** Mean bytes per frame, update or render, above which a row is flagged. */
    allocBytesPerFrame: number;
    /** Heap retained after a forced GC across the warm window, KB, above which a row is flagged. */
    heapGrowthKB: number;
    /** A cold-window frame over this many ms is a first-use hitch. */
    hitchMs: number;
  };
  /** GPU timing sample every N frames (`renderer.timingEvery`); 0 leaves it off. */
  gpuEvery: number;
  /**
   * After the warm window, a sampled allocation profile (CDP HeapProfiler, GC'd objects
   * included) names the functions that allocate: at this throttle, on this viewport only.
   */
  profile: { viewport: string; throttle: number; ms: number; top: number } | null;
  headless: boolean;
  outDir: string;
}

export function perfConfig(): PerfConfig {
  const scenes = list('PERF_SCENES');
  const vps = list('PERF_VIEWPORTS');
  const thr = list('PERF_THROTTLES');
  return {
    scenes: SCENES.filter((s) => (scenes ? scenes.includes(s.id) : s.enabled !== false)),
    viewports: VIEWPORTS.filter((v) => !vps || vps.includes(v.id)),
    throttles: thr ? thr.map(Number) : THROTTLES,
    repeat: Math.floor(num('PERF_REPEAT', 1)),
    coldMs: num('PERF_COLD_MS', 2500),
    warmupMs: num('PERF_WARMUP_MS', 2000),
    measureMs: num('PERF_MEASURE_MS', 5000),
    gate: {
      p95Ms: num('PERF_P95_MS', 22),
      long33Share: num('PERF_LONG33_SHARE', 0.01),
      throttles: [4],
      phoneOnly: true,
      failOnAlloc: process.env.PERF_FAIL_ON_ALLOC === '1',
    },
    flags: { allocBytesPerFrame: num('PERF_ALLOC_BUDGET', 8192), heapGrowthKB: 256, hitchMs: 33.4 },
    gpuEvery: process.env.PERF_GPU_EVERY !== undefined ? Number(process.env.PERF_GPU_EVERY) : 1,
    profile:
      process.env.PERF_PROFILE === '0'
        ? null
        : {
            viewport: process.env.PERF_PROFILE_VIEWPORT || '844x390',
            throttle: num('PERF_PROFILE_CPU', 1),
            ms: 2000,
            top: num('PERF_PROFILE_TOP', 8),
          },
    headless: process.env.PERF_HEADLESS === '1',
    outDir: 'docs/design/screens/local/perf',
  };
}
