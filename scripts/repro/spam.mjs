// Input spam: Hint, Undo, Restart, hero cards, End turn triple tap, taps during the Drowned turn.
import { battle, btns, context, endTurn, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const b = await launch();
const c = await context(b, { introsSeen: process.env.INTROS !== '0' });
const p = await c.newPage();
const log = watch(p);
await p.goto(URL);
await ready(p);
await p.getByRole('button', { name: /start/i }).first().tap();
await p.waitForFunction(() => window.__sw?.battle && !window.__sw.battle.busy());
await p.waitForTimeout(1000);
const sig = () =>
  battle(
    p,
    `const s=b.state(); const B=s.battle; return JSON.stringify({turn:B.turn, phase:B.phase, glass:s.run?.glass, u:B.units.filter(u=>u.hp>0).map(u=>u.id+'@'+u.x+','+u.y+':'+u.hp+(u.acted?'A':'')+(u.moved?'M':'')).sort().join(' ')})`,
  );
const B = (re) => p.locator('button', { hasText: re }).filter({ visible: true }).first();
const fast = async (loc, n, gap = 30) => {
  const box = await loc.boundingBox();
  for (let i = 0; i < n; i++) {
    await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await p.waitForTimeout(gap);
  }
};
const s0 = await sig();
console.log('start', s0);
// Hint spam
await fast(B(/hint/i), 10, 40);
await p.waitForTimeout(600);
await shot(p, '20-hint-spam');
console.log('after hint spam', await sig(), 'busy', await battle(p, 'return b.busy()'));
await p.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 15000 });
// Hero card triple tap
const card = p.locator('button', { hasText: /wren/i }).first();
await fast(card, 3, 25);
await p.waitForTimeout(400);
console.log('sel after triple', await battle(p, 'return JSON.stringify(b.selection())'));
await shot(p, '21-hero-triple-tap');
// Make two moves by tapping tiles
for (const hero of ['wren', 'osric']) {
  await p
    .locator('button', { hasText: new RegExp(hero, 'i') })
    .first()
    .tap();
  await p.waitForTimeout(300);
  const t = await battle(
    p,
    `const m=b.legal().filter(x=>x.type==='move'&&x.unit===arg); const a=m[m.length-1]; return a && b.screenOf(a.x,a.y)`,
    hero,
  );
  if (t) {
    await p.touchscreen.tap(t.x, t.y);
    await p.waitForTimeout(80);
    await p.touchscreen.tap(t.x, t.y);
    await p.waitForTimeout(80);
    await p.touchscreen.tap(t.x, t.y);
  }
  await p.waitForTimeout(900);
}
const s1 = await sig();
console.log('after 2 moves (triple-tapped tiles)', s1);
await shot(p, '22-after-moves');
await fast(B(/undo/i), 12, 30);
await p.waitForTimeout(1200);
const s2 = await sig();
console.log('after undo x12', s2, 'equals start?', s2 === s0);
await shot(p, '23-undo-spam');
await fast(B(/restart/i), 6, 30);
await p.waitForTimeout(1200);
console.log('after restart x6', await sig());
await shot(p, '24-restart-spam');
// End turn triple tap
const turn0 = JSON.parse(await sig()).turn;
await fast(B(/end turn/i), 3, 60);
await p.waitForTimeout(200);
await shot(p, '25-endturn-triple');
// Taps during the Drowned turn
const busy = await battle(p, 'return b.busy()');
console.log('busy after triple end', busy);
for (const re of [/undo/i, /restart/i, /hint/i, /wren/i, /osric/i]) {
  const l = B(re);
  if (await l.count()) {
    await fast(l, 2, 40).catch((e) => console.log('tap fail', re, e.message.slice(0, 60)));
  }
}
const mid = await battle(
  p,
  'const s=b.selection(); const pt=b.screenOf(3,3); return JSON.stringify({sel:s, pt})',
);
const pt = JSON.parse(mid).pt;
await p.touchscreen.tap(pt.x, pt.y);
await shot(p, '26-taps-during-enemy');
await p.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 20000 });
await p.waitForTimeout(800);
const s3 = await sig();
console.log('after enemy turn', s3, 'turn advanced by', JSON.parse(s3).turn - turn0);
console.log(
  'history tail',
  await battle(p, 'return JSON.stringify(b.history().slice(-6).map(h=>h.action.type))'),
);
await shot(p, '27-after-enemy-turn');
// Pause mid enemy turn
await endTurn(p);
await p.waitForTimeout(300);
await B(/pause/i)
  .tap()
  .catch((e) => console.log('pause tap', e.message.slice(0, 80)));
await p.waitForTimeout(1500);
console.log(
  'paused?',
  await battle(p, 'return b.paused()'),
  'busy',
  await battle(p, 'return b.busy()'),
  await btns(p),
);
await shot(p, '28-pause-mid-enemy');
await p.keyboard.press('Escape');
await p.waitForTimeout(300);
const resumeBtn = p
  .locator('button', { hasText: /resume|back|continue/i })
  .filter({ visible: true })
  .first();
if (await resumeBtn.count()) await resumeBtn.tap();
await p
  .waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 20000 })
  .catch(() => console.log('STUCK busy after pause'));
console.log('after pause', await sig());
await shot(p, '29-after-pause');
console.log('mismatches', await battle(p, 'return JSON.stringify(b.mismatches())'));
console.log(log.filter((l) => !l.includes('vertex count')).join('\n'));
await b.close();
