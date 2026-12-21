// look7: Stormlit + weather-in-the-air shots. SW_URL=http://localhost:5564/ node scripts/repro/look7-shots.mjs
import { context, launch, ready, URL } from './lib.mjs';

const OUT = new globalThis.URL('../../docs/research/shots-vibe7/look7/', import.meta.url).pathname;
const PREFIX = process.env.PREFIX ?? '';
const SIZES = (process.env.SIZES ?? '390x844,360x780,844x390')
  .split(',')
  .map((s) => s.split('x').map(Number));
const ALL = {
  title: '',
  rain: '?scene=maps&map=sandbox&hand=1&seed=1',
  gust: '?scene=maps&map=weir&hand=1&seed=1',
  frost: '?scene=maps&map=sandbox&hand=1&seed=6',
  squall: '?scene=maps&map=sandbox&hand=1&seed=5',
  fog: '?scene=maps&map=sandbox&hand=1&seed=2',
  calm: process.env.CALM ?? '',
  boss: '?scene=maps&map=mill-dam&hand=1&seed=2',
};
const want = (process.env.ONLY ?? Object.keys(ALL).join(',')).split(',');
const b = await launch({ headless: process.env.HEADED ? false : true });
for (const [w, h] of SIZES)
  for (const k of want) {
    if (k === 'calm' && !ALL.calm) continue;
    const c = await context(b, { w, h, introsSeen: true });
    const p = await c.newPage();
    p.on('pageerror', (e) => console.log('pageerror', k, e.message));
    await p.goto(`${URL}${ALL[k]}`);
    await ready(p);
    await p.waitForTimeout(Number(process.env.WAIT ?? 3000));
    const kind = await p.evaluate(
      () => window.__sw?.battle?.state().battle?.almanac?.current?.kind ?? '-',
    );
    await p.screenshot({ path: `${OUT}${PREFIX}${k}-${w}x${h}.jpg`, quality: 82 });
    console.log(k, `${w}x${h}`, kind);
    await c.close();
  }
await b.close();
