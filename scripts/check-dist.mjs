#!/usr/bin/env node
// What the production build must and must not contain. Run at the end of `pnpm build` (and by
// hand: `pnpm check:dist`), against dist/.
//
// Must not: any dev-only code. Dev routes (`?scene=`, `?seed=`, `?situation=`, `?nogpu`,
// `?bot=`, `?speed=`), the dev scenes (src/scenes/dev/*.ts, whatever lanes add there) and the dev
// handle (`window.__sw`) all sit behind `import.meta.env.DEV`, so the bundler drops them. A
// marker found here means some code reads a dev route or sets a dev handle outside that guard.
//
// Must: load from any sub-path. GitHub Pages serves the game at /squallwright/, so index.html may
// not point at a root-absolute address (`src="/…"`, `href="/…"`): every URL is relative
// (base: './', D-001).
//
// Must: the app version (`__APP_VERSION__`, vite.config.ts) is baked in, no placeholder of a
// build-time global is left unreplaced, and nothing is fetched from the network at runtime
// (fonts included: they are bundled).
//
// Must not: any address off the game's own origin (CLAUDE.md rule 6: no runtime network calls).
// The one exception is Stormwatch (D-006): when `STORMWATCH_HUB_URL` in
// src/stormwatch/config.ts is set, that one https origin is allowed (and must be in
// the bundle), and the last line says so. While it is null the bundle holds no hub address.
//
// Must: play offline once loaded (src/game/offline/, the offline lane). dist/sw.js exists, its
// precache list (the `const SW_CONFIG = {...};` line) names exactly the other files in dist/,
// all relative, and its cache name is this game's. The worker never reaches off the game's
// origin: no address (the check above), no importScripts, and its fetch handler keeps the
// same-origin guard. index.html's apple-touch-icon is the rasterized PNG, and it is in dist/.
//
// Exit 1 and print every problem as `file: what`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, process.argv[2] ?? 'dist');
const devScenesDir = join(root, 'src', 'scenes', 'dev');

/** Dev-only things, by what they leave in a bundle. `__swOverflows` is in every build (e2e). */
const FORBIDDEN_TEXT = [
  [/__sw(?!Overflows\b)\w*/g, 'a dev handle on window'],
  [
    /\.(?:get|has)\(\s*["'`](?:scene|nogpu|bot|seed|speed|situation)["'`]\s*\)/g,
    'a dev route query read',
  ],
  [/scenes\/dev\//g, 'a dev scene path'],
  [/__APP_(?:VERSION|COMMIT)__/g, 'a build-time global left unreplaced'],
  [/fonts\.(?:googleapis|gstatic)\.com/g, 'a font fetched from the network'],
  [/\bsw_hub\b/g, 'the dev-only Stormwatch hub override'],
  // The local fake hub (src/stormwatch/fake.ts, `?sw=fake`) is dev-only: none of its flags,
  // its stored state or its default name may ship.
  [
    /\bsw_(?:linked|pending|name|fail|ended|unlink_fail)\b|sw-fake|\bStormchaser\b/g,
    'the dev-only fake Stormwatch hub',
  ],
  // The shipped game reads no query at all: every route (`?scene=title-art`, `?bot=1`, `?seed=`,
  // `?situation=`, a dev scene's own `?keep`/`?fixture`) is dev-only, whatever form reads it.
  [/\blocation\.search\b|\bURLSearchParams\b/g, 'a page query read (every route is dev-only)'],
  [/["'`]dev:[a-z][\w-]*["'`]/g, 'a dev scene name (src/scenes/dev/)'],
];

/**
 * The engine's own Stormwatch client reads no page query, but builds the hub sign-in query and
 * reads the sign-in's `#sw_session` / `#sw_error` hash with URLSearchParams. It is in the bundle
 * only while Stormwatch is on (`__SW_ON__`, vite.config.ts); then these exact uses are masked
 * before the query check, and any other still fails. Off, nothing is masked: the client and every
 * trace of it (`sw_session`, `/v1/events`) must be gone.
 */
const ENGINE_HUB_PARAMS = [
  /\bnew URLSearchParams\(\{game_id:/g,
  /([\w$]+)=new URLSearchParams\([\w$]+\),[\w$]+=\1\.get\(`sw_session`\)/g,
];

/** Absolute addresses in the bundle. XML namespaces are names, never fetched. */
// The game's own Pages origin, allowed only in index.html: share-card tags need an absolute URL
// and nothing fetches it at run time.
const SITE = 'https://mandalorian007.github.io';
const ADDRESS = /\b(?:https?|wss?):\/\/[A-Za-z0-9.-]+(?::\d+)?/g;
const NAMESPACES = new Set(['http://www.w3.org']);
// The bundled packages' licence texts (src/content/licences.json, shown verbatim on the About
// screen, which may not edit them) name their projects' sites. Words on a page, never fetched:
// exactly the addresses in those texts are allowed, and any other address still fails.
const LICENCE_ADDRESSES = new Set(
  JSON.parse(readFileSync(join(root, 'src', 'content', 'licences.json'), 'utf8')).flatMap(
    (l) => l.text.match(ADDRESS) ?? [],
  ),
);
/** `src="/x"` or `href="/x"` (not `//host`): resolves against the domain root, not the game's. */
const ROOT_ABSOLUTE = /\b(?:src|href)\s*=\s*["']\/(?!\/)[^"']*["']/g;

/** The hub in the committed config: `null`, or the URL string. Anything else is a problem. */
function readHubUrl() {
  const file = join(root, 'src/stormwatch/config.ts');
  const m = readFileSync(file, 'utf8').match(
    /export const STORMWATCH_HUB_URL: string \| null =\s*(null|'[^']*'|"[^"]*");/,
  );
  if (!m) return { problem: 'STORMWATCH_HUB_URL must be null or one string literal' };
  if (m[1] === 'null') return { url: null, origin: null };
  const url = m[1].slice(1, -1);
  let origin = null;
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' && !u.username && !u.password) origin = u.origin;
  } catch {
    // Not a URL: reported below.
  }
  return origin
    ? { url, origin }
    : { problem: `STORMWATCH_HUB_URL must be an https:// address, not ${m[1]}` };
}

/** The dev scenes by file name: none of them may become a chunk of the build. */
const devScenes = existsSync(devScenesDir)
  ? readdirSync(devScenesDir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .map((f) => basename(f, '.ts'))
  : [];
const TEXT_FILE = /\.(?:js|mjs|css|html|json|map|txt|svg)$/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

/** The offline worker and its precache list against what is really in dist/. */
function checkOffline(rels) {
  const out = [];
  const swPath = join(dist, 'sw.js');
  if (!existsSync(swPath)) return ['sw.js: missing (the offline worker, vite.config.ts)'];
  const sw = readFileSync(swPath, 'utf8');
  const line = sw.match(/^const SW_CONFIG = (\{.*\});$/m);
  let config = null;
  try {
    config = line ? JSON.parse(line[1]) : null;
  } catch {
    // Reported below.
  }
  if (!config || !Array.isArray(config.files)) return ['sw.js: no readable SW_CONFIG line'];
  const listed = new Set(config.files);
  // The share card (public/og-image.png, pwa20) is for link previews, never for play: it is not
  // precached, so an install doesn't download it.
  const built = new Set(
    rels.filter((r) => r !== 'sw.js' && !r.endsWith('.map') && r !== 'og-image.png'),
  );
  for (const f of built) if (!listed.has(f)) out.push(`sw.js: ${f} is built but not precached`);
  for (const f of listed) {
    if (!built.has(f)) out.push(`sw.js: precaches ${f}, which is not in dist/`);
    if (/^\/|^\.\.|:|\/\//.test(f)) out.push(`sw.js: precache entry ${f} is not relative`);
  }
  if (!listed.has(config.index) || config.index !== 'index.html') {
    out.push('sw.js: the page (index.html) is not its fallback');
  }
  if (typeof config.cache !== 'string' || !config.cache.startsWith(config.prefix ?? '\0')) {
    out.push(`sw.js: cache ${config.cache} is not under its prefix ${config.prefix}`);
  }
  if (config.prefix !== 'squallwright-offline-') {
    out.push(`sw.js: cache prefix ${config.prefix} is not this game's (squallwright-offline-)`);
  }
  if (/\bimportScripts\b/.test(sw)) out.push('sw.js: importScripts (the worker loads nothing)');
  if (!sw.includes('url.origin !== origin')) {
    out.push("sw.js: the fetch handler's same-origin guard is gone");
  }
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const touch = html.match(/<link rel="apple-touch-icon"[^>]*href="\.\/([^"]+)"/);
  if (!touch) out.push('index.html: the apple-touch-icon is not the built PNG');
  else if (!built.has(touch[1]))
    out.push(`index.html: apple-touch-icon ${touch[1]} is not in dist/`);
  return out;
}

if (!existsSync(join(dist, 'index.html'))) {
  console.error(`check-dist: no build at ${relative(root, dist) || dist} (run pnpm build)`);
  process.exit(1);
}

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const versionText = new RegExp(
  `["'\`]${version.replaceAll('.', '\\.')}\\+(?:[0-9a-f]{7}|dev)["'\`]`,
);

const problems = [];
const hub = readHubUrl();
if (hub.problem) problems.push(`stormwatch/config.ts: ${hub.problem}`);
const files = walk(dist);
let scripts = 0;
let hasVersion = false;
let hasHub = false;
for (const file of files) {
  const rel = relative(dist, file);
  const stem = basename(rel).replace(/-[\w-]{8}\.\w+$/, '');
  if (devScenes.includes(stem)) problems.push(`${rel}: a dev scene chunk`);
  if (!TEXT_FILE.test(rel)) continue;
  const text = readFileSync(file, 'utf8');
  if (rel.endsWith('.js')) {
    scripts++;
    if (versionText.test(text)) hasVersion = true;
  }
  let scan = text;
  if (hub.origin) {
    for (const re of ENGINE_HUB_PARAMS)
      scan = scan.replace(re, (m) => m.replace('URLSearchParams', 'HubParams'));
  } else {
    for (const hit of new Set(text.match(/\bsw_session\b|\/v1\/events\b/g) ?? [])) {
      problems.push(`${rel}: the Stormwatch hub client while Stormwatch is off (${hit})`);
    }
  }
  for (const [re, what] of FORBIDDEN_TEXT) {
    const found = new Set(scan.match(re) ?? []);
    for (const hit of found) problems.push(`${rel}: ${what} (${hit})`);
  }
  if (rel === 'index.html') {
    for (const m of text.matchAll(ROOT_ABSOLUTE)) {
      problems.push(`${rel}: a root-absolute URL, which breaks under /squallwright/ (${m[0]})`);
    }
  }
  for (const hit of new Set(text.match(ADDRESS) ?? [])) {
    if (hub.origin && hit === hub.origin) hasHub = true;
    if (NAMESPACES.has(hit) || (hub.origin && hit === hub.origin)) continue;
    if (LICENCE_ADDRESSES.has(hit)) continue;
    if (rel === 'index.html' && hit === SITE) continue;
    problems.push(`${rel}: an address off the game's origin (${hit})`);
  }
}
problems.push(...checkOffline(files.map((f) => relative(dist, f).replaceAll('\\', '/'))));
if (scripts === 0) problems.push('no script in the build');
else if (!hasVersion) problems.push(`no script holds the app version (${version}+<commit>)`);
if (hub.origin && !hasHub) problems.push(`Stormwatch is on but no file holds ${hub.origin}`);

if (problems.length > 0) {
  console.error(`check-dist: ${problems.length} problem(s) in ${relative(root, dist)}/`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(
  `check-dist: ok (${files.length} files, ${scripts} scripts; no dev routes, scenes or handles; offline worker precaches every file; version ${version}+<commit> baked in)`,
);
console.log(
  hub.origin
    ? `check-dist: Stormwatch is ON: the build reports to ${hub.origin} (docs/stormwatch.md)`
    : 'check-dist: Stormwatch is off: no hub URL, and no address off the game origin',
);
