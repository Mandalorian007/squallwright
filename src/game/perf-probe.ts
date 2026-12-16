/**
 * The perf probe (dev only): frame times, update and render CPU time, GPU time, and the bytes
 * the update and the render allocate each frame, read from the engine's own frame hooks.
 *
 *   const probe = installPerfProbe(ctx);   // null in a production build
 *   probe.start();  …N frames…  probe.stop()   // → PerfSample
 *   await probe.sample(120)                // the same, over the next 120 frames
 *
 * Installed, it is also `window.__swPerf`. `pnpm perf` installs it from the page
 * (`import('/src/game/perf-probe.ts')`), so no game file has to import it.
 *
 * How the allocations are counted: `performance.memory.usedJSHeapSize` is read where each phase
 * starts and ends (update: the first `hooks.update` of a frame to `hooks.beforeRender`; render:
 * `beforeRender` to `afterRender`). The growth is what that phase allocated, less the probe's
 * own read (calibrated on `start`). A phase in which a GC ran shrinks the heap: it is skipped
 * and counted in `gcSkipped`. Chromium reports exact sizes only with
 * `--enable-precise-memory-info` (the perf run passes it); without it the values are cached and
 * rounded, every delta reads 0, and `precise` is false.
 *
 * The hooks allocate nothing of their own: the rings are typed arrays made at install, and a
 * hook that is not recording returns at once. Inert in production: `installPerfProbe` returns
 * null unless `import.meta.env.DEV`.
 */
import type { SwCtx } from './engine';

/** Count, mean, median, 95th percentile and max of a set of samples. */
export interface Stats {
  n: number;
  mean: number;
  p50: number;
  p95: number;
  max: number;
}

export interface AllocStats extends Stats {
  /** Frames in which the phase allocated anything (more than the noise floor). */
  framesAllocating: number;
}

export interface PerfSample {
  /** Frames recorded (rendered frames). */
  frames: number;
  /** Wall time recorded, ms. */
  ms: number;
  /** Time between rendered frames, ms. */
  frame: Stats;
  /** Frames longer than 33.4 ms (a missed 30 fps frame) and 50 ms. */
  long33: number;
  long50: number;
  /** CPU time in the update phase (input to scenes) and the render phase, ms per frame. */
  updateMs: Stats;
  renderMs: Stats;
  /** The engine's GPU time per sample (`renderer.timing`), or null when it has none. */
  gpuMs: Stats | null;
  gpuSource: 'timestamp' | 'queue' | null;
  /** Bytes allocated per frame in each phase (GC-free frames only). */
  allocUpdate: AllocStats;
  allocRender: AllocStats;
  /** Phases skipped because a GC ran inside them. */
  gcSkipped: number;
  /** True when the heap sizes are exact (`--enable-precise-memory-info`). */
  precise: boolean;
  /** The probe's own cost per heap read, bytes (already subtracted). */
  readCost: number;
  /** usedJSHeapSize at start and stop, bytes (0 when not exposed). */
  heapStart: number;
  heapEnd: number;
}

export interface PerfProbe {
  readonly recording: boolean;
  /**
   * Clear the rings and start recording. `gpuEvery`: take a GPU time sample every this many
   * frames (`renderer.timingEvery`, default 1; 0 leaves the renderer's setting alone). GPU
   * timing reads back each sample, which allocates a little per sample.
   */
  start(opts?: { gpuEvery?: number }): void;
  /** Stop recording and summarise. */
  stop(): PerfSample;
  /** Record the next `frames` rendered frames (or until `timeoutMs`), then summarise. */
  sample(frames: number, timeoutMs?: number): Promise<PerfSample>;
  /** Unhook from the engine and drop `window.__swPerf`. */
  uninstall(): void;
}

/** Allocation below this many bytes in a phase counts as none (heap read jitter). */
const NOISE_BYTES = 16;

/** Summarise the first `n` values of `xs` (sorts a copy; call off the hot path). */
export function stats(xs: ArrayLike<number>, n = xs.length): Stats {
  if (n <= 0) return { n: 0, mean: 0, p50: 0, p95: 0, max: 0 };
  const sorted = Float64Array.from({ length: n }, (_, i) => xs[i] as number).sort();
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i] as number;
  const at = (q: number) => sorted[Math.min(n - 1, Math.ceil(q * n) - 1)] as number;
  return { n, mean: sum / n, p50: at(0.5), p95: at(0.95), max: sorted[n - 1] as number };
}

/** `stats`, plus how many samples were over the noise floor. */
export function allocStats(xs: ArrayLike<number>, n = xs.length): AllocStats {
  let framesAllocating = 0;
  for (let i = 0; i < n; i++) if ((xs[i] as number) > NOISE_BYTES) framesAllocating++;
  return { ...stats(xs, n), framesAllocating };
}

/** The median of the first `n` values. */
function median(xs: Float64Array, n: number): number {
  return n > 0 ? stats(xs, n).p50 : 0;
}

/** What the probe needs from the game's ctx. */
export type ProbeCtx = Pick<SwCtx, 'hooks' | 'renderer'>;

interface MemoryInfo {
  usedJSHeapSize: number;
}

/** Install the probe on the engine's frame hooks. Null in production builds. */
export function installPerfProbe(ctx: ProbeCtx, capacity = 8192): PerfProbe | null {
  if (!import.meta.env.DEV) return null;
  const perf = performance as Performance & { memory?: MemoryInfo };
  const heap: () => number = perf.memory
    ? () => (perf.memory as MemoryInfo).usedJSHeapSize
    : () => 0;
  const { hooks, renderer } = ctx;

  const frameMs = new Float64Array(capacity);
  const updMs = new Float64Array(capacity);
  const renMs = new Float64Array(capacity);
  const updB = new Float64Array(capacity);
  const renB = new Float64Array(capacity);
  const gpu = new Float64Array(capacity);
  let nFrame = 0;
  let nUpd = 0;
  let nRen = 0;
  let nUpdB = 0;
  let nRenB = 0;
  let nGpu = 0;
  let gcSkipped = 0;
  let recording = false;
  let readCost = 0;
  let precise = false;
  let lastFrameAt = 0;
  let inUpdate = false;
  let updT = 0;
  let updH = 0;
  let renT = 0;
  let renH = 0;
  let gpuSeen = 0;
  let startedAt = 0;
  let heapStart = 0;
  let timingBefore = 0;

  const prevUpdate = hooks.update;
  const prevFrame = hooks.frame;
  const prevBefore = hooks.beforeRender;
  const prevAfter = hooks.afterRender;

  const beginUpdate = () => {
    if (!recording || inUpdate) return;
    inUpdate = true;
    updT = performance.now();
    updH = heap();
  };
  hooks.update = (dt) => {
    beginUpdate();
    prevUpdate?.(dt);
  };
  hooks.frame = (dt) => {
    beginUpdate();
    prevFrame?.(dt);
  };
  hooks.beforeRender = (time) => {
    if (recording) {
      const h = heap();
      const t = performance.now();
      if (inUpdate && nUpd < capacity) {
        updMs[nUpd++] = t - updT;
        const d = h - updH - readCost;
        if (d < -NOISE_BYTES) gcSkipped++;
        else updB[nUpdB++] = Math.max(0, d);
      }
      inUpdate = false;
      renT = performance.now();
      renH = heap();
    }
    prevBefore?.(time);
  };
  hooks.afterRender = (time) => {
    prevAfter?.(time);
    if (!recording) return;
    const h = heap();
    const t = performance.now();
    if (nRen < capacity) {
      renMs[nRen++] = t - renT;
      const d = h - renH - readCost;
      if (d < -NOISE_BYTES) gcSkipped++;
      else renB[nRenB++] = Math.max(0, d);
    }
    if (lastFrameAt > 0 && nFrame < capacity) frameMs[nFrame++] = t - lastFrameAt;
    lastFrameAt = t;
    const timing = renderer.timing;
    if (timing && timing.samples !== gpuSeen) {
      gpuSeen = timing.samples;
      if (nGpu < capacity) gpu[nGpu++] = timing.gpuMs;
    }
  };

  /** The heap growth of one read, measured back to back (the probe's own cost). */
  const calibrate = () => {
    const n = 64;
    const d = new Float64Array(n);
    let nonzero = 0;
    for (let i = 0; i < n; i++) {
      const a = heap();
      const b = heap();
      d[i] = b - a;
      if (d[i] !== 0) nonzero++;
    }
    readCost = Math.max(0, median(d, n));
    precise = nonzero > n / 2;
  };

  const probe: PerfProbe = {
    get recording() {
      return recording;
    },
    start(opts = {}) {
      nFrame = nUpd = nRen = nUpdB = nRenB = nGpu = gcSkipped = 0;
      lastFrameAt = 0;
      inUpdate = false;
      calibrate();
      timingBefore = renderer.timingEvery;
      const every = opts.gpuEvery ?? 1;
      if (every > 0) renderer.timingEvery = every;
      gpuSeen = renderer.timing?.samples ?? 0;
      heapStart = heap();
      startedAt = performance.now();
      recording = true;
    },
    stop() {
      recording = false;
      renderer.timingEvery = timingBefore;
      let long33 = 0;
      let long50 = 0;
      for (let i = 0; i < nFrame; i++) {
        if ((frameMs[i] as number) > 33.4) long33++;
        if ((frameMs[i] as number) > 50) long50++;
      }
      return {
        frames: nRen,
        ms: performance.now() - startedAt,
        frame: stats(frameMs, nFrame),
        long33,
        long50,
        updateMs: stats(updMs, nUpd),
        renderMs: stats(renMs, nRen),
        gpuMs: nGpu > 0 ? stats(gpu, nGpu) : null,
        gpuSource: nGpu > 0 ? (renderer.timing?.source ?? null) : null,
        allocUpdate: allocStats(updB, nUpdB),
        allocRender: allocStats(renB, nRenB),
        gcSkipped,
        precise,
        readCost,
        heapStart,
        heapEnd: heap(),
      };
    },
    sample(frames, timeoutMs = 30_000) {
      probe.start();
      const until = performance.now() + timeoutMs;
      return new Promise((done) => {
        const wait = () => {
          if (nRen >= frames || performance.now() > until) done(probe.stop());
          else requestAnimationFrame(wait);
        };
        requestAnimationFrame(wait);
      });
    },
    uninstall() {
      if (recording) probe.stop();
      hooks.update = prevUpdate;
      hooks.frame = prevFrame;
      hooks.beforeRender = prevBefore;
      hooks.afterRender = prevAfter;
      const w = window as unknown as { __swPerf?: PerfProbe };
      if (w.__swPerf === probe) delete w.__swPerf;
    },
  };
  (window as unknown as { __swPerf?: PerfProbe }).__swPerf = probe;
  return probe;
}
