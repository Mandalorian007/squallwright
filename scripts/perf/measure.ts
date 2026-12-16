/**
 * Measure one (scene, viewport, throttle) in a fresh browser context: load the scene with the CPU
 * throttle already on, install the probe (src/game/perf-probe.ts) from the dev server, then
 *   cold     record from the first driven frame (first-use pipelines, shader compiles, GC);
 *   warm-up  keep driving, record nothing;
 *   warm     record the window the gate reads.
 * The JS heap is read after a forced GC before the cold window and after the warm one.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from '@playwright/test';
import type { PerfConfig, PerfScene, PerfViewport } from './config';
import type { Row, Window } from './report';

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
    viewport: vp.id,
    dpr: vp.dpr,
    phone: vp.phone,
    throttle,
    cold: null,
    warm: null,
    heapStartKB: 0,
    heapEndKB: 0,
    loadMs: 0,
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
    if (scene.ready) await page.waitForFunction(scene.ready, null, { timeout: 60_000 });
    row.loadMs = Date.now() - t0;

    await page.evaluate(async (url) => {
      const w = window as unknown as {
        __sw: { ctx: unknown };
        __swPerf?: unknown;
      };
      const m = await import(/* @vite-ignore */ url);
      if (!w.__swPerf) m.installPerfProbe(w.__sw.ctx);
    }, PROBE_URL);
    row.heapStartKB = await heapKB();

    // Cold: the probe and the driver start on the same tick.
    await page.evaluate(
      ({ src, every }) => {
        const w = window as unknown as { __swPerf: { start(): void }; __perfDrive?: number };
        w.__swPerf.start();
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
    await page.waitForTimeout(cfg.warmupMs);
    await page.evaluate(() =>
      (window as unknown as { __swPerf: { start(): void } }).__swPerf.start(),
    );
    await page.waitForTimeout(cfg.measureMs);
    row.warm = await stop(page);
    await page.evaluate(() => {
      const w = window as unknown as { __perfDrive?: number };
      if (w.__perfDrive) clearInterval(w.__perfDrive);
    });
    row.heapEndKB = await heapKB();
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
