import { battle, btns, context, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const b = await launch();
const c = await context(b);
const p = await c.newPage();
const log = watch(p);
await p.goto(URL);
await ready(p);
await p.waitForTimeout(800);
await p.getByRole('button', { name: 'Start' }).tap();
for (let i = 0; i < 4; i++) {
  await p.waitForTimeout(1200);
  console.log(i, await scene(p), await btns(p));
  await shot(p, `01-start-${i}`);
}
console.log(
  await p.evaluate(() =>
    Object.fromEntries(Object.entries(localStorage).map(([k, v]) => [k, v.slice(0, 300)])),
  ),
);
console.log(
  await battle(
    p,
    'const s=b.state(); return JSON.stringify({run: s.run && {stage:s.run.stage}, phase: s.battle?.phase, turn: s.battle?.turn, map: s.battle?.mapId, busy:b.busy(), legal:b.legal().length})',
  ),
);
console.log(log.join('\n'));
await b.close();
