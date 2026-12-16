/**
 * Measure one (scene, viewport, throttle) in a fresh browser context: load the scene with the CPU
 * throttle already on, install the probe (src/game/perf-probe.ts) from the dev server, then
 *   cold     record from the first driven frame (first-use pipelines, shader compiles, GC);
 *   warm-up  keep driving; only the GPU time (`renderer.timing`) is kept from it;
 *   warm     frame times and allocations, the window the gate reads (GPU timing off: its
 *            readbacks allocate about 4.7 KB a frame, which would read as the game's);
 *   profile  at 1x on one viewport, a sampled heap profile names who allocates.
 * The JS heap is read after a forced GC on each side of the warm window.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join } from 'node:path';
import type { Browser } from '@playwright/test';
import type { PerfConfig, PerfScene, PerfViewport } from './config';
import type { AllocSite, Row, Window } from './report';

/** The probe module, as the dev server serves it. */
const PROBE_URL = '/src/game/perf-probe.ts';

export async function measure(
  browser: Browser,
  baseUrl: string,
  scene: PerfScene,
  vp: PerfViewport,
  throttle: number,
  cfg: PerfConfig,
): Promise<Row> {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    isMobile: vp.phone,
    hasTouch: vp.phone,
  });
  const errors: string[] = [];
  const row: Row = {
    scene: scene.id,
    kind: scene.kind,
    viewport: vp.id,
    dpr: vp.dpr,
    phone: vp.phone,
    throttle,
    cold: null,
    warm: null,
    heapStartKB: 0,
    heapEndKB: 0,
    loadMs: 0,
    firstFrameMs: null,
    loadAvg: loadavg()[0] ?? 0,
    errors,
  };
  try {
    const page = await context.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200));
    });
    page.on('pageerror', (e) => errors.push(`page error: ${e.message.slice(0, 200)}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await cdp.send('HeapProfiler.enable');
    const heapKB = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const u = (await cdp.send('Runtime.getHeapUsage')) as { usedSize: number };
      return u.usedSize / 1024;
    };

    const t0 = Date.now();
    await page.goto(`${baseUrl}${scene.query ? `?${scene.query}` : ''}`);
    await page.locator('#app[data-ready="true"]').waitFor({ state: 'attached', timeout: 60_000 });
    if (scene.setup) await page.evaluate(`(${scene.setup.toString()})()`);
    if (scene.ready) {
      // Polled every animation frame: the time it first holds is the scene's first frame, ms
      // from navigation (performance.now's origin), in the page's own clock.
      const at = await page.waitForFunction(
        `(${scene.ready.toString()})() ? performance.now() : 0`,
        null,
        { timeout: 60_000, polling: 'raf' },
      );
      if (scene.firstFrame) row.firstFrameMs = (await at.jsonValue()) as number;
    }
    row.loadMs = Date.now() - t0;

    await page.evaluate(async (url) => {
      const w = window as unknown as {
        __sw: { ctx: unknown };
        __swPerf?: unknown;
      };
      const m = await import(/* @vite-ignore */ url);
      if (!w.__swPerf) m.installPerfProbe(w.__sw.ctx);
    }, PROBE_URL);
    const start = (gpuEvery: number) =>
      page.evaluate(
        (g) =>
          (
            window as unknown as { __swPerf: { start(o: { gpuEvery: number }): void } }
          ).__swPerf.start({ gpuEvery: g }),
        gpuEvery,
      );

    // Cold: the probe and the driver start on the same tick. GPU timing off: its readbacks
    // allocate, and would be counted as the game's.
    await page.evaluate(
      ({ src, every }) => {
        const w = window as unknown as {
          __swPerf: { start(o: { gpuEvery: number }): void };
          __perfDrive?: number;
        };
        w.__swPerf.start({ gpuEvery: 0 });
        if (src) {
          const drive = new Function(`return (${src})`)() as () => void;
          drive();
          w.__perfDrive = window.setInterval(drive, every);
        }
      },
      { src: scene.drive ? scene.drive.toString() : null, every: scene.driveEveryMs ?? 100 },
    );
    await page.waitForTimeout(cfg.coldMs);
    row.cold = await stop(page);

    // Warm-up: still driven; only the GPU time is kept from it.
    await start(cfg.gpuEvery);
    await page.waitForTimeout(scene.warmupMs ?? cfg.warmupMs);
    const warmup = await stop(page);

    // Warm: frame times and allocations, GPU timing off. Heap after a forced GC on each side,
    // both warm, so JIT warm-up does not read as growth.
    row.heapStartKB = await heapKB();
    await start(0);
    await page.waitForTimeout(cfg.measureMs);
    row.warm = await stop(page);
    row.heapEndKB = await heapKB();
    row.warm.gpuMs = warmup.gpuMs;
    row.warm.gpuSource = warmup.gpuSource;

    if (cfg.profile && throttle === cfg.profile.throttle && vp.id === cfg.profile.viewport) {
      await cdp.send('HeapProfiler.startSampling', {
        samplingInterval: 512,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
      });
      await start(0);
      await page.waitForTimeout(cfg.profile.ms);
      const frames = (await stop(page)).frames;
      const { profile } = (await cdp.send('HeapProfiler.stopSampling')) as { profile: HeapProfile };
      const sites = allocSites(profile, Math.max(1, frames));
      row.allocTotalPerFrame = sites.total;
      row.allocSites = sites.top.slice(0, cfg.profile.top);
    }
    await page.evaluate(() => {
      const w = window as unknown as { __perfDrive?: number };
      if (w.__perfDrive) clearInterval(w.__perfDrive);
    });
  } catch (e) {
    errors.push(`measure: ${String(e).slice(0, 300)}`);
  } finally {
    await context.close();
  }
  return row;
}

function stop(page: import('@playwright/test').Page): Promise<Window> {
  return page.evaluate(() =>
    (window as unknown as { __swPerf: { stop(): Window } }).__swPerf.stop(),
  );
}

interface HeapNode {
  callFrame: { functionName: string; url: string; lineNumber: number };
  selfSize: number;
  children: HeapNode[];
}
interface HeapProfile {
  head: HeapNode;
}

/** Sum a sampling heap profile's self sizes by function, largest first, per frame. */
export function allocSites(
  profile: HeapProfile,
  frames: number,
): { total: number; top: AllocSite[] } {
  const by = new Map<string, AllocSite>();
  let total = 0;
  const placeOf = (n: HeapNode) => {
    const { url, lineNumber } = n.callFrame;
    const path = url.replace(/^[a-z]+:\/\/[^/]+\//, '').replace(/\?.*$/, '');
    return path ? `${path}:${lineNumber + 1}` : '';
  };
  const walk = (n: HeapNode, parent: HeapNode | null) => {
    if (n.selfSize > 0) {
      total += n.selfSize;
      const { functionName } = n.callFrame;
      let where = placeOf(n);
      // A native (Math.hypot, Array.from, ...) is named by its caller: that is where to fix it.
      if (!where) {
        const from = parent ? placeOf(parent) : '';
        where = from
          ? `(native) from ${parent?.callFrame.functionName || '(anonymous)'} ${from}`
          : '(native)';
      }
      const key = `${functionName}@${where}`;
      const site = by.get(key) ?? { fn: functionName, where, bytesPerFrame: 0 };
      site.bytesPerFrame += n.selfSize;
      by.set(key, site);
    }
    for (const c of n.children) walk(c, n);
  };
  walk(profile.head, null);
  const top = [...by.values()]
    .map((s) => ({ ...s, bytesPerFrame: s.bytesPerFrame / frames }))
    .sort((a, b) => b.bytesPerFrame - a.bytesPerFrame);
  return { total: total / frames, top };
}

/** Rows live one file each, so a worker restart after a failed row loses nothing. */
export function rowsDir(cfg: PerfConfig): string {
  return join(process.cwd(), cfg.outDir, 'rows');
}

export function clearRows(cfg: PerfConfig): void {
  rmSync(rowsDir(cfg), { recursive: true, force: true });
  mkdirSync(rowsDir(cfg), { recursive: true });
}

export function writeRow(cfg: PerfConfig, row: Row, order: number): void {
  mkdirSync(rowsDir(cfg), { recursive: true });
  const name = `${String(order).padStart(3, '0')}-${row.scene}-${row.viewport}-${row.throttle}x.json`;
  writeFileSync(join(rowsDir(cfg), name), JSON.stringify(row, null, 2));
}

export function readRows(cfg: PerfConfig): Row[] {
  let names: string[] = [];
  try {
    names = readdirSync(rowsDir(cfg)).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  return names.sort().map((n) => JSON.parse(readFileSync(join(rowsDir(cfg), n), 'utf8')) as Row);
}
