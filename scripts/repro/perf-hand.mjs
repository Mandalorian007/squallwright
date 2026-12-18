// Frame times with NO bot (hand mode): idle 4 s, then End turn and measure the Drowned turn playback. RATE env = CPU throttle.
import { context, endTurn, launch, ready, URL } from './lib.mjs';

const RATE = Number(process.env.RATE ?? 4);
const b = await launch({ headless: false });
const pct = (a, q) =>
  a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
const rec = (p, ms) =>
  p.evaluate(
    (ms) =>
      new Promise((res) => {
        const out = [];
        let last = performance.now();
        const t0 = last;
        const f = (t) => {
          out.push(t - last);
          last = t;
          if (t - t0 < ms) requestAnimationFrame(f);
          else res(out);
        };
        requestAnimationFrame(f);
      }),
    ms,
  );
const fmt = (iv) =>
  `p50=${pct(iv, 0.5).toFixed(1)} p95=${pct(iv, 0.95).toFixed(1)} max=${Math.max(...iv).toFixed(0)} >50ms=${iv.filter((x) => x > 50).length}/${iv.length}`;
for (const id of (process.env.MAPS ?? 'the-eye,still-pool,needles,black-ice').split(',')) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  await p.goto(`${URL}?scene=maps&map=${id}&hand=1`);
  await ready(p);
  await p.waitForTimeout(1500);
  // The first gesture creates the AudioContext (~300 ms native). Real players make it on the title; do it here first so End turn is measured alone.
  if (!process.env.NOPRETAP) {
    await p.mouse.click(5, 400);
    await p.waitForTimeout(1200);
  }
  const cdp = await c.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const idle = await rec(p, 4000);
  const playP = rec(p, 6000);
  await endTurn(p);
  const play = await playP;
  console.log(`${id} x${RATE}: idle ${fmt(idle)} | enemy turn ${fmt(play)}`);
  await c.close();
}
await b.close();
