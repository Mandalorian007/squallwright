/**
 * Frame-time probe, published on `window.__spike`. Measures what the player feels: the gap
 * between rAF callbacks (one per presented frame), plus the engine's own frame stats
 * (`renderer.timing`: GPU ms per frame and the CPU ms of `beginFrame` → `endFrame`) while
 * `timingEvery` is on. The measure script calls `start()`, waits, then `stop()`.
 */
import type { Renderer } from '@thunderclap-engine/engine/render';

export interface PerfReport {
  frames: number;
  seconds: number;
  fps: number;
  p50: number;
  p95: number;
  p99: number;
  worst: number;
  mean: number;
  over20: number;
  gpuSamples: number;
  gpuP50: number;
  gpuP95: number;
  gpuWorst: number;
  cpuP50: number;
  cpuP95: number;
  gpuSource: string;
  drawCalls: number;
  triangles: number;
  width: number;
  height: number;
  dpr: number;
}

export interface SpikeProbe {
  ready: boolean;
  mode: string;
  error: string | null;
  /** Begin a window; `gpu` also samples `renderer.timing` every frame (default true). */
  start(gpu?: boolean): void;
  stop(): PerfReport;
  [k: string]: unknown;
}

declare global {
  interface Window {
    __spike: SpikeProbe;
  }
}

const CAP = 1 << 15;

function pct(a: Float64Array, n: number, p: number): number {
  if (n === 0) return 0;
  const s = Array.from(a.subarray(0, n)).sort((x, y) => x - y);
  return s[Math.min(n - 1, Math.floor(p * n))]!;
}
const r2 = (v: number) => Math.round(v * 100) / 100;

export function installPerf(mode: string, renderer: Renderer | null): SpikeProbe {
  const gaps = new Float64Array(CAP);
  const gpu = new Float64Array(CAP);
  const cpu = new Float64Array(CAP);
  let n = 0;
  let g = 0;
  let c = 0;
  let recording = false;
  let last = 0;
  let t0 = 0;
  const tick = (now: number) => {
    if (recording) {
      if (last > 0 && n < CAP) gaps[n++] = now - last;
      if (renderer && c < CAP) cpu[c++] = renderer.timing.cpuMs;
    }
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  renderer?.onGpuTime((ms) => {
    if (recording && g < CAP) gpu[g++] = ms;
  });

  const probe: SpikeProbe = {
    ready: false,
    mode,
    error: null,
    start(gpuOn = true) {
      n = 0;
      g = 0;
      c = 0;
      last = 0;
      t0 = performance.now();
      recording = true;
      if (renderer) renderer.timingEvery = gpuOn ? 1 : 0;
    },
    stop() {
      recording = false;
      if (renderer) renderer.timingEvery = 0;
      const secs = (performance.now() - t0) / 1000;
      let sum = 0;
      let over = 0;
      let worst = 0;
      for (let i = 0; i < n; i++) {
        sum += gaps[i]!;
        if (gaps[i]! > 20) over++;
        if (gaps[i]! > worst) worst = gaps[i]!;
      }
      let gw = 0;
      for (let i = 0; i < g; i++) if (gpu[i]! > gw) gw = gpu[i]!;
      const canvas = document.querySelector('canvas');
      return {
        frames: n,
        seconds: r2(secs),
        fps: r2(n / secs),
        p50: r2(pct(gaps, n, 0.5)),
        p95: r2(pct(gaps, n, 0.95)),
        p99: r2(pct(gaps, n, 0.99)),
        worst: r2(worst),
        mean: r2(n ? sum / n : 0),
        over20: over,
        gpuSamples: g,
        gpuP50: r2(pct(gpu, g, 0.5)),
        gpuP95: r2(pct(gpu, g, 0.95)),
        gpuWorst: r2(gw),
        cpuP50: r2(pct(cpu, c, 0.5)),
        cpuP95: r2(pct(cpu, c, 0.95)),
        gpuSource: renderer?.timing.source ?? 'none',
        drawCalls: renderer?.stats.drawCalls ?? 0,
        triangles: renderer?.stats.triangles ?? 0,
        width: canvas?.width ?? 0,
        height: canvas?.height ?? 0,
        dpr: window.devicePixelRatio,
      };
    },
  };
  window.__spike = probe;
  return probe;
}
