import { context, launch, ready } from './lib.mjs';

const URL = process.env.SW_URL ?? 'http://localhost:5413/';
const OUT = new globalThis.URL('../../docs/research/shots-story13/', import.meta.url).pathname;
const b = await launch();
const c = await context(b, { introsSeen: true });
const p = await c.newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`${URL}?scene=battle&seed=1`);
await ready(p);
await p.waitForTimeout(3000);
await p.screenshot({ path: `${OUT}base-battle.png` });
await b.close();
