// Shared harness for the harden lane's repro scripts (polish wave 5).
// Usage: node scripts/repro/<x>.mjs  (dev server on :5533)
import { chromium } from '@playwright/test';
export const URL = process.env.SW_URL ?? 'http://localhost:5533/';
export const SHOTS = new globalThis.URL(
  '../../docs/research/shots-polish5/harden/',
  import.meta.url,
).pathname;
const HUB = 'https://opulent-cat-636.convex.site';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
export const INTRO_KINDS = [
  'beetle',
  'spitter',
  'shellback',
  'siphon',
  'tidecaller',
  'dredger',
  'anchor',
  'singer',
  'maelstrom',
  'engine',
  'weather:rain',
  'weather:gust',
  'weather:frost',
  'weather:squall',
  'weather:fog',
  'weather:calm',
];

export async function launch(opts = {}) {
  const browser = await chromium.launch({
    headless: opts.headless ?? true,
    args: [
      '--enable-unsafe-webgpu',
      '--use-angle=metal',
      '--autoplay-policy=user-gesture-required',
    ],
  });
  return browser;
}
export async function context(
  browser,
  { w = 390, h = 844, introsSeen = false, touch = true } = {},
) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 2,
    hasTouch: touch,
    isMobile: touch,
  });
  await ctx.route(
    (u) => u.origin === HUB,
    (route) => {
      const req = route.request();
      const p = new globalThis.URL(req.url()).pathname;
      const json = (s, b) =>
        route.fulfill({
          status: s,
          headers: CORS,
          contentType: 'application/json',
          body: JSON.stringify(b),
        });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (p === '/v1/events') {
        const b = req.postDataJSON();
        return json(200, {
          results: (b?.events ?? []).map((e) => ({ event_id: e.event_id, status: 'accepted' })),
          grants: [],
        });
      }
      if (p === '/v1/me') return json(401, { error: 'unauthorized' });
      if (/pending$/.test(p)) return json(200, { grants: [] });
      return json(404, {});
    },
  );
  if (introsSeen)
    await ctx.addInitScript(
      (kinds) =>
        localStorage.setItem(
          'thunderclap:squallwright:intros',
          JSON.stringify({ v: 1, t: 0, d: { version: 1, seen: kinds } }),
        ),
      INTRO_KINDS,
    );
  return ctx;
}
export function watch(page, tag = '') {
  const log = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') log.push(`${tag}[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => log.push(`${tag}[pageerror] ${e.message}`));
  return log;
}
export async function ready(page) {
  await page.waitForSelector('#app[data-ready="true"]', { state: 'attached', timeout: 30000 });
}
export const shot = (page, name) => page.screenshot({ path: `${SHOTS}${name}.png` });
export const frames = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
export const scene = (page) => page.evaluate(() => document.querySelector('#app')?.dataset.scene);
export const btns = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent)
      .map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 30)),
  );
export const battle = (page, fn, arg) =>
  page.evaluate(
    ([f, a]) => {
      const b = window.__sw?.battle;
      if (!b) return 'nobattle';
      return new Function('b', 'arg', f)(b, a);
    },
    [fn, arg],
  );
/** Tap End turn, and its Confirm if it asks; resolves once the Drowned turn is playing. */
export async function endTurn(p) {
  const bt = p
    .locator('button', { hasText: /end turn|confirm/i })
    .filter({ visible: true })
    .first();
  await bt.tap();
  await p.waitForTimeout(150);
  if (!(await p.evaluate(() => window.__sw.battle.busy()))) {
    await p
      .locator('button', { hasText: /confirm|end turn/i })
      .filter({ visible: true })
      .first()
      .tap();
  }
}
