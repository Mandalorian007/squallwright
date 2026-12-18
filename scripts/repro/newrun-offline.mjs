// (a) Title "New run" while a run is saved: does it confirm before throwing the run away?
// (b) Offline after load: go offline, play a fight to its end via Hint/End turn, check errors.
import { battle, btns, context, endTurn, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const b = await launch();
const c = await context(b, { introsSeen: true });
const p = await c.newPage();
const log = watch(p);
await p.goto(URL);
await ready(p);
await p.waitForTimeout(800);
await p
  .getByRole('button', { name: /^start/i })
  .first()
  .click();
await p.waitForTimeout(2500);
await p.reload();
await ready(p);
await p.waitForTimeout(1200);
console.log('title buttons with save:', await btns(p));
await shot(p, '95-title-with-save');
const nr = p.getByRole('button', { name: /new run/i }).filter({ visible: true });
if (await nr.count()) {
  await nr.first().click();
  await p.waitForTimeout(800);
  console.log('after New run tap:', await scene(p), await btns(p));
  await shot(p, '96-after-new-run');
} else console.log('no New run button on title');
// offline
await c.setOffline(true);
const cont = p.getByRole('button', { name: /continue|start/i }).filter({ visible: true });
if ((await scene(p)) !== 'battle' && (await cont.count())) {
  await cont.first().click();
  await p.waitForTimeout(2500);
}
for (let i = 0; i < 40 && (await scene(p)) === 'battle'; i++) {
  const ph = await battle(p, 'return b.state().battle?.phase');
  if (ph !== 'player') {
    if (ph === 'won' || ph === 'lost') break;
    await p.waitForTimeout(500);
    continue;
  }
  const hint = p.getByRole('button', { name: /^hint/i }).filter({ visible: true });
  if (await hint.count()) {
    await hint.first().click();
    await p.waitForTimeout(500);
  }
  const conf = p.getByRole('button', { name: /confirm/i }).filter({ visible: true });
  if (await conf.count()) {
    await conf.first().click();
    await p.waitForTimeout(1500);
  } else {
    await endTurn(p);
    await p.waitForTimeout(4000);
  }
}
await p.waitForTimeout(3000);
console.log(
  'offline end:',
  await scene(p),
  await battle(p, 'return b.state().battle?.phase'),
  await btns(p),
);
await shot(p, '97-offline-after-fight');
console.log('LOG:', log.filter((l) => !l.includes('vertex') && !l.includes('sw:hint')).join('\n'));
await b.close();
