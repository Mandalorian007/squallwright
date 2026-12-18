// Time the Hint tap: the frame it lands in and the dev "[sw:hint] suggestion took" warning.
import { context, launch, ready, URL } from './lib.mjs';

const b = await launch({ headless: false });
for (const id of (process.env.MAPS ?? 'the-eye,needles,black-ice,still-pool').split(',')) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  const warns = [];
  p.on('console', (m) => {
    if (/sw:hint/.test(m.text())) warns.push(m.text().match(/\d+/)[0]);
  });
  await p.goto(`${URL}?scene=maps&map=${id}&hand=1`);
  await ready(p);
  await p.waitForTimeout(1500);
  await p.mouse.click(5, 400);
  await p.waitForTimeout(1200);
  const maxes = [];
  for (let i = 0; i < 3; i++) {
    const recP = p.evaluate(
      () =>
        new Promise((res) => {
          const out = [];
          let last = performance.now();
          const t0 = last;
          const f = (t) => {
            out.push(t - last);
            last = t;
            if (t - t0 < 1200) requestAnimationFrame(f);
            else res(out);
          };
          requestAnimationFrame(f);
        }),
    );
    await p.waitForTimeout(100);
    await p.locator('button', { hasText: /hint/i }).filter({ visible: true }).first().tap();
    maxes.push(Math.max(...(await recP)).toFixed(0));
    await p.mouse.click(5, 400);
    await p.waitForTimeout(300);
  }
  console.log(`${id}: hint frame max ${maxes.join(',')} ms; warnings ${warns.join(',') || 'none'}`);
  await c.close();
}
await b.close();
