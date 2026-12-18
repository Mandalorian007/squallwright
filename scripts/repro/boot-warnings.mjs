// Boot a few maps and the title; print every console warning/error (harden5 P2.7).
import { context, launch, ready, URL, watch } from './lib.mjs';

const b = await launch({ headless: false });
for (const q of ['', '?scene=maps&map=the-eye&hand=1', '?scene=maps&map=needles&hand=1']) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  const log = watch(p);
  await p.goto(URL + q);
  await ready(p);
  await p.waitForTimeout(2500);
  console.log(`${q || 'title'}: ${log.length ? log.join(' | ').slice(0, 500) : 'no warnings'}`);
  await c.close();
}
await b.close();
