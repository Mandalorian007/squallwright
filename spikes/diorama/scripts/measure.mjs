// Headed frame-time measurement and evidence screenshots for the render spike.
//
//   pnpm measure            (runs under the machine-wide e2e lock; needs `pnpm dev` on 5402)
//
// For each mode (3d, 2d) and viewport (1280×720 and 667×375 at DPR 1, plus 667×375 at DPR 3 as
// the phone's real pixel load): load, warm up 3 s, record 10 s of rAF gaps with GPU timing off,
// then 5 s with `renderer.timingEvery = 1` for GPU and CPU ms. Rain and lightning run throughout
// (a strike every 1.6 s, the charge arc 0.7 s in every 2.4 s). Then picking is checked at every
// tile centre and unit, and screenshots are taken: plain, a strike, the arc, a real-mouse hover
// and a real-mouse hold (see-through).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const local = resolve(repo, 'docs/design/screens/local/render-spike');
mkdirSync(local, { recursive: true });
const BASE = process.env.SPIKE_URL || 'http://localhost:5402/';
const WARM = 3000;
const RAF_MS = 10000;
const GPU_MS = 5000;

const configs = [
  { name: '1280x720', width: 1280, height: 720, dpr: 1 },
  { name: '667x375', width: 667, height: 375, dpr: 1 },
  { name: '667x375@3x', width: 667, height: 375, dpr: 3 },
];
const modes = process.argv.includes('--only-3d') ? ['3d'] : process.argv.includes('--only-2d') ? ['2d'] : ['3d', '2d'];

const browser = await chromium.launch({
  headless: false,
  args: ['--enable-unsafe-webgpu', '--use-angle=metal'],
});
const results = [];
for (const mode of modes) {
  for (const cfg of configs) {
    const context = await browser.newContext({ viewport: { width: cfg.width, height: cfg.height }, deviceScaleFactor: cfg.dpr });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errors.push(m.text()));
    await page.goto(`${BASE}?shot&mode=${mode}`);
    await page.waitForFunction(() => window.__spike?.ready || window.__spike?.error, null, { timeout: 30000 });
    const err = await page.evaluate(() => window.__spike.error);
    if (err) throw new Error(`${mode} ${cfg.name}: ${err}`);
    await page.waitForTimeout(WARM);
    await page.evaluate(() => window.__spike.start(false));
    await page.waitForTimeout(RAF_MS);
    const raf = await page.evaluate(() => window.__spike.stop());
    await page.evaluate(() => window.__spike.start(true));
    await page.waitForTimeout(GPU_MS);
    const gpu = await page.evaluate(() => window.__spike.stop());
    const row = {
      mode,
      viewport: cfg.name,
      canvas: `${raf.width}x${raf.height}`,
      frames: raf.frames,
      fps: raf.fps,
      p50: raf.p50,
      p95: raf.p95,
      p99: raf.p99,
      worst: raf.worst,
      over20: raf.over20,
      gpuSource: gpu.gpuSource,
      gpuP50: gpu.gpuP50,
      gpuP95: gpu.gpuP95,
      gpuWorst: gpu.gpuWorst,
      cpuP50: gpu.cpuP50,
      cpuP95: gpu.cpuP95,
      timedP50: gpu.p50,
      timedWorst: gpu.worst,
      drawCalls: gpu.drawCalls,
      triangles: gpu.triangles,
      errors,
    };

    if (cfg.dpr === 1) {
      // Picking: every tile centre and every unit, through the same function pointermove calls.
      row.pick = await page.evaluate(() => {
        const s = window.__spike;
        let ok = 0;
        const miss = [];
        const how = {};
        for (let z = 0; z < 8; z++)
          for (let x = 0; x < 8; x++) {
            const c = s.tileClient(x, z);
            const r = s.pick(c.x, c.y);
            if (r) how[r.how] = (how[r.how] ?? 0) + 1;
            if (r && r.x === x && r.z === z) ok++;
            else miss.push([x, z, r ? [r.x, r.z, r.how] : null]);
          }
        let unitsOk = 0;
        for (let i = 0; i < 4; i++) {
          const c = s.unitClient(i);
          const r = s.pick(c.x, c.y);
          if (r && r.how === 'unit') unitsOk++;
        }
        // While held (see-through), every tile centre should pick its own tile.
        s.setSeeThrough(true);
        let seeOk = 0;
        for (let z = 0; z < 8; z++)
          for (let x = 0; x < 8; x++) {
            const c = s.tileClient(x, z);
            const r = s.pick(c.x, c.y);
            if (r && r.x === x && r.z === z) seeOk++;
          }
        s.setSeeThrough(false);
        return { tiles: ok, of: 64, seeThroughTiles: seeOk, units: unitsOk, unitsOf: 4, miss, how };
      });
      const shot = (n) => resolve(local, `${mode}-${cfg.name}-${n}.png`);
      await page.screenshot({ path: shot('plain') });
      // A strike: force one and catch it while the bolt is up.
      await page.evaluate(() => window.__spike.strike());
      await page.waitForTimeout(110);
      await page.screenshot({ path: shot('strike') });
      await page.evaluate(() => window.__spike.setArcHold(true));
      await page.waitForTimeout(200);
      await page.screenshot({ path: shot('arc') });
      await page.evaluate(() => window.__spike.setArcHold(false));
      // Real mouse: hover the house tile at (5, 4), then hold to see through it to the beetle.
      const h = await page.evaluate(() => window.__spike.tileClient(5, 4));
      await page.mouse.move(h.x, h.y);
      await page.waitForTimeout(150);
      row.hoverPick = await page.evaluate(([x, y]) => window.__spike.pick(x, y), [h.x, h.y]);
      await page.screenshot({ path: shot('hover') });
      await page.mouse.down();
      await page.waitForTimeout(500);
      await page.screenshot({ path: shot('see-through') });
      await page.mouse.up();
    }
    results.push(row);
    console.log(JSON.stringify(row));
    await context.close();
  }
}
await browser.close();
writeFileSync(resolve(local, 'measure.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
console.log(`wrote ${resolve(local, 'measure.json')}`);
