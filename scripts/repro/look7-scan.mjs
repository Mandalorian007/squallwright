// look7: find map+seed pairs whose current Almanac card is each weather kind.
import { context, launch, ready, URL } from './lib.mjs';

const b = await launch();
const maps = (process.env.MAPS ?? 'sandbox,weir,needles,ice-road,mill-dam').split(',');
const found = {};
for (const m of maps)
  for (let s = 1; s <= Number(process.env.N ?? 6); s++) {
    const c = await context(b, { introsSeen: true });
    const p = await c.newPage();
    await p.goto(`${URL}?scene=maps&map=${m}&hand=1&seed=${s}`);
    await ready(p);
    await p.waitForTimeout(800);
    const k = await p.evaluate(() => {
      const a = window.__sw?.battle?.state().battle?.almanac;
      return a?.current?.kind ?? 'none';
    });
    console.log(m, s, k);
    found[k] ??= `${m}:${s}`;
    await c.close();
  }
console.log(JSON.stringify(found));
await b.close();
