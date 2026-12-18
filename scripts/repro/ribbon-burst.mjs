// Burst of shots of the Drowned-turn ribbon at 844x390, fresh landscape vs rotated mid-turn.
import { context, endTurn, launch, ready, shot, URL, watch } from './lib.mjs';

const b = await launch();
for (const mode of ['fresh', 'rotated']) {
  const c = await context(b, { introsSeen: true, ...(mode === 'fresh' ? { w: 844, h: 390 } : {}) });
  const p = await c.newPage();
  watch(p);
  await p.goto(URL);
  await ready(p);
  await p.getByRole('button', { name: /start/i }).first().tap();
  await p.waitForFunction(() => window.__sw?.battle && !window.__sw.battle.busy());
  await p.waitForTimeout(1000);
  await endTurn(p);
  if (mode === 'rotated') {
    await p.waitForTimeout(100);
    await p.setViewportSize({ width: 844, height: 390 });
  }
  for (let i = 0; i < 8; i++) {
    await p.waitForTimeout(120);
    await shot(p, `49-ribbon-${mode}-${i}`);
  }
  await c.close();
}
await b.close();
