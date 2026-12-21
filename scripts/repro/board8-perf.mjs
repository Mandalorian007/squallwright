// board8 (from look7-perf): headed rAF intervals per weather (real GPU). SW_URL=... node scripts/repro/look7-perf.mjs
import { context, launch, ready, URL } from './lib.mjs';

const b = await launch({ headless: false });
const pct = (a, q) =>
  a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
const CASES = {
  rain: 'sandbox&seed=1',
  squall: 'sandbox&seed=5',
  gust: 'weir&seed=1',
  frost: 'sandbox&seed=6',
  chasm: 'the-cut&seed=1',
};
for (const [k, q] of Object.entries(CASES)) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  await p.goto(`${URL}?scene=maps&map=${q}&hand=1`);
  await ready(p);
  await p.waitForTimeout(2500);
  const iv = await p.evaluate(
    () =>
      new Promise((res) => {
        const out = [];
        let last = performance.now();
        const t0 = last;
        const f = (t) => {
          out.push(t - last);
          last = t;
          if (t - t0 < 5000) requestAnimationFrame(f);
          else res(out);
        };
        requestAnimationFrame(f);
      }),
  );
  console.log(
    `${k}: p50=${pct(iv, 0.5).toFixed(2)} p95=${pct(iv, 0.95).toFixed(2)} max=${Math.max(...iv).toFixed(1)} n=${iv.length}`,
  );
  await c.close();
}
await b.close();
