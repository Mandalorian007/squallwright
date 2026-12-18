// 4x CPU throttle, HEADED Chromium, 390x844: rAF frame intervals and engine CPU time while the bot plays the busiest maps.
import { context, launch, ready, shot, URL, watch } from './lib.mjs';

const b = await launch({ headless: false });
const RATE = Number(process.env.RATE ?? 4);
const maps = (process.env.MAPS ?? 'the-eye,still-pool,blowhole,mill-dam,black-ice,needles').split(
  ',',
);
const pct = (a, q) =>
  a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
for (const id of maps) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  const log = watch(p);
  const cdp = await c.newCDPSession(p);
  await p.goto(`${URL}?scene=maps&map=${id}`);
  await ready(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await p.evaluate(() =>
    import('/src/game/perf-probe.ts').then((m) => {
      window.__probe = m.installPerfProbe(window.__sw.ctx);
      window.__probe.start();
    }),
  );
  const iv = await p.evaluate(
    () =>
      new Promise((res) => {
        const out = [];
        let last = performance.now();
        const t0 = last;
        const f = (t) => {
          out.push(t - last);
          last = t;
          if (t - t0 < 12000) requestAnimationFrame(f);
          else res(out);
        };
        requestAnimationFrame(f);
      }),
  );
  const s = await p.evaluate(() => window.__probe.stop());
  const long = iv.filter((x) => x > 50).length;
  console.log(
    `${id} x${RATE}: frames=${iv.length} p50=${pct(iv, 0.5).toFixed(1)}ms p95=${pct(iv, 0.95).toFixed(1)}ms max=${Math.max(...iv).toFixed(0)}ms >50ms=${long} | update p95=${s.updateMs?.p95?.toFixed?.(2)} render p95=${s.renderMs?.p95?.toFixed?.(2)} gpu p95=${s.gpuMs?.p95?.toFixed?.(2)}`,
  );
  await shot(p, `70-perf${RATE}x-${id}`);
  if (log.some((l) => !l.includes('vertex')))
    console.log('  ', log.filter((l) => !l.includes('vertex')).join('\n   '));
  await c.close();
}
await b.close();
