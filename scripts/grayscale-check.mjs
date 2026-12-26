#!/usr/bin/env node
/**
 * Grayscale readability check (board13, research "three value bands"): screenshots a battle at a
 * 390x844 touch phone viewport in its main board states and writes a desaturated copy of each,
 * so the board's values can be judged without hue. Read the grey copies: the ground should sit
 * as one quiet mid-dark band, units as the brightest shapes, and only the telegraphs, targets
 * and selection should stand out beyond that.
 *
 * Usage (with a dev server running, NODE_ENV=development so `?scene=` and `__sw` are on):
 *   node scripts/grayscale-check.mjs [--url http://localhost:5173/] [--out dir] [--seed 7]
 *
 * Writes <out>/<state>.png and <out>/<state>-gray.png for: idle, selected (Wren), aim-bolt,
 * selected-osric, aim-gust, selected-hesper, aim-rime, enemy2/enemy3 (mid enemy turn), turn2/turn3.
 * `--map <id>` opens one map as a lone battle (e.g. `--map mill-dam`, the Dredger boss). Default out: docs/design/screens/local/gray
 * (git-ignored). Dev only; never contacts the hub (all non-local requests are aborted).
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};
const URL = arg('url', 'http://localhost:5173/');
const OUT = resolve(arg('out', 'docs/design/screens/local/gray'));
const SEED = arg('seed', '7');
// calm15: `--map <id>` opens that map as a lone battle (dev `?map=`), e.g. the boss map mill-dam.
const MAP = arg('map', '');
const ORIGIN = new globalThis.URL(URL).origin;
mkdirSync(OUT, { recursive: true });

const args = ['--enable-unsafe-webgpu'];
if (process.platform === 'darwin') args.push('--use-angle=metal');
const browser = await chromium.launch({ headless: true, args });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});
await ctx.route(
  (u) => u.origin !== ORIGIN && !/^(data|blob|about):/.test(u.protocol),
  (r) => r.abort(),
);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));

/** Desaturate a PNG in the page (Rec. 709 luma via canvas filter) and save it. */
async function gray(buf, path) {
  const b64 = buf.toString('base64');
  const out = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.filter = 'grayscale(1)';
    g.drawImage(img, 0, 0);
    return c.toDataURL('image/png').split(',')[1];
  }, b64);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(path, Buffer.from(out, 'base64'));
}

async function shot(name) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  const buf = await page.screenshot({ path: `${OUT}/${name}.png` });
  await gray(buf, `${OUT}/${name}-gray.png`);
  console.log('shot', name);
}

const probe = () => page.evaluate(() => window.__sw.battle != null);
async function idle() {
  await page.waitForFunction(() => window.__sw?.battle && !window.__sw.battle.busy());
  await page.waitForTimeout(300);
}
async function tapTile(x, y) {
  const p = await page.evaluate(([tx, ty]) => window.__sw.battle.screenOf(tx, ty), [x, y]);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(250);
}
async function heroAt(id) {
  return page.evaluate((h) => {
    const u = window.__sw.battle.state().battle.units.find((v) => v.id === h);
    return u ? { x: u.x, y: u.y } : null;
  }, id);
}
/** Close any intro card or tutorial strip that would cover the board. */
async function clearCards() {
  for (let i = 0; i < 6; i++) {
    const b = page.locator('.sw-intro button, .sw-icard button, button:has-text("OK")').first();
    if ((await b.count()) && (await b.isVisible())) {
      await b.tap().catch(() => {});
      await page.waitForTimeout(400);
    } else break;
  }
}

await page.goto(`${URL}?scene=battle&seed=${SEED}${MAP ? `&map=${MAP}` : ''}`);
await page.waitForSelector('#app[data-ready="true"]', { state: 'attached', timeout: 30000 });
await page.waitForFunction(() => window.__sw?.battle != null, null, { timeout: 30000 });
if (!(await probe())) throw new Error('no battle probe (is the dev server in development mode?)');
await idle();
await page.waitForFunction(() => window.__sw.battle.state().battle?.phase === 'player');
await clearCards();
await page.waitForTimeout(800);
await shot('idle');

const heroes = [
  ['wren', 'Bolt'],
  ['osric', 'Gust'],
  ['hesper', 'Rime'],
];
for (const [id, ability] of heroes) {
  const at = await heroAt(id);
  if (!at) continue;
  await tapTile(at.x, at.y);
  await clearCards();
  await shot(`selected-${id}`);
  const btn = page.locator('button.sw-abtn', { hasText: ability });
  // Selecting a hero may already arm its ability (the button is then hidden): aim either way.
  const shown = (await btn.count()) && (await btn.isVisible()) && (await btn.isEnabled());
  if (shown) await btn.tap();
  {
    if (shown) await shot(`aim-${ability.toLowerCase()}`);
    // Arm the first target with a Drowned on it: the preview (outcome chips, push marks).
    const foe = await page.evaluate((h) => {
      const b = window.__sw.battle;
      const st = b.state().battle;
      const acts = b.legal().filter((a) => a.type === 'ability' && a.unit === h);
      for (const a of acts) {
        const t = { x: a.x, y: a.y };
        if (st.units.some((u) => u.side === 'drowned' && u.x === t.x && u.y === t.y)) return t;
      }
      return null;
    }, id);
    if (foe) {
      await tapTile(foe.x, foe.y);
      await shot(`armed-${ability.toLowerCase()}`);
    }
  }
  // Drop the selection again: tap the same hero (toggles) or an empty edge.
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(250);
}

// A busy mid-battle state: end two turns (the Drowned act, new ones arrive), then look.
for (let t = 2; t <= 3; t++) {
  await page.keyboard.press('Escape').catch(() => {});
  // The probe skips the end-turn confirm sheet (it would cover the board).
  await page.evaluate(() => window.__sw.battle.dispatch({ type: 'endTurn' }));
  // calm15: one shot mid enemy turn (the Drowned moving, threats resolving).
  await page.waitForTimeout(1300);
  const buf = await page.screenshot({ path: `${OUT}/enemy${t}.png` });
  await gray(buf, `${OUT}/enemy${t}-gray.png`);
  console.log('shot', `enemy${t}`);
  await page
    .waitForFunction(
      () => {
        const b = window.__sw.battle;
        return !b.busy() && b.state().battle?.phase === 'player';
      },
      null,
      { timeout: 30000 },
    )
    .catch(() => {});
  await clearCards();
  await page.waitForTimeout(800);
  await shot(`turn${t}`);
}

await browser.close();
console.log(`wrote ${OUT}`);
