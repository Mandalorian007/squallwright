// fx11: kit11 feel shots (hurl, lance): a preview frame, then the action filmed every ~40 ms.
// SW_URL=http://localhost:5612/ OUT=/path/ node scripts/repro/kit11-shots.mjs
import { chromium } from '@playwright/test';
import { context, ready, URL } from './lib.mjs';

// The Chromium this machine has (PW_CHROME overrides it).
const launch = (o) =>
  chromium.launch({
    headless: o.headless,
    executablePath:
      process.env.PW_CHROME ??
      `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1217/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
    args: [
      '--enable-unsafe-webgpu',
      '--use-angle=metal',
      '--autoplay-policy=user-gesture-required',
    ],
  });

const OUT = process.env.OUT ?? '/tmp/';
const G = 'gggggg.gggggg.gggggg.gggggg.gggggg.gggggg';
const ALL = {
  edge: {
    rows: G,
    units: 'osric:osric:0:2,B:beetle:1:2:3,wren:wren:0:5,Z:shellback:5:5',
    unit: 'osric',
    ab: 'gust',
    t: [1, 2],
  },
  carom: {
    rows: G,
    units: 'osric:osric:0:2,B:beetle:1:2:3,C:beetle:4:2:3,wren:wren:0:5,Z:shellback:5:5',
    unit: 'osric',
    ab: 'gust',
    t: [1, 2],
  },
  chasm: {
    rows: 'gggggg.gggggg.gggcgg.gggggg.gggggg.gggggg',
    units: 'osric:osric:0:2,B:beetle:1:2:3,wren:wren:0:5,Z:shellback:5:5',
    unit: 'osric',
    ab: 'gust',
    t: [1, 2],
  },
  lance: {
    rows: G,
    units:
      'hesper:hesper:0:2,B:beetle:1:2:3,C:beetle:2:2:3,D:spitter:4:2:3,wren:wren:0:5,Z:shellback:5:5',
    unit: 'hesper',
    ab: 'rime',
    t: [1, 2],
  },
  boss: {
    rows: G,
    units: 'hesper:hesper:0:1,X:dredger:2:1,wren:wren:0:5,Z:shellback:5:5',
    unit: 'hesper',
    ab: 'rime',
    t: [2, 1],
  },
};
const want = (process.env.ONLY ?? Object.keys(ALL).join(',')).split(',');
const b = await launch({ headless: !process.env.HEADED });
for (const k of want) {
  const s = ALL[k];
  const c = await context(b, { w: 390, h: 844, introsSeen: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('pageerror', k, e.message));
  p.on('console', (m) => m.type() === 'error' && console.log('console', k, m.text()));
  await p.goto(`${URL}?scene=battle&situation=1&rows=${s.rows}&units=${s.units}`);
  await ready(p);
  await p.waitForFunction(() => window.__sw?.battle != null);
  await p.waitForTimeout(2500);
  const legal = await p.evaluate(() => window.__sw.battle.legal());
  const a = legal.find(
    (x) =>
      x.type === 'ability' &&
      x.unit === s.unit &&
      x.ability === s.ab &&
      x.x === s.t[0] &&
      x.y === s.t[1],
  );
  if (!a) {
    console.log(
      k,
      'no legal action; abilities:',
      JSON.stringify(legal.filter((x) => x.type === 'ability' && x.unit === s.unit)),
    );
    await c.close();
    continue;
  }
  // The preview: arm the ability and tap the target, as a player would.
  const name = s.unit[0].toUpperCase() + s.unit.slice(1);
  await p.getByRole('button', { name: new RegExp(`^${name},`) }).tap();
  await p
    .locator('button.sw-abtn')
    .filter({ has: p.locator(`[data-icon]`) })
    .first()
    .waitFor();
  await p
    .locator(`button.sw-abtn[data-ability="${s.ab}"]`)
    .tap()
    .catch(async () => {
      await p.locator('button.sw-abtn').nth(0).tap();
    });
  await p.waitForTimeout(300);
  const at = await p.evaluate(([x, y]) => window.__sw.battle.screenOf(x, y), s.t);
  await p.touchscreen.tap(at.x, at.y);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}${k}-0preview.jpg`, quality: 80 });
  // The action, filmed.
  await p.evaluate((x) => window.__sw.battle.dispatch(x), a);
  const t0 = Date.now();
  // CLIP=ms: wait that long, then film the board's middle close up (a slam, a shatter).
  const clip = Number(process.env.CLIP ?? 0);
  if (clip) await p.waitForTimeout(clip);
  for (let i = 1; i <= (clip ? 12 : 36); i++) {
    await p.screenshot({
      path: `${OUT}${k}-${clip ? 'c' : ''}${String(i).padStart(2, '0')}.jpg`,
      quality: 70,
      scale: 'css',
      ...(clip ? { clip: { x: 0, y: 220, width: 390, height: 420 } } : {}),
    });
    if (Date.now() - t0 > 3200) break;
  }
  const beats = await p.evaluate(() => window.__sw.battle.beats());
  console.log(k, 'ok', JSON.stringify(beats));
  await c.close();
}
await b.close();
