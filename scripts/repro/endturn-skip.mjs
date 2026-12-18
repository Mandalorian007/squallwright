// P1 repro: an extra tap on End turn within the Drowned turn skips its whole playback.
import { battle, context, launch, ready, shot, URL, watch } from './lib.mjs';

const b = await launch();
for (const extra of [false, true]) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  watch(p);
  await p.goto(URL);
  await ready(p);
  await p.getByRole('button', { name: /start/i }).first().tap();
  await p.waitForFunction(() => window.__sw?.battle && !window.__sw.battle.busy());
  await p.waitForTimeout(1000);
  const end = p
    .locator('button', { hasText: /end turn/i })
    .filter({ visible: true })
    .first();
  const box = await end.boundingBox();
  const tap = () => p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await tap();
  await p.waitForTimeout(120);
  await tap(); // End turn, then Confirm (3 can still act)
  const t0 = Date.now();
  await p.waitForTimeout(150);
  if (extra) {
    await tap();
  }
  await p.waitForTimeout(250);
  if (extra) await shot(p, '30-endturn-third-tap-skips');
  await p.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 20000, polling: 20 });
  console.log(
    extra ? 'End, Confirm, +1 tap 150 ms later:' : 'End, Confirm:',
    'Drowned turn on screen for',
    Date.now() - t0,
    'ms; history',
    await battle(
      p,
      'return JSON.stringify(b.history().slice(-1).map(h=>[h.action.type,h.seconds.toFixed(2)]))',
    ),
  );
  await c.close();
}
await b.close();
