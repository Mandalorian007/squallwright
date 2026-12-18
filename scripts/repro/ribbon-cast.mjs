// Screencast the Drowned-turn ribbon at 844x390 (harden5 P2.8). OUT=dir for frames. PRETAP=0 skips the first gesture.

import { writeFileSync } from 'node:fs';
import { context, endTurn, launch, ready, URL } from './lib.mjs';

const OUT = process.env.OUT ?? '/tmp';
const b = await launch({ headless: false });
const c = await context(b, { introsSeen: true, w: 844, h: 390 });
const p = await c.newPage();
await p.goto(`${URL}?scene=maps&map=${process.env.MAP ?? 'the-eye'}&hand=1`);
await ready(p);
await p.waitForTimeout(1500);
if (process.env.PRETAP !== '0') {
  await p.mouse.click(5, 380);
  await p.waitForTimeout(1200);
}
const cdp = await c.newCDPSession(p);
let n = 0;
const t0 = Date.now();
cdp.on('Page.screencastFrame', async (f) => {
  writeFileSync(
    `${OUT}/f${String(n++).padStart(3, '0')}-${Date.now() - t0}.jpg`,
    Buffer.from(f.data, 'base64'),
  );
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, everyNthFrame: 1 });
await p.waitForTimeout(200);
await endTurn(p);
await p.waitForTimeout(1600);
await cdp.send('Page.stopScreencast');
console.log('frames', n);
await b.close();
