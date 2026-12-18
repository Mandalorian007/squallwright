// End-of-run celebration (not seen live): the Bay boss won -> run won screen, burst of shots, portrait + landscape.
import { context, launch, ready, shot, URL, watch } from './lib.mjs';

const b = await launch();
for (const [w, h] of [
  [390, 844],
  [844, 390],
]) {
  const c = await context(b, { w, h, introsSeen: true });
  const p = await c.newPage();
  const log = watch(p);
  await p.goto(`${URL}?scene=run&seed=1`);
  await ready(p);
  await p.waitForTimeout(500);
  await p.evaluate(() => window.__swRun.jump('won'));
  const t0 = Date.now();
  for (let i = 0; i < 6; i++) {
    await p.waitForTimeout(i === 0 ? 150 : 350);
    await shot(p, `90-celebrate-${w}x${h}-${i}`);
  }
  const screen = await p.evaluate(
    () => document.querySelector('[data-testid="run"]')?.dataset.screen,
  );
  console.log(
    `${w}x${h}`,
    screen,
    'canvases/confetti nodes:',
    await p.evaluate(
      () => document.querySelectorAll('[class*="confetti"], [class*="celebr"]').length,
    ),
    log.filter((l) => !l.includes('vertex')).join(' | '),
  );
  await c.close();
}
await b.close();
