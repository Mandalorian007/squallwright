// Reload/resume: mid-turn after a move, mid-enemy-turn, back button. 390x844 touch.
import {
  battle,
  btns,
  context,
  endTurn,
  frames,
  launch,
  ready,
  scene,
  shot,
  URL,
  watch,
} from './lib.mjs';

const b = await launch();
const sig = (p) =>
  battle(
    p,
    `const s=b.state(); const B=s.battle; return JSON.stringify({stage:s.run?.stage, glass:s.run?.glass, phase:B?.phase, turn:B?.turn, outcome:B?.outcome, units:B?.units.filter(u=>u.hp>0).map(u=>u.id+'@'+u.x+','+u.y+':'+u.hp).sort().join(' ')})`,
  );
async function start(c) {
  const p = await c.newPage();
  const log = watch(p);
  await p.goto(URL);
  await ready(p);
  await p
    .getByRole('button', { name: /start|continue/i })
    .first()
    .tap();
  await p.waitForFunction(() => window.__sw?.battle && !window.__sw.battle.busy());
  await p.waitForTimeout(800);
  return { p, log };
}
const c = await context(b, { introsSeen: true });
const { p, log } = await start(c);
// A: move a hero, reload.
const mv = await battle(
  p,
  `const m=b.legal().find(x=>x.type==="move"); b.dispatch(m); return JSON.stringify(m)`,
);
await p.waitForFunction(() => !window.__sw.battle.busy());
const before = await sig(p);
await p.reload();
await ready(p);
await p.waitForTimeout(1200);
console.log('A after reload scene', await scene(p), await btns(p));
await shot(p, '10-reload-midturn');
const titleBtns = await btns(p);
if ((await scene(p)) === 'title') {
  await p
    .getByRole('button', { name: /continue/i })
    .first()
    .tap();
  await p.waitForTimeout(1500);
}
const after = await sig(p);
console.log('A move', mv, '\n before', before, '\n after ', after, '\n same?', before === after);
const undoEnabled = await p.evaluate(() => {
  const u = [...document.querySelectorAll('button')].find((b) => /undo/i.test(b.textContent));
  return u && !u.disabled && u.getAttribute('aria-disabled') !== 'true';
});
console.log('A undo enabled after resume?', undoEnabled);
await shot(p, '11-resumed-midturn');
// B: enemy turn, reload mid-playback.
const snap = await p.evaluate(() => JSON.stringify(localStorage));
await endTurn(p);
await p.waitForTimeout(600);
console.log('B busy at reload?', await battle(p, 'return b.busy()'), await sig(p));
await shot(p, '12-enemy-turn-before-reload');
await p.reload();
await ready(p);
await p.waitForTimeout(1000);
if ((await scene(p)) === 'title') {
  await shot(p, '13-title-after-enemy-reload');
  await p
    .getByRole('button', { name: /continue/i })
    .first()
    .tap();
  await p.waitForTimeout(1500);
}
await p.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 20000 });
const bReload = await sig(p);
await shot(p, '14-after-enemy-reload');
// control: same snapshot, no reload.
const c2 = await context(b, { introsSeen: true });
await c2.addInitScript((s) => {
  if (!sessionStorage.x) {
    sessionStorage.x = 1;
    localStorage.clear();
    for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v);
  }
}, snap);
const q = await c2.newPage();
await q.goto(URL);
await ready(q);
await q
  .getByRole('button', { name: /continue|start/i })
  .first()
  .tap();
await q.waitForFunction(() => window.__sw?.battle && !window.__sw.battle.busy());
await q.waitForTimeout(800);
await endTurn(q);
await q.waitForTimeout(300);
await q.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 20000 });
const bControl = await sig(q);
console.log('B reload ', bReload, '\nB control', bControl, '\n same?', bReload === bControl);
// C: back button from battle.
console.log('history length', await p.evaluate(() => history.length));
await p.goBack().catch((e) => console.log('goBack err', e.message));
console.log('C after back url', p.url());
await p.goForward().catch(() => {});
console.log('C after fwd url', p.url(), await scene(p).catch(() => 'n/a'));
console.log(log.join('\n'));
await b.close();
