// CPU-profile the End turn -> Drowned turn start. Prints frame max and the heaviest functions in the longest task window.

import { writeFileSync } from 'node:fs';
import { context, endTurn, launch, ready, URL } from './lib.mjs';

const b = await launch({ headless: false });
const pct = (a, q) =>
  a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
for (const id of (process.env.MAPS ?? 'the-eye,needles,black-ice').split(',')) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  await p.goto(`${URL}?scene=maps&map=${id}&hand=1`);
  await ready(p);
  await p.waitForTimeout(2000);
  if (process.env.PRETAP) {
    await p.mouse.click(5, 400);
    await p.waitForTimeout(1500);
  }
  const cdp = await c.newCDPSession(p);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  const recP = p.evaluate(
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
  await endTurn(p);
  const iv = await recP;
  const { profile } = await cdp.send('Profiler.stop');
  if (process.env.SAVE)
    writeFileSync(
      `/private/tmp/claude-501/s/891306163803/scratchpad/${id}.cpuprofile`,
      JSON.stringify(profile),
    );
  // self time per function + inclusive top
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  const dt = profile.timeDeltas;
  const counts = new Map();
  profile.samples.forEach((s, i) => {
    counts.set(s, (counts.get(s) ?? 0) + (dt[i] ?? 0) / 1000);
  });
  const parent = new Map();
  for (const n of profile.nodes) for (const ch of n.children ?? []) parent.set(ch, n.id);
  const incl = new Map();
  for (const [nid, ms] of counts) {
    const n = byId.get(nid);
    const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`;
    self.set(k, (self.get(k) ?? 0) + ms);
    const seen = new Set();
    let cur = nid;
    while (cur) {
      const cn = byId.get(cur);
      const ck = `${cn.callFrame.functionName || '(anon)'} ${cn.callFrame.url.split('/').pop()}:${cn.callFrame.lineNumber}`;
      if (!seen.has(ck)) {
        incl.set(ck, (incl.get(ck) ?? 0) + ms);
        seen.add(ck);
      }
      cur = parent.get(cur);
    }
  }
  const top = (m, n) =>
    [...m]
      .filter(([k]) => !/^\((idle|program|root|garbage)/.test(k))
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => `  ${v.toFixed(0).padStart(5)}ms ${k}`)
      .join('\n');
  console.log(
    `${id}: frame p95=${pct(iv, 0.95).toFixed(1)} max=${Math.max(...iv).toFixed(0)} >100=${iv.filter((x) => x > 100).length} top frames: ${iv
      .slice()
      .sort((a, b) => b - a)
      .slice(0, 4)
      .map((x) => x.toFixed(0))
      .join(',')}`,
  );
  if (process.env.VERBOSE) {
    console.log(` self:\n${top(self, 15)}`);
    console.log(` inclusive:\n${top(incl, 30)}`);
  }
  await c.close();
}
await b.close();
