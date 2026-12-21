// hud8: selection, the tile tip, the weather intro and the daily end screen at phone sizes.
// Usage: node scripts/repro/hud8-shots.mjs <out-dir> [WxH,...] [end]
// (dev server on SW_URL, default :5575; "end" also plays a Daily Squall to its result card)
import { mkdirSync } from 'node:fs';
import { context, INTRO_KINDS, launch, ready } from './lib.mjs';

const BASE = process.env.SW_URL ?? 'http://localhost:5575/';
const OUT = `${process.argv[2] ?? 'shots'}/`;
const SIZES = (process.argv[3] ?? '390x844,360x780,844x390')
  .split(',')
  .map((s) => s.split('x').map(Number));
const END = process.argv[4] === 'end';
mkdirSync(OUT, { recursive: true });
const b = await launch();
const snap = (p, n, w, h) =>
  p.screenshot({ path: `${OUT}${n}-${w}x${h}.jpg`, type: 'jpeg', quality: 75 });
const tileXY = (p, x, y) => p.evaluate(([x, y]) => window.__sw.battle.screenOf(x, y), [x, y]);

try {
  for (const [w, h] of SIZES) {
    const c = await context(b, { w, h, introsSeen: true });
    const p = await c.newPage();
    p.on('pageerror', (e) => console.log('[pageerror]', e.message));
    await p.goto(`${BASE}?scene=battle&seed=3`);
    await ready(p);
    await p.waitForTimeout(3000);
    await snap(p, '01-noselect', w, h);
    const card = (id) => p.locator(`.sw-wcard[data-wright="${id}"]`).filter({ visible: true });
    await card('wren').click();
    await p.waitForTimeout(700);
    await snap(p, '02-wren', w, h);
    // A far empty tile Wren can't walk to: the tip over it, the commands still there.
    let t = await tileXY(p, 1, 1);
    await p.touchscreen.tap(t.x, t.y);
    await p.waitForTimeout(500);
    await snap(p, '03-tile-wren', w, h);
    await card('osric').click();
    await p.waitForTimeout(700);
    await snap(p, '04-osric', w, h);
    await card('osric').click();
    await p.waitForTimeout(500);
    t = await tileXY(p, 5, 6);
    await p.touchscreen.tap(t.x, t.y);
    await p.waitForTimeout(500);
    await snap(p, '05-tile-nosel', w, h);
    await p.waitForTimeout(4300);
    console.log(w, h, 'tip after 4.8 s:', await p.locator('.sw-insp').isVisible());
    await c.close();

    // The weather's intro card at a turn's start: every Drowned kind seen, the weather not, and
    // the tutorial finished (the battle it teaches holds its cards through the hands-on cues).
    const c2 = await context(b, { w, h, introsSeen: false });
    await c2.addInitScript(() =>
      localStorage.setItem(
        'thunderclap:squallwright:tutorial',
        JSON.stringify({ v: 1, t: 0, d: { version: 1, seen: [], finished: true } }),
      ),
    );
    await c2.addInitScript(
      (kinds) =>
        localStorage.setItem(
          'thunderclap:squallwright:intros',
          JSON.stringify({ v: 1, t: 0, d: { version: 1, seen: kinds } }),
        ),
      INTRO_KINDS.filter((k) => !k.startsWith('weather:')),
    );
    const p2 = await c2.newPage();
    await p2.goto(`${BASE}?scene=battle&seed=7`);
    await ready(p2);
    await p2
      .locator('.sw-intro')
      .waitFor({ timeout: 8000 })
      .catch(() => console.log('no intro'));
    await p2.waitForTimeout(400);
    await snap(p2, '06-weather-intro', w, h);
    await c2.close();

    if (END) {
      const c3 = await context(b, { w, h, introsSeen: true });
      const p3 = await c3.newPage();
      await p3.goto(`${BASE}?bot=1`);
      await ready(p3);
      await p3.waitForTimeout(1500);
      await p3.getByTestId('daily').click();
      const t0 = Date.now();
      while (Date.now() - t0 < 200000) {
        if (
          await p3
            .locator('[data-testid="daily-card"]')
            .isVisible()
            .catch(() => false)
        )
          break;
        await p3.evaluate(() => {
          try {
            window.__sw?.battle?.skip();
          } catch {}
        });
        await p3.waitForTimeout(150);
      }
      await p3.waitForTimeout(1500);
      await snap(p3, '07-end', w, h);
      await c3.close();
    }
  }
} finally {
  await b.close();
}
