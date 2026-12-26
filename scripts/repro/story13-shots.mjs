// story13: the prologue (first line, all lines), a bark, an act-end scene and the end card.
// node scripts/repro/story13-shots.mjs  (dev server on :5413)
import { context, launch, ready } from './lib.mjs';

const URL = process.env.SW_URL ?? 'http://localhost:5413/';
const OUT = new globalThis.URL('../../docs/research/shots-story13/', import.meta.url).pathname;
const [W, H] = (process.env.SIZE ?? '390x844').split('x').map(Number);
const tag = `${W}x${H}`;
const b = await launch();
const log = (...a) => console.log(...a);

// 1. A first-timer: Start → the prologue → the tutorial battle.
{
  const c = await context(b, { w: W, h: H, introsSeen: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => log('pageerror', e.message));
  await p.goto(URL);
  await ready(p);
  await p.waitForTimeout(1200);
  await p
    .locator('button', { hasText: /^start/i })
    .first()
    .tap();
  await p.waitForSelector('[data-testid="story"]', { timeout: 10000 });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}prologue-1-${tag}.png` });
  for (let i = 0; i < 3; i++) {
    await p.mouse.click(W / 2, H * 0.3);
    await p.waitForTimeout(400);
  }
  await p.screenshot({ path: `${OUT}prologue-4-${tag}.png` });
  await p.mouse.click(W / 2, H * 0.3);
  await p.waitForFunction(() => document.querySelector('#app')?.dataset.scene === 'battle');
  log('after prologue:', await p.evaluate(() => document.querySelector('#app')?.dataset.scene));
  await c.close();
}

// 2. A bark: play abilities on a seeded battle until a hero speaks.
{
  const c = await context(b, { w: W, h: H, introsSeen: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => log('pageerror', e.message));
  await p.goto(`${URL}?scene=battle&seed=1`);
  await ready(p);
  await p.waitForTimeout(2500);
  let said = null;
  for (let turn = 0; turn < 4 && !said; turn++) {
    const acts = await p.evaluate(() =>
      window.__sw.battle.legal().filter((a) => a.type === 'ability'),
    );
    for (const a of acts) {
      const ok = await p.evaluate((a) => {
        const bt = window.__sw.battle;
        if (!bt.legal().some((l) => JSON.stringify(l) === JSON.stringify(a))) return false;
        bt.dispatch(a);
        return true;
      }, a);
      if (!ok) continue;
      await p.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 15000 });
      await p.waitForTimeout(250);
      said = await p.evaluate(() => window.__sw.battle.bark());
      if (said) break;
    }
    if (!said) {
      const end = await p.evaluate(() =>
        window.__sw.battle.legal().find((a) => a.type === 'endTurn'),
      );
      if (!end) break;
      await p.evaluate((a) => window.__sw.battle.dispatch(a), end);
      await p.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 30000 });
      await p.waitForTimeout(250);
      said = await p.evaluate(() => window.__sw.battle.bark());
    }
  }
  log('bark:', said);
  await p.screenshot({ path: `${OUT}bark-${tag}.png` });
  await p.waitForTimeout(2600);
  log('bark after 2.6 s:', await p.evaluate(() => window.__sw.battle.bark()));
  await c.close();
}

// 3. Act-end and the ending, on the dev route.
for (const [id, done, name, taps] of [
  ['boss:rime-fens', 1, 'act-end', 3],
  ['eye', 3, 'eye', 3],
  ['ending', 4, 'ending-end', 4],
]) {
  const c = await context(b, { w: W, h: H, introsSeen: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => log('pageerror', e.message));
  await p.goto(`${URL}?scene=story&id=${encodeURIComponent(id)}&done=${done}`);
  await ready(p);
  await p.waitForSelector('[data-testid="story"]');
  await p.waitForTimeout(400);
  for (let i = 0; i < taps; i++) {
    await p.mouse.click(W / 2, H * 0.3);
    await p.waitForTimeout(400);
  }
  await p.waitForTimeout(500);
  if (id === 'ending') log('end card:', await p.locator('[data-testid="story-end"]').count());
  await p.screenshot({ path: `${OUT}${name}-${tag}.png` });
  await c.close();
}
await b.close();
