// hurl12: Gust hurl / lance feel, screencast at the render rate (~16-60 ms a frame): the preview,
// then every frame of the action. SW_URL=http://localhost:5622/ OUT=/dir/ ONLY=edge1,hurl3 node …
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { context, ready, URL } from './lib.mjs';

const OUT = process.env.OUT ?? '/tmp/';
const G = 'gggggg.gggggg.gggggg.gggggg.gggggg.gggggg';
const W = 'wren:wren:0:5,Z:shellback:5:5';
const ALL = {
  // A 1-tile hurl into the storm wall (the old one-frame flight).
  edge1: { units: `osric:osric:3:2,B:beetle:4:2:3,${W}`, unit: 'osric', ab: 'gust', t: [4, 2] },
  // A 3-tile hurl into the wall.
  hurl3: { units: `osric:osric:1:2,B:beetle:2:2:3,${W}`, unit: 'osric', ab: 'gust', t: [2, 2] },
  carom: {
    units: `osric:osric:0:2,B:beetle:1:2:3,C:beetle:4:2:3,${W}`,
    unit: 'osric',
    ab: 'gust',
    t: [1, 2],
  },
  // Friendly fire: Wren against the wall, slammed where she stands.
  ally: {
    units: 'osric:osric:1:2,wren:wren:0:2,B:beetle:3:4:3,Z:shellback:5:5',
    unit: 'osric',
    ab: 'gust',
    t: [0, 2],
  },
  lance: {
    units: `hesper:hesper:0:2,B:beetle:1:2:3,C:beetle:2:2:3,D:spitter:4:2:3,${W}`,
    unit: 'hesper',
    ab: 'rime',
    t: [1, 2],
  },
  bolt: {
    units: 'wren:wren:0:2,B:beetle:2:2:3,osric:osric:0:5,Z:shellback:5:5',
    unit: 'wren',
    ab: 'bolt',
    t: [2, 2],
  },
};
const want = (process.env.ONLY ?? Object.keys(ALL).join(',')).split(',');
const b = await chromium.launch({
  headless: true,
  executablePath: process.env.PW_CHROME,
  args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--autoplay-policy=user-gesture-required'],
});
for (const k of want) {
  const s = ALL[k];
  const dir = `${OUT}${k}/`;
  mkdirSync(dir, { recursive: true });
  const c = await context(b, { w: 390, h: 844, introsSeen: true });
  const p = await c.newPage();
  // STEP=ms: a stepped page clock (rAF and timers), one screenshot every STEP ms of game time.
  // (CSS/Web Animations words keep real time; the board, units and fx are exact.)
  const STEP = Number(process.env.STEP ?? 0);
  if (STEP) await p.clock.install();
  p.on('pageerror', (e) => console.log('pageerror', k, e.message));
  await p.goto(`${URL}?scene=battle&situation=1&rows=${s.rows ?? G}&units=${s.units}`);
  await ready(p);
  await p.waitForFunction(() => window.__sw?.battle != null);
  await p.waitForTimeout(2500);
  const legal = await p.evaluate(() => window.__sw.battle.legal());
  const a = legal.find(
    (x) =>
      x.type === 'ability' &&
      x.unit === s.unit &&
      (s.ab === null || x.ability === s.ab) &&
      x.x === s.t[0] &&
      x.y === s.t[1],
  );
  if (!a) {
    console.log(k, 'no legal action', JSON.stringify(legal.filter((x) => x.unit === s.unit)));
    await c.close();
    continue;
  }
  const name = s.unit[0].toUpperCase() + s.unit.slice(1);
  await p.getByRole('button', { name: new RegExp(`^${name},`) }).tap();
  await p.waitForTimeout(300);
  if (s.ab)
    await p
      .locator(`button.sw-abtn[data-ability="${s.ab}"]`)
      .tap()
      .catch(() => {});
  else await p.locator('button.sw-abtn').nth(0).tap();
  await p.waitForTimeout(300);
  const at = await p.evaluate(([x, y]) => window.__sw.battle.screenOf(x, y), s.t);
  await p.touchscreen.tap(at.x, at.y);
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${dir}0preview.png` });
  if (STEP) {
    const now = await p.evaluate(() => Date.now());
    await p.clock.pauseAt(now + 20);
    await p.evaluate((x) => window.__sw.battle.dispatch(x), a);
    for (let i = 0, t = 0; t <= 2200; i++, t += STEP) {
      await p.clock.runFor(STEP);
      await p.screenshot({ path: `${dir}s${String(i).padStart(3, '0')}-${t}.jpg`, quality: 75 });
    }
    console.log(k, 'stepped', JSON.stringify(await p.evaluate(() => window.__sw.battle.beats())));
    await c.close();
    continue;
  }
  const cdp = await c.newCDPSession(p);
  let n = 0;
  let t0 = 0;
  cdp.on('Page.screencastFrame', async (f) => {
    const ms = Math.round(f.metadata.timestamp * 1000);
    if (!t0) t0 = ms;
    writeFileSync(
      `${dir}f${String(n++).padStart(3, '0')}-${ms - t0}.jpg`,
      Buffer.from(f.data, 'base64'),
    );
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 });
  await p.waitForTimeout(150);
  await p.evaluate((x) => window.__sw.battle.dispatch(x), a);
  await p.waitForTimeout(2600);
  await cdp.send('Page.stopScreencast');
  const beats = await p.evaluate(() => window.__sw.battle.beats());
  console.log(k, 'frames', n, JSON.stringify(beats));
  await c.close();
}
await b.close();
