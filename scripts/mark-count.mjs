#!/usr/bin/env node
/**
 * Mark-count probe (marks17, visual panel 16: "about 30 meaningful marks on Wren's Bolt preview,
 * 3-4 per tile"). Opens each map as a lone battle at a 390x844 touch phone viewport and counts,
 * per tile and in total, the marks the board shows in its main states:
 *
 *  - calm: turn 1, nothing selected (the Drowned have not risen yet);
 *  - board: turn 2, nothing selected (the Drowned up, their threats shown);
 *  - preview: every ability target of every hero armed in turn (the busiest one is reported);
 *  - enemy: mid Drowned turn.
 *
 * A mark is one family of overlay meshes on a tile (Overlays.census: a threat tile's fill,
 * hatch, frame and ring are one mark; the attacker's line over it is another; faint, stepped-back
 * marks count apart), plus each DOM tag on the board (badges, chips, floor labels, health
 * plates), placed on its nearest tile. Units, houses and rocks are the board's objects: counted
 * apart, not as marks. Budget (wave 17): at most 2 marks per tile.
 *
 * Usage (with a dev server running, NODE_ENV=development so `?map=` and `__sw` are on):
 *   node scripts/mark-count.mjs [--url http://localhost:5173/] [--maps millrace,sluice] [--json out.json]
 *     [--shots dir] [--all]
 * Dev only; never contacts the hub (every non-local request is aborted).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};
const URL = arg('url', 'http://localhost:5173/');
const MAPS = arg('maps', 'millrace,sluice,reedbeds,mill-dam').split(',');
const JSON_OUT = arg('json', '');
const SHOTS = arg('shots', '');
const SEED = arg('seed', '7');
/** --all: print every preview, not only the busiest. */
const ALL = argv.includes('--all');
const ORIGIN = new globalThis.URL(URL).origin;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const args = ['--enable-unsafe-webgpu'];
if (process.platform === 'darwin') args.push('--use-angle=metal');
const browser = await chromium.launch({ headless: true, args });

async function openMap(map) {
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
  await page.goto(`${URL}?scene=battle&seed=${SEED}&map=${map}`);
  await page.waitForSelector('#app[data-ready="true"]', { state: 'attached', timeout: 30000 });
  await page.waitForFunction(() => window.__sw?.battle != null && window.__swMarks != null, null, {
    timeout: 30000,
  });
  await idle(page);
  await clearCards(page);
  return { ctx, page };
}

async function idle(page) {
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
  await page.waitForTimeout(400);
}

async function clearCards(page) {
  for (let i = 0; i < 6; i++) {
    const b = page.locator('.sw-intro button, .sw-icard button, button:has-text("OK")').first();
    if ((await b.count()) && (await b.isVisible())) {
      await b.tap().catch(() => {});
      await page.waitForTimeout(350);
    } else break;
  }
}

async function tapTile(page, x, y) {
  const p = await page.evaluate(([tx, ty]) => window.__sw.battle.screenOf(tx, ty), [x, y]);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(280);
}

/** Count the board now: overlay families and DOM tags per tile, plus the objects. */
async function count(page) {
  return page.evaluate(() => {
    const b = window.__sw.battle;
    const st = b.state().battle;
    const w = st.map?.w ?? st.w ?? 8;
    const h = st.map?.h ?? st.h ?? 8;
    const census = window.__swMarks.census(performance.now() / 1000);
    const tiles = {};
    const add = (k, f) => {
      if (!tiles[k]) tiles[k] = [];
      tiles[k].push(f);
    };
    for (const [k, fams] of Object.entries(census.tiles)) for (const f of fams) add(k, f);
    // DOM tags: nearest tile centre on screen.
    const centres = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) centres.push([x, y, b.screenOf(x, y)]);
    const near = (px, py) => {
      let best = null;
      let bd = Infinity;
      for (const [x, y, p] of centres) {
        const d = (p.x - px) ** 2 + (p.y - py) ** 2;
        if (d < bd) {
          bd = d;
          best = `${x},${y}`;
        }
      }
      return best;
    };
    const dom = [
      [
        '[data-testid="board-badges"] .sw-bdg',
        (el) => `tag:${el.dataset.badge ?? el.className.split('--')[1]}`,
      ],
      ['.sw-peek[data-on="true"]', () => 'chip:peek'],
      ['.sw-hp', () => 'plate'],
    ];
    let domN = 0;
    for (const [sel, name] of dom) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.hidden) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.15)
          continue;
        // marks17b: a plate floats over its unit's head (up-screen, often nearest the tile
        // behind); it belongs to the unit's own tile.
        const owner = el.dataset.unit ? st.units.find((u) => u.id === el.dataset.unit) : null;
        add(
          owner ? `${owner.x},${owner.y}` : near(r.x + r.width / 2, r.y + r.height / 2),
          name(el),
        );
        domN++;
      }
    }
    const objects =
      st.units.filter((u) => u.hp > 0).length +
      (st.tiles ?? st.map?.tiles ?? []).filter?.((t) => t === 'house' || t?.kind === 'house')
        .length;
    let total = 0;
    let max = 0;
    let maxAt = '';
    const over = [];
    for (const [k, v] of Object.entries(tiles)) {
      total += v.length;
      if (v.length > max) {
        max = v.length;
        maxAt = k;
      }
      if (v.length > 2) over.push(`${k}:${v.join('+')}`);
    }
    let faintN = 0;
    for (const v of Object.values(census.faint)) faintN += v.length;
    return { total, max, maxAt, over, faint: faintN, dom: domN, objects, tiles };
  });
}

const report = [];
const line = (map, state, c) => {
  report.push({ map, state, ...c });
  console.log(
    `${map.padEnd(9)} ${state.padEnd(22)} marks ${String(c.total).padStart(3)}  max/tile ${c.max} (${c.maxAt})  over2: ${c.over.length}  faint ${c.faint}  dom ${c.dom}`,
  );
  if (c.over.length) console.log(`          ${c.over.join('  ')}`);
};

for (const map of MAPS) {
  const { ctx, page } = await openMap(map);
  line(map, 'calm (turn 1)', await count(page));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${map}-calm.png` });
  // Turn 2: the Drowned rise. End turn straight through the probe (no confirm sheet).
  await page.evaluate(() => window.__sw.battle.dispatch({ type: 'endTurn' }));
  await page.waitForTimeout(1100);
  line(map, 'enemy turn', await count(page));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${map}-enemy.png` });
  await idle(page);
  await clearCards(page);
  line(map, 'board (turn 2)', await count(page));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${map}-board.png` });
  // Every hero's every ability target, armed in turn: keep the busiest select and preview.
  let worst = null;
  let worstSel = null;
  // Busiest: the most tiles over budget, then the fullest tile, then the most marks.
  const worse = (a, b) => {
    if (!b) return true;
    return (a.over.length - b.over.length || a.max - b.max || a.total - b.total) > 0;
  };
  for (const id of ['wren', 'osric', 'hesper']) {
    // marks17b: each hero from a fresh turn-2 board (Escape did not always drop the last
    // hero's aim, so later heroes' previews were never reached on some maps).
    if (id !== 'wren') {
      await page.goto(`${URL}?scene=battle&seed=${SEED}&map=${map}`);
      await page.waitForSelector('#app[data-ready="true"]', { state: 'attached', timeout: 30000 });
      await page.waitForFunction(() => window.__sw?.battle != null && window.__swMarks != null);
      await idle(page);
      await clearCards(page);
      await page.evaluate(() => window.__sw.battle.dispatch({ type: 'endTurn' }));
      await page.waitForTimeout(1100);
      await idle(page);
      await clearCards(page);
    }
    const at = await page.evaluate((h) => {
      const u = window.__sw.battle.state().battle.units.find((v) => v.id === h && v.hp > 0);
      return u ? { x: u.x, y: u.y } : null;
    }, id);
    if (!at) continue;
    const targets = await page.evaluate((h) => {
      const seen = new Set();
      return window.__sw.battle
        .legal()
        .filter((a) => a.type === 'ability' && a.unit === h)
        .map((a) => ({ x: a.x, y: a.y }))
        .filter((t) => {
          const k = `${t.x},${t.y}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
    }, id);
    if (!targets.length) continue;
    await tapTile(page, at.x, at.y);
    await clearCards(page);
    const sel = await count(page);
    if (worse(sel, worstSel?.c)) {
      worstSel = { c: sel, state: `select ${id}` };
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${map}-select.png` });
    }
    // chain18: the ability button is the kit card now (no `button.sw-abtn`): without it, a tap
    // on an empty target armed a move, so most "previews" were moves, never the ability's.
    const armed = await page.evaluate(() => window.__sw.battle.selection?.().ability ?? null);
    const btn = page.locator('button.sw-abtn, .sw-kit').first();
    if (
      armed === null &&
      (await btn.count()) &&
      (await btn.isVisible()) &&
      (await btn.isEnabled())
    ) {
      await btn.tap().catch(() => {});
      await page.waitForTimeout(250);
    }
    for (const t of targets) {
      await tapTile(page, t.x, t.y);
      const c = await count(page);
      const s = `preview ${id} ${t.x},${t.y}`;
      // A tap that armed nothing leaves the select state on screen: not a preview.
      if (JSON.stringify(c.tiles) === JSON.stringify(sel.tiles)) continue;
      if (ALL) line(map, s, c);
      if (worse(c, worst?.c)) {
        worst = { c, state: s };
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${map}-busiest.png` });
      }
    }
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(200);
  }
  if (worstSel) line(map, `busiest: ${worstSel.state}`, worstSel.c);
  if (worst) line(map, `busiest: ${worst.state}`, worst.c);
  await ctx.close();
}

await browser.close();
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(report, null, 1));
