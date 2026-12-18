import { btns, context, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const b = await launch();
const c = await context(b);
const p = await c.newPage();
const log = watch(p);
await p.goto(URL);
await ready(p);
await p.waitForTimeout(1500);
console.log(await scene(p), await btns(p));
await shot(p, '00-title');
console.log(await p.evaluate(() => Object.keys(localStorage)));
console.log(log.join('\n'));
await b.close();
