// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The probe is app code (vite/client types, the engine ctx): loaded by a path the node
// tsconfig does not follow, and typed here by the little this test uses.
interface Stats {
  n: number;
  mean: number;
  p50: number;
  p95: number;
  max: number;
}
interface Probe {
  start(): void;
  stop(): {
    frames: number;
    precise: boolean;
    readCost: number;
    gcSkipped: number;
    allocUpdate: Stats & { framesAllocating: number };
    allocRender: Stats & { framesAllocating: number };
    gpuMs: Stats | null;
  };
  uninstall(): void;
}
interface Hooks {
  update?: (dt: number) => void;
  beforeRender?: (time: unknown) => void;
  afterRender?: (time: unknown) => void;
}
type ProbeCtx = { hooks: Hooks };
const PROBE = '../../src/game/perf-probe.ts';
const { allocStats, installPerfProbe, stats } = (await import(/* @vite-ignore */ PROBE)) as {
  stats(xs: ArrayLike<number>, n?: number): Stats;
  allocStats(xs: ArrayLike<number>, n?: number): Stats & { framesAllocating: number };
  installPerfProbe(ctx: unknown): Probe | null;
};

describe('perf probe stats', () => {
  it('summarises the first n samples', () => {
    const xs = new Float64Array([5, 1, 3, 2, 4, 99, 99]);
    expect(stats(xs, 5)).toEqual({ n: 5, mean: 3, p50: 3, p95: 5, max: 5 });
    expect(stats([], 0)).toEqual({ n: 0, mean: 0, p50: 0, p95: 0, max: 0 });
  });

  it('p95 of 100 samples is the 95th', () => {
    const xs = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(stats(xs).p95).toBe(95);
  });

  it('counts frames that allocate over the noise floor', () => {
    expect(allocStats([0, 8, 400, 0, 64]).framesAllocating).toBe(2);
  });
});

/** A stand-in engine: the probe's hooks, a renderer with timing, and a scripted heap. */
function fakeEngine() {
  const hooks: Hooks = {};
  let samples = 0;
  const renderer = {
    timingEvery: 0,
    timing: { gpuMs: 2, cpuMs: 1, source: 'timestamp', samples: 0 },
  };
  let used = 1_000_000;
  Object.defineProperty(performance, 'memory', {
    configurable: true,
    get: () => {
      used += 32; // each read costs 32 bytes, as a MemoryInfo wrapper would
      return { usedJSHeapSize: used };
    },
  });
  const time = { step: 1 / 60, simTime: 0, realTime: 0, frameDt: 1 / 60, frame: 0, tick: 0 };
  /** One frame: update allocates `u` bytes, render `r`; a GC in render when `gc`. */
  const frame = (u: number, r: number, gc = false) => {
    hooks.update?.(1 / 60);
    used += u;
    hooks.beforeRender?.(time);
    used += gc ? -500_000 : r;
    renderer.timing.samples = ++samples;
    hooks.afterRender?.(time);
  };
  const ctx: ProbeCtx & { renderer: typeof renderer } = { hooks, renderer };
  return { ctx, hooks, renderer, frame };
}

describe('perf probe on fake hooks', () => {
  // This machine exports NODE_ENV=production; the probe is for dev builds.
  beforeEach(() => vi.stubEnv('DEV', true));
  afterEach(() => vi.unstubAllEnvs());

  it('is inert in a production build', () => {
    vi.stubEnv('DEV', false);
    const e = fakeEngine();
    expect(installPerfProbe(e.ctx)).toBeNull();
    expect(e.hooks.update).toBeUndefined();
  });

  it('counts update and render allocation per frame, less its own reads', () => {
    const e = fakeEngine();
    const probe = installPerfProbe(e.ctx)!;
    expect(probe).not.toBeNull();
    expect((window as unknown as { __swPerf: unknown }).__swPerf).toBe(probe);
    probe.start();
    expect(e.renderer.timingEvery).toBe(1);
    for (let i = 0; i < 10; i++) e.frame(0, 0);
    for (let i = 0; i < 10; i++) e.frame(1000, 200);
    e.frame(0, 0, true);
    const s = probe.stop();
    expect(s.precise).toBe(true);
    expect(s.readCost).toBe(32);
    expect(s.frames).toBe(21);
    expect(s.gcSkipped).toBe(1);
    expect(s.allocUpdate.n).toBe(21);
    expect(s.allocUpdate.max).toBe(1000);
    expect(s.allocUpdate.framesAllocating).toBe(10);
    expect(s.allocRender.n).toBe(20);
    expect(s.allocRender.max).toBe(200);
    expect(s.gpuMs?.mean).toBe(2);
    expect(e.renderer.timingEvery).toBe(0);
  });

  it('chains the hooks it found and restores them on uninstall', () => {
    const e = fakeEngine();
    let calls = 0;
    const mine = () => {
      calls++;
    };
    e.hooks.beforeRender = mine;
    const probe = installPerfProbe(e.ctx)!;
    e.frame(0, 0);
    expect(calls).toBe(1);
    probe.uninstall();
    expect(e.hooks.beforeRender).toBe(mine);
    expect((window as unknown as { __swPerf?: unknown }).__swPerf).toBeUndefined();
  });

  it('records nothing while stopped', () => {
    const e = fakeEngine();
    const probe = installPerfProbe(e.ctx)!;
    for (let i = 0; i < 5; i++) e.frame(100, 100);
    probe.start();
    expect(probe.stop().frames).toBe(0);
  });
});
