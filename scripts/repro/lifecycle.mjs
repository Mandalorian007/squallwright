// Tab hidden/shown during the Drowned turn, pause mid-turn, rotation mid-turn and mid-playback, mute persistence.
import { battle, btns, context, endTurn, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const b = await launch();
const c = await context(b, { introsSeen: true });
const p = await c.newPage();
const log = watch(p);
const cdp = await c.newCDPSession(p);
await p.goto(URL);
await ready(p);
const audioState = () =>
  p.evaluate(
    () => window.__sw?.ctx?.audio?.context?.state ?? window.__sw?.ctx?.audio?.state ?? 'n/a',
  );
console.log('audio before gesture', await audioState());
await p.getByRole('button', { name: /start/i }).first().tap();
await p.waitForFunction(() => window.__sw?.battle && !window.__sw.battle.busy());
await p.waitForTimeout(1000);
console.log(
  'audio keys',
  await p.evaluate(() => Object.keys(window.__sw.ctx.audio ?? {}).join(',')),
);
const sig = () =>
  battle(
    p,
    `const s=b.state(); const B=s.battle; return JSON.stringify({turn:B.turn, phase:B.phase, u:B.units.filter(u=>u.hp>0).map(u=>u.id+'@'+u.x+','+u.y+':'+u.hp).sort().join(' ')})`,
  );
// 1. hidden during enemy turn
const setHidden = (h) =>
  p.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', {
      value: h ? 'hidden' : 'visible',
      configurable: true,
    });
    Object.defineProperty(document, 'hidden', { value: h, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    if (h) window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    else window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  }, h);
await endTurn(p);
await p.waitForTimeout(400);
await setHidden(true);
const hiddenAt = Date.now();
await p.waitForTimeout(3000);
console.log(
  'hidden 3s: busy',
  await battle(p, 'return b.busy()'),
  'paused',
  await battle(p, 'return b.paused()'),
  await sig(),
);
await shot(p, '40-after-hidden');
await setHidden(false);
await p.waitForTimeout(300);
await shot(p, '41-shown-again');
console.log('shown: buttons', await btns(p));
await p.getByRole('button', { name: 'Resume' }).tap();
const t1 = Date.now();
await p
  .waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 20000 })
  .catch(() => console.log('STUCK after show'));
console.log('after show+resume', await sig(), 'resume->done ms', Date.now() - t1);
// 2. Pause mid-turn via button
await endTurn(p);
await p.waitForTimeout(400);
await p.getByRole('button', { name: 'Pause' }).tap();
await p.waitForTimeout(1500);
console.log(
  'pause panel btns',
  await btns(p),
  'paused',
  await battle(p, 'return b.paused()'),
  'busy',
  await battle(p, 'return b.busy()'),
);
await shot(p, '42-paused-mid-enemy');
// 3. Rotate while paused, then resume
await p.setViewportSize({ width: 844, height: 390 });
await p.waitForTimeout(800);
await shot(p, '43-paused-rotated-landscape');
const resume = p.getByRole('button', { name: 'Resume', exact: true });
console.log('resume count', await resume.count());
if (await resume.count()) await resume.tap();
else await p.keyboard.press('Escape');
await p.waitForTimeout(400);
await shot(p, '44-landscape-resumed-mid-enemy');
await p
  .waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 20000 })
  .catch(() => console.log('STUCK after pause'));
console.log('after pause+rotate', await sig());
await shot(p, '45-landscape-player-turn');
// 4. Select hero and arm an ability, then rotate back to portrait mid-selection
await p.locator('button', { hasText: /osric/i }).first().tap();
await p.waitForTimeout(300);
const ab = p.locator('button', { hasText: /gust/i }).filter({ visible: true }).first();
if (await ab.count()) await ab.tap();
await p.waitForTimeout(300);
await shot(p, '46-landscape-armed');
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(800);
await shot(p, '47-portrait-after-rotate-armed');
console.log('selection after rotate', await battle(p, 'return JSON.stringify(b.selection())'));
// tap the first legal ability target through screenOf after rotation (does picking still map right?)
const tgt = await battle(
  p,
  `const a=b.legal().find(x=>x.type==='ability'&&x.unit==='osric'); return a && {a, pt:b.screenOf(a.x,a.y)}`,
);
if (tgt) {
  await p.touchscreen.tap(tgt.pt.x, tgt.pt.y);
  await p.waitForTimeout(500);
  await shot(p, '48-portrait-after-target-tap');
  console.log('target tap ->', await battle(p, 'return JSON.stringify(b.selection())'));
}
// 5. Mute persistence
const mute = p.getByRole('button', { name: /mute|sound/i }).first();
console.log('mute label before', await mute.getAttribute('aria-label'), await mute.textContent());
await mute.tap();
await p.waitForTimeout(300);
console.log('mute label after', await mute.getAttribute('aria-label'));
await p.reload();
await ready(p);
await p.waitForTimeout(800);
console.log('title buttons after reload', await btns(p));
console.log(
  'audio store',
  await p.evaluate(() => localStorage.getItem('thunderclap:squallwright:audio')),
);
await p
  .getByRole('button', { name: /continue/i })
  .first()
  .tap();
await p.waitForTimeout(1500);
console.log(
  'mute label after reload in battle',
  await p
    .getByRole('button', { name: /mute|sound/i })
    .first()
    .getAttribute('aria-label'),
);
console.log(log.filter((l) => !l.includes('vertex count')).join('\n'));
await b.close();
