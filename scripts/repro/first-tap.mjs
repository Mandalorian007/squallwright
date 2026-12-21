// audio7: the first gesture's frame time (AudioContext creation) and the boot's longest frame.
// Usage: node scripts/repro/first-tap.mjs  (dev server on SW_URL, default :5566). RUNS=n.
import { context, launch, ready } from './lib.mjs';

const URL = process.env.SW_URL ?? 'http://127.0.0.1:5566/';
const runs = Number(process.env.RUNS ?? 3);
const out = [];
for (let r = 0; r < runs; r++) {
  // A fresh browser each run: the first AudioContext in a browser starts its audio service,
  // which is the cost a player pays once and the one we measure.
  const b = await launch({ headless: process.env.HEADED ? false : true });
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  // Time the AudioContext constructor wherever it runs, and when (relative to the tap).
  await p.addInitScript(() => {
    const A = window.AudioContext;
    window.__ac = [];
    window.AudioContext = class extends A {
      constructor(...a) {
        const t = performance.now();
        super(...a);
        window.__ac.push([t, performance.now() - t]);
      }
    };
  });
  const warns = [];
  p.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error') warns.push(m.text().slice(0, 120));
  });
  const g0 = Date.now();
  await p.goto(URL);
  await ready(p);
  const load = Date.now() - g0;
  await p.evaluate(() => {
    const w = window;
    w.__ft = [];
    let last = performance.now();
    const tick = (t) => {
      w.__ft.push([t, t - last]);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await p.waitForTimeout(3500);
  const t0 = await p.evaluate(() => performance.now());
  // A neutral spot on the title (no button): the gesture alone.
  await p.touchscreen.tap(20, 300);
  await p.waitForTimeout(1200);
  const res = await p.evaluate((t0) => {
    const f = window.__ft;
    const boot = Math.max(...f.filter(([t]) => t < t0).map(([, d]) => d));
    const tap = Math.max(...f.filter(([t]) => t >= t0 && t < t0 + 800).map(([, d]) => d));
    const ac = window.__ac.map(([t, d]) => `${t < t0 ? 'pre' : 'tap'}:${Math.round(d)}ms`);
    return { boot: Math.round(boot), tap: Math.round(tap), ac };
  }, t0);
  out.push({ load, ...res, warns: warns.length ? warns : undefined });
  await c.close();
  await b.close();
}
for (const o of out) console.log(JSON.stringify(o));
const med = (k) => out.map((o) => o[k]).sort((a, b) => a - b)[Math.floor(out.length / 2)];
console.log(`median tap frame ${med('tap')} ms, boot ${med('boot')} ms, load ${med('load')} ms`);
