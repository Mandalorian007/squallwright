// hud7 (wave 7): every DOM screen at three phone sizes, for the Stormlit HUD skin.
// Usage: node scripts/repro/hud7-shots.mjs <out-subdir> [look] [only-regex]
// (dev server on SW_URL, default :5565)
import { mkdirSync } from 'node:fs';
import { context, launch, ready } from './lib.mjs';

const BASE = process.env.SW_URL ?? 'http://localhost:5565/';
const SUB = process.argv[2] ?? 'after';
const LOOK = process.argv[3] ?? 'a';
const ONLY = process.argv[4] ? new RegExp(process.argv[4]) : null;
const OUT = new URL(`../../docs/research/shots-vibe7/hud7/${SUB}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZES = [
  [390, 844],
  [360, 780],
  [844, 390],
];
const q = (s) => `${BASE}?${s}${LOOK ? `&look=${LOOK}` : ''}`;

const b = await launch();
async function page(w, h, introsSeen = true) {
  const c = await context(b, { w, h, introsSeen });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  return { c, p };
}
const snap = (p, name, w, h) =>
  p.screenshot({ path: `${OUT}${name}-${w}x${h}.jpg`, type: 'jpeg', quality: 72 });
const tapText = async (p, re) => {
  const l = p.locator('button', { hasText: re }).filter({ visible: true }).first();
  if (await l.count()) await l.click({ timeout: 3000 }).catch(() => {});
};

const jobs = {
  async title(w, h) {
    const { c, p } = await page(w, h);
    await p.goto(q(''));
    await ready(p);
    await p.waitForTimeout(2200);
    await snap(p, '01-title', w, h);
    await tapText(p, /how to play/i);
    await p.waitForTimeout(700);
    await snap(p, '02-howto', w, h);
    await c.close();
  },
  async nogpu(w, h) {
    const { c, p } = await page(w, h);
    await p.goto(q('nogpu'));
    await p.waitForTimeout(1200);
    await snap(p, '03-nogpu', w, h);
    await c.close();
  },
  async battle(w, h) {
    const { c, p } = await page(w, h, false);
    await p.goto(q('scene=battle&seed=3'));
    await ready(p);
    await p.waitForTimeout(3000);
    await snap(p, '04-intro-card', w, h);
    for (let i = 0; i < 6; i++) {
      const card = p
        .locator('.sw-intro button, .sw-icard button')
        .filter({ visible: true })
        .first();
      if (!(await card.count())) break;
      await card.click({ timeout: 2000 }).catch(() => {});
      await p.waitForTimeout(600);
    }
    await p.waitForTimeout(800);
    await snap(p, '05-battle', w, h);
    const hero = p.locator('.sw-wcard').filter({ visible: true }).first();
    if (await hero.count()) await hero.click({ timeout: 2000 }).catch(() => {});
    await p.waitForTimeout(600);
    await snap(p, '06-battle-hero', w, h);
    const ab = p.locator('.sw-abtn').filter({ visible: true }).first();
    if (await ab.count()) await ab.click({ timeout: 2000 }).catch(() => {});
    await p.waitForTimeout(600);
    await snap(p, '07-battle-aim', w, h);
    await p
      .locator('[aria-label="Pause"]')
      .first()
      .click({ timeout: 2000 })
      .catch(() => {});
    await p.waitForTimeout(700);
    await snap(p, '08-pause', w, h);
    await tapText(p, /how to play/i);
    await p.waitForTimeout(700);
    await snap(p, '09-pause-howto', w, h);
    await c.close();
  },
  async hud(w, h) {
    const { c, p } = await page(w, h);
    await p.goto(q('scene=hud'));
    await ready(p);
    await p.waitForTimeout(1500);
    await p.evaluate(() => window.__swHud.fire('preview'));
    await p.waitForTimeout(800);
    await snap(p, '10-hud-preview', w, h);
    await p.evaluate(() => window.__swHud.fire('banner'));
    await p.waitForTimeout(500);
    await snap(p, '11-hud-banner', w, h);
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.__swHud.fire('won'));
    await p.waitForTimeout(1800);
    await snap(p, '12-result-won', w, h);
    await c.close();
    const s = await page(w, h);
    await s.p.goto(q('scene=hud'));
    await ready(s.p);
    await s.p.waitForTimeout(1200);
    await s.p.evaluate(() => window.__swHud.fire('lost'));
    await s.p.waitForTimeout(1800);
    await snap(s.p, '13-result-lost', w, h);
    await s.c.close();
  },
  async run(w, h) {
    const names = ['chooseRegion', 'reward', 'bossReward', 'page', 'upgrade', 'bay', 'won', 'lost'];
    let i = 20;
    for (const n of names) {
      const { c, p } = await page(w, h);
      await p.goto(q('scene=run'));
      await ready(p);
      await p.waitForTimeout(600);
      await p.evaluate((x) => window.__swRun.jump(x), n);
      await p.waitForTimeout(1300);
      await snap(p, `${i++}-run-${n}`, w, h);
      await c.close();
    }
  },
};

for (const [name, fn] of Object.entries(jobs)) {
  if (ONLY && !ONLY.test(name)) continue;
  await Promise.all(
    SIZES.map(([w, h]) => fn(w, h).catch((e) => console.log(name, w, h, e.message.split('\n')[0]))),
  );
  console.log('done', name);
}
await b.close();
