#!/usr/bin/env node
// Smoke-test a deployed build (`pnpm smoke:live [url] [--expect <commit>] [--headless] [--out <dir>]`).
// --expect fails unless the page's version (`#app[data-version]`, `<version>+<commit>`) is that
// commit, so a release can tell the new build from a stale one. Read-only: it
// loads the site like a first-time player and never writes to it. Defaults to the Pages URL.
//
// One fresh browser profile, Chromium with WebGPU (headed by default, as WebGPU on this machine is
// most honest headed). First visit, online:
//   - the page boots to the title (`#app[data-scene="title"]`), WebGPU is real (an adapter, no
//     unsupported screen), the heading shows and the two bundled font faces are in use;
//   - every same-origin request stays under the base path (GitHub Pages serves /squallwright/);
//   - the manifest parses, its start_url and scope sit under the base, every icon it names and
//     the apple-touch PNG load as images;
//   - the service worker's scope is the base path and it activates;
//   - Start reaches a battle (straight in for a first-timer; by the region map and Set out once
//     the tutorial is done), and the battle paints for a moment.
// Second visit, offline (the worker serves everything): reload, then a new tab, each boots to the
// title; Start reaches a battle again.
// Throughout: no console error, no page error, no response of 400 or more, no failed request and
// no request off the site's own origin (offline, the worker's own network try for the page is
// expected to fail and is not counted: see expectedOfflineFailure), with one exception: the Stormwatch hub's origin
// (`STORMWATCH_HUB_URL` in src/stormwatch/config.ts, D-006, D-029), which the game may reach
// while Stormwatch is on. The smoke answers that origin with a local stub (it accepts events,
// knows no session, has nothing pending), so it never sends anything to the live hub and stays
// read-only; it reports how many hub requests the page made.
//
// Screenshots go to docs/design/screens/local/ship/ (git-ignored) unless --out says otherwise.
// Exit 0 when every check passed, 1 otherwise; every finding is printed.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PAGES_URL = 'https://mandalorian007.github.io/squallwright/';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** `argv` (after the script) to options. */
export function parseArgs(argv) {
  const opts = {
    url: PAGES_URL,
    headless: false,
    out: join(root, 'docs/design/screens/local/ship'),
    expect: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--headless') opts.headless = true;
    else if (a === '--out') opts.out = resolve(argv[++i] ?? opts.out);
    else if (a === '--expect') opts.expect = argv[++i] ?? null;
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.url = a;
  }
  const u = new URL(opts.url);
  if (!u.pathname.endsWith('/')) u.pathname += '/';
  u.search = '';
  u.hash = '';
  opts.url = u.href;
  return opts;
}

/** The committed Stormwatch hub origin (src/stormwatch/config.ts), or null while it is off. */
export function hubOrigin(source = readFileSync(join(root, 'src/stormwatch/config.ts'), 'utf8')) {
  const m = source.match(
    /export const STORMWATCH_HUB_URL: string \| null =\s*(null|'[^']*'|"[^"]*");/,
  );
  if (!m || m[1] === 'null') return null;
  return new URL(m[1].slice(1, -1)).origin;
}

/**
 * Same origin and under the base path, or a scheme that never leaves the page. The Stormwatch
 * hub's origin (`hub`, when on) is its own place: allowed, and stubbed by the smoke.
 * @param {string} url
 * @param {string} base
 * @param {string | null} [hub]
 */
export function placeOf(url, base, hub = null) {
  const u = new URL(url);
  if (['data:', 'blob:', 'about:', 'chrome-extension:'].includes(u.protocol)) return 'local';
  if (hub && u.origin === hub) return 'hub';
  const b = new URL(base);
  if (u.origin !== b.origin) return 'foreign';
  return u.pathname.startsWith(b.pathname) ? 'base' : 'outside-base';
}

/**
 * The one failed request the offline phase expects: the offline worker's own network-first try
 * for the page. On a navigation the worker (src/game/offline/sw.ts, `page`) asks the network
 * first and, when that fails, answers from this build's cached index.html. Offline, that inner
 * fetch fails with ERR_INTERNET_DISCONNECTED, and Playwright reports it as a failed request of
 * the worker (`request.serviceWorker()` set, no frame) even though the page's own navigation is
 * served from the cache and succeeds (the offline steps check the page boots to the title,
 * controlled by the worker). Only that exact request is expected: offline phase, made by the
 * worker, the disconnected error, and the URL the page navigates to (the base or its
 * index.html). Any failure of the page itself, of another file, or with another error still
 * counts.
 * @param {{ phase: string, fromWorker: boolean, errorText: string | undefined, url: string, base: string }} r
 */
export function expectedOfflineFailure({ phase, fromWorker, errorText, url, base }) {
  if (phase !== 'offline' || !fromWorker) return false;
  if (errorText !== 'net::ERR_INTERNET_DISCONNECTED') return false;
  const u = new URL(url);
  const clean = u.origin + u.pathname;
  return clean === base || clean === new URL('index.html', base).href;
}

/** `0.0.1+9bec7a2` is commit `9bec7a2` (or any longer or shorter prefix of the same hash). */
export function versionIs(version, commit) {
  const sha = String(version ?? '').split('+')[1] ?? '';
  const want = commit.trim().toLowerCase();
  return sha.length >= 7 && want.length >= 7 && (sha.startsWith(want) || want.startsWith(sha));
}

function webgpuArgs() {
  const args = ['--enable-unsafe-webgpu'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  if (process.platform === 'linux') {
    args.push(
      '--use-angle=swiftshader',
      '--enable-features=Vulkan',
      '--use-webgpu-adapter=swiftshader',
    );
  }
  return args;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { chromium } = await import('@playwright/test');
  const base = opts.url;
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const notes = [];
  const fail = (what) => problems.push(what);
  const pass = (what) => notes.push(`ok  ${what}`);
  mkdirSync(opts.out, { recursive: true });
  let phase = 'online';

  const browser = await chromium.launch({ headless: opts.headless, args: webgpuArgs() });
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2,
    hasTouch: true,
    serviceWorkers: 'allow',
  });
  const seen = new Set();
  // Stormwatch on: answer the hub's origin locally, so the smoke never writes to the live hub.
  const hub = hubOrigin();
  const hubHeard = [];
  if (hub) {
    const cors = {
      'access-control-allow-origin': new URL(base).origin,
      'access-control-allow-headers': 'authorization, content-type, x-player-key',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    };
    await context.route(
      (url) => url.origin === hub,
      (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        hubHeard.push(`${req.method()} ${path}`);
        const json = (status, body) =>
          route.fulfill({
            status,
            headers: cors,
            contentType: 'application/json',
            body: JSON.stringify(body),
          });
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (path === '/v1/events') {
          let events = [];
          try {
            events = req.postDataJSON()?.events ?? [];
          } catch {
            // An unreadable body is answered like an empty batch.
          }
          // The real hub's shape (engine EventResult): one { event_id, status } per event. The
          // client matches results by id; an unmatched event stays queued and is re-sent.
          const results = events.map((e) => ({ event_id: e?.event_id, status: 'accepted' }));
          return json(200, { results, grants: [] });
        }
        if (/^\/v1\/players\/[^/]+\/pending$/.test(path)) return json(200, { grants: [] });
        if (path === '/v1/me') return json(401, { error: 'bad_session' });
        return json(404, { error: 'not_found' });
      },
    );
  }
  context.on('request', (req) => {
    const where = placeOf(req.url(), base, hub);
    if (where === 'foreign') fail(`[${phase}] request off the site's origin: ${req.url()}`);
    if (where === 'outside-base') fail(`[${phase}] request outside the base path: ${req.url()}`);
    if (req.method() !== 'GET' && where !== 'local' && where !== 'hub') {
      fail(`[${phase}] a ${req.method()} request (the smoke is read-only): ${req.url()}`);
    }
    seen.add(req.url());
  });
  context.on('response', (res) => {
    // The hub's answers come from the stub above (a 401 for /v1/me is its "no session").
    if (res.status() >= 400 && placeOf(res.url(), base, hub) !== 'hub') {
      fail(`[${phase}] HTTP ${res.status()}: ${res.url()}`);
    }
  });
  let workerPageTries = 0;
  context.on('requestfailed', (req) => {
    const errorText = req.failure()?.errorText;
    const fromWorker = req.serviceWorker() !== null;
    if (expectedOfflineFailure({ phase, fromWorker, errorText, url: req.url(), base })) {
      workerPageTries++;
      return;
    }
    fail(`[${phase}] request failed (${errorText}): ${req.url()}`);
  });
  const watch = (page) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') fail(`[${phase}] console error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => fail(`[${phase}] page error: ${err.message}`));
  };
  context.on('page', watch);

  const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
  const scene = (page) => page.evaluate(() => document.getElementById('app')?.dataset.scene);
  const shot = async (page, name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(opts.out, `live-${name}.png`) });
  };
  /** Run a step; a throw becomes a finding and the rest of the phase is skipped. */
  const step = async (what, fn) => {
    try {
      const r = await fn();
      pass(what);
      return r;
    } catch (err) {
      fail(`[${phase}] ${what}: ${String(err?.message ?? err).split('\n')[0]}`);
      throw err;
    }
  };

  const toTitle = async (page) => {
    await page.waitForSelector('#app[data-ready="true"]', { state: 'attached', timeout: 30_000 });
    const s = await scene(page);
    if (s !== 'title') throw new Error(`booted to scene "${s}", not the title`);
    await page.getByRole('heading', { name: 'Squallwright' }).waitFor({ timeout: 10_000 });
  };
  const toBattle = async (page, tag) => {
    await page.getByRole('button', { name: /^(Start|New run)$/ }).click();
    // A first-timer's Start opens the first battle itself; the region map comes once the tutorial
    // has been played. New run over a saved run asks first.
    // difficulty20: the first new run after a played run asks the level once; keep Squall.
    const next =
      '#app[data-scene="run"], #app[data-scene="battle"], #app[data-scene="story"], [data-testid="difficulty-picker"]';
    await page.waitForSelector(`${next}, [data-testid="new-run-confirm"]`, {
      state: 'attached',
      timeout: 15_000,
    });
    if ((await tid(page, 'new-run-confirm').count()) > 0) {
      await tid(page, 'new-run-confirm').click();
      await page.waitForSelector(next, { state: 'attached', timeout: 15_000 });
    }
    if ((await tid(page, 'difficulty-picker').count()) > 0) {
      await tid(page, 'difficulty-squall').click();
      await page.waitForSelector(
        '#app[data-scene="run"], #app[data-scene="battle"], #app[data-scene="story"]',
        { state: 'attached', timeout: 15_000 },
      );
    }
    // story13: a fresh save's first battle opens with the prologue (once per save): skip it.
    if ((await scene(page)) === 'story') {
      await shot(page, `${tag}-prologue`);
      await tid(page, 'story-skip').click();
      await page.waitForSelector('#app[data-scene="run"], #app[data-scene="battle"]', {
        state: 'attached',
        timeout: 15_000,
      });
    }
    let strip = null;
    if ((await scene(page)) === 'run') {
      await tid(page, 'run').waitFor({ timeout: 10_000 });
      strip = (await tid(page, 'run-strip').innerText()).replace(/\s+/g, ' ').trim();
      await shot(page, `${tag}-regions`);
      await tid(page, 'run-set-out').click();
    }
    await page.waitForSelector('#app[data-scene="battle"]', { state: 'attached', timeout: 20_000 });
    // Let it paint for a while: a shader or pipeline error shows up in the console here.
    await page.waitForTimeout(2500);
    await shot(page, `${tag}-battle`);
    return strip;
  };

  const page = await context.newPage();
  try {
    phase = 'online';
    await step('first visit boots to the title', async () => {
      await page.goto(base, { waitUntil: 'load' });
      await toTitle(page);
    });
    await shot(page, 'online-title');
    await step('WebGPU is real (an adapter, no unsupported screen)', async () => {
      const ok = await page.evaluate(async () => {
        const gpu = /** @type {any} */ (navigator).gpu;
        return !!gpu && !!(await gpu.requestAdapter());
      });
      if (!ok) throw new Error('no WebGPU adapter in this browser');
    });
    await step('the bundled fonts are in use', async () => {
      await page.evaluate(() => document.fonts.ready);
      const faces = await page.evaluate(() => ({
        display: document.fonts.check("900 48px 'Big Shoulders Display'"),
        sans: document.fonts.check("400 16px 'Instrument Sans'"),
      }));
      if (!faces.display || !faces.sans) throw new Error(`faces loaded: ${JSON.stringify(faces)}`);
      const woff = [...seen].filter((u) => u.endsWith('.woff2'));
      if (woff.length === 0) throw new Error('no .woff2 requested from the site');
    });
    await step('manifest, its icons and the apple-touch PNG load under the base', async () => {
      const links = await page.evaluate(() => ({
        manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? null,
        touch: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') ?? null,
      }));
      if (!links.manifest) throw new Error('no <link rel="manifest">');
      if (!links.touch) throw new Error('no <link rel="apple-touch-icon">');
      const manifestUrl = new URL(links.manifest, base).href;
      const res = await context.request.get(manifestUrl);
      if (!res.ok()) throw new Error(`manifest HTTP ${res.status()}`);
      const m = await res.json();
      for (const key of ['start_url', 'scope']) {
        if (m[key] === undefined) throw new Error(`manifest has no ${key}`);
        const at = new URL(m[key], manifestUrl).href;
        if (placeOf(at, base) !== 'base') throw new Error(`manifest ${key} ${at} is off the base`);
      }
      const icons = [...(m.icons ?? []).map((i) => i.src), links.touch];
      if (icons.length < 2) throw new Error('the manifest names no icons');
      for (const src of icons) {
        const at = new URL(src, src === links.touch ? base : manifestUrl).href;
        if (at.startsWith('data:')) continue;
        if (placeOf(at, base) !== 'base') throw new Error(`icon ${at} is off the base`);
        const r = await context.request.get(at);
        const type = r.headers()['content-type'] ?? '';
        if (!r.ok() || !type.startsWith('image/')) {
          throw new Error(`icon ${at}: HTTP ${r.status()} ${type}`);
        }
      }
    });
    const scope = await step('the service worker activates with the base as its scope', () =>
      page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        const sw = reg.active;
        if (sw && sw.state !== 'activated') {
          await new Promise((done) =>
            sw.addEventListener('statechange', () => sw.state === 'activated' && done(null)),
          );
        }
        return reg.scope;
      }),
    );
    if (scope !== base) fail(`[online] service worker scope ${scope}, not ${base}`);
    const strip = await step('Start reaches a battle', () => toBattle(page, 'online'));
    notes.push(
      strip === null ? '    first battle opened from the title' : `    region map: "${strip}"`,
    );
    const version = await page.evaluate(
      () => document.getElementById('app')?.dataset.version ?? null,
    );
    notes.push(`    version: ${version}`);
    if (opts.expect && !versionIs(version, opts.expect)) {
      fail(`[online] the site runs ${version}, not commit ${opts.expect} (Pages not updated yet?)`);
    }

    phase = 'offline';
    await context.setOffline(true);
    await step('second visit offline: reload boots to the title from the worker', async () => {
      await page.goto(base, { waitUntil: 'load' });
      await toTitle(page);
      const controlled = await page.evaluate(() => navigator.serviceWorker.controller !== null);
      if (!controlled) throw new Error('the page is not controlled by the worker');
    });
    await shot(page, 'offline-title');
    await step('offline: Start still reaches a battle', () => toBattle(page, 'offline'));
    await step('offline: a new tab boots to the title', async () => {
      const second = await context.newPage();
      await second.goto(base, { waitUntil: 'load' });
      await toTitle(second);
      await second.close();
    });
  } catch {
    // The step that threw is already a finding; the rest of the run is skipped.
  } finally {
    await context.setOffline(false).catch(() => {});
    await browser.close();
  }

  if (workerPageTries > 0) {
    notes.push(
      `ok  offline: the worker's network-first try for the page failed ${workerPageTries} time(s), as expected; the page came from its cache`,
    );
  }
  notes.push(
    hub
      ? `ok  Stormwatch on: ${hubHeard.length} hub request(s), all answered by the local stub (${hub} never reached)${hubHeard.length ? `: ${[...new Set(hubHeard)].join(', ')}` : ''}`
      : 'ok  Stormwatch off: no hub origin',
  );
  console.log(`smoke:live ${base}`);
  for (const n of notes) console.log(`  ${n}`);
  console.log(`  screenshots: ${opts.out}`);
  if (problems.length > 0) {
    console.error(`smoke:live: ${problems.length} problem(s)`);
    for (const p of [...new Set(problems)]) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log('smoke:live: ok');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`smoke:live: ${err?.stack ?? err}`);
    process.exit(1);
  });
}
