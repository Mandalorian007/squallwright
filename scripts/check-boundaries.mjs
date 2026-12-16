#!/usr/bin/env node
// Import-boundary check (CLAUDE.md non-negotiable 1, D-004). Run by `pnpm check`. Every code
// file of the app, its tests, scripts and root configs (never spikes/, which are standalone):
//
//   1. reaches the engine only through its public entry points: `<pkg>` or `<pkg>/<subpath>`
//      where <subpath> is a key of the installed package's package.json "exports". No deep
//      `dist/` or `src/` import, no path into node_modules, no old `@thunderclap/*` or `@engine/*`
//      name (the engine README, "Import only from the public entry points");
//   2. src/rules/ imports only src/rules/, plus `import type` from src/content/. No package at
//      all (the engine included), no other folder of the game. Rules tests may also import
//      vitest, node builtins and content values (fixtures), but never the engine or presentation;
//   3. src/rules/ (outside tests) reads no wall clock, no unseeded randomness and no browser
//      global: `Math.random`, `crypto`, `Date.now`, `new Date`, `performance`, `window`,
//      `document`, `navigator`, `globalThis`, `localStorage`, `sessionStorage`,
//      `requestAnimationFrame`, `setTimeout`, `setInterval` (deterministic; runs in Node);
//   4. src/content/ data files import only src/content/ and src/rules/types.ts, and never
//      reach the engine;
//   5. no game file outside tests touches `localStorage` or `sessionStorage` itself: saves go
//      through the engine save store (CLAUDE.md non-negotiable 7);
//   6. the network (CLAUDE.md non-negotiable 7, D-006): only src/stormwatch/ imports the
//      engine's network entries (`stormwatch`, `events`, `net`, `analytics`); no game file
//      outside tests opens a connection by hand (`fetch`, `XMLHttpRequest`, `WebSocket`,
//      `EventSource`, `sendBeacon`, `RTCPeerConnection`), src/stormwatch/ included. `fetch` is
//      caught in every form (call, member, destructuring, alias); the one named exemption is
//      the offline worker's own same-origin fetch, src/game/offline/sw.ts (D-025, NETWORK_EXEMPT);
//   7. src/game/controller/ (C9, docs/architecture.md §2 and §8) imports only itself, src/rules/,
//      src/content/ and the engine's `save` entry: no other engine entry, no other package, no
//      other folder of the game. Outside tests it touches no DOM (`window`, `document`,
//      `navigator`, `HTMLElement`, `requestAnimationFrame`, `addEventListener`, ...). Its tests
//      may also import vitest and node builtins;
//   8. the presentation (render/, fx/, ui/, audio/) and rules/, content/, stormwatch/ never
//      import the controller: only scenes (and the app entry) drive it.
//
// The compiler holds rules to the same line from the other side: tsconfig.rules.json checks
// src/rules/ with no DOM library and no ambient types.
//
// Exit 1 and print every violation as `file:line  specifier  reason`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));

/** The public specifiers of an installed package: its name and each exports-map subpath. */
function publicSpecifiers(pkg) {
  const exportsMap = JSON.parse(readFileSync(require.resolve(`${pkg}/package.json`), 'utf8'))
    .exports ?? { '.': true };
  return new Set(
    Object.keys(exportsMap)
      .filter((k) => k !== './package.json')
      .map((k) => (k === '.' ? pkg : `${pkg}/${k.replace(/^\.\//, '')}`)),
  );
}

export const ENGINE = '@thunderclap-engine/engine';

const CODE = /\.(m?[jt]s|tsx?)$/;
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.claude',
  'spikes',
  'test-results',
  'playwright-report',
  'out',
]);

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  /** @type {string[]} */
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile() && CODE.test(e.name)) out.push(p);
  }
  return out;
}

// `import … from 'x'`, `export … from 'x'` (with `type` noted), then `import 'x'` and
// `import('x')`. The middle part may span lines (a long import list) but never a quote or `;`.
const FROM = /\b(import|export)(\s+type\b)?([^;'"`]*?)\bfrom\s*['"]([^'"\n]+)['"]/g;
const BARE = /\bimport\s*\(?\s*['"]([^'"\n]+)['"]/g;

/** @param {string} text @returns {{ spec: string; line: number; typeOnly: boolean }[]} */
export function importsOf(text) {
  /** @type {{ spec: string; line: number; typeOnly: boolean; at: number }[]} */
  const out = [];
  const lineAt = (i) => text.slice(0, i).split('\n').length;
  for (const m of text.matchAll(FROM)) {
    out.push({ spec: m[4], line: lineAt(m.index), typeOnly: !!m[2], at: m.index });
  }
  for (const m of text.matchAll(BARE)) {
    out.push({ spec: m[1], line: lineAt(m.index), typeOnly: false, at: m.index });
  }
  return out
    .sort((a, b) => a.at - b.at)
    .map(({ spec, line, typeOnly }) => ({ spec, line, typeOnly }));
}

/** The text with comments blanked out (line count kept), for the token rules. Crude but enough. */
export function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

/** Tokens a rules file must not use: the wall clock, unseeded randomness, the browser. */
export const RULES_FORBIDDEN = [
  [/\bMath\.random\b/, 'unseeded randomness; use the seeded rng (src/rules/rng.ts)'],
  [/\bcrypto\b/, 'unseeded randomness; use the seeded rng (src/rules/rng.ts)'],
  [/\bDate\.now\b|\bnew Date\b/, 'the wall clock; rules take no time from the world'],
  [/\bperformance\s*\./, 'the wall clock; rules take no time from the world'],
  [
    /\b(?:window|document|navigator|globalThis|localStorage|sessionStorage|requestAnimationFrame)\b/,
    'a browser global; rules run in Node',
  ],
  [/\b(?:setTimeout|setInterval)\b/, 'a timer; rules are stepped by the caller'],
];

/** Tokens a controller file must not use: the DOM (the controller runs headless, in Node too). */
export const CONTROLLER_FORBIDDEN = [
  [
    /\b(?:window|document|navigator|HTMLElement|requestAnimationFrame|cancelAnimationFrame|addEventListener|removeEventListener)\b/,
    'the DOM; the controller runs headless (C9)',
  ],
];

/** Areas that must never import the controller (docs/architecture.md §2 rules 3 and 4). */
const NOT_TO_CONTROLLER = new Set([
  'render',
  'fx',
  'ui',
  'audio',
  'rules',
  'content',
  'stormwatch',
]);

/** The one engine entry the controller may use: the save store (C8). */
export const CONTROLLER_ENGINE = new Set([`${ENGINE}/save`]);

/** True for a repo-relative path inside src/game/controller/. */
export const inController = (rel) => /^src\/game\/controller(?:\/|$)/.test(rel);

const STORAGE = /\b(?:localStorage|sessionStorage)\b/;

/**
 * The network. The one exception to "no runtime network calls" is Stormwatch, and it goes
 * through the engine's client: only src/stormwatch/ may import the engine's network entries,
 * and no game file opens a connection by hand.
 */
export const NETWORK =
  /\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\b|\bRTCPeerConnection\b/;
/**
 * Every way to reach `fetch`, not only a call: `fetch(`, a member (`self.fetch`,
 * `globalThis.fetch`, `x['fetch']`), destructuring (`{ fetch }`, `{ fetch: alias }`), and the bare
 * function passed, aliased or bound (`= fetch;`, `(fetch)`, `fetch.call`). A string `'fetch'` (an
 * event name) and a type member line (`fetch: (r: Request) => …`) do not match.
 */
export const FETCH =
  /\bfetch\s*\(|\.\s*fetch\b|\[\s*['"`]fetch['"`]\s*\]|[{,]\s*fetch\s*(?::\s*[A-Za-z_$][\w$]*\s*)?[,}]|[=(,]\s*fetch\s*[;,)]|(?<![.\w$])fetch\s*\.\s*(?:call|apply|bind)\b/;
/**
 * Named exemptions from the network rule: a file, the one token family it may use, and why. Only
 * `fetch` can be exempted, and only here; the other connections stay forbidden in these files.
 * `main()` fails if an exempt file is gone, so the list cannot go stale.
 */
export const NETWORK_EXEMPT = new Map([
  [
    'src/game/offline/sw.ts',
    "D-025: the offline service worker's same-origin GET of the game's own files",
  ],
]);
export const NETWORK_ENTRIES = new Set([
  `${ENGINE}/stormwatch`,
  `${ENGINE}/events`,
  `${ENGINE}/net`,
  `${ENGINE}/analytics`,
]);

/** Where a file sits: `{ area }` for src/<area>/…, `{ area: '' }` for src/<file>, else null. */
export function placeOf(rel) {
  const parts = rel.split(/[/\\]/);
  if (parts[0] !== 'src' || parts.length < 2) return null;
  return { area: parts.length > 2 ? parts[1] : '' };
}

const isTest = (rel) => /\.test\.[cm]?[jt]s$/.test(rel) || /(^|[/\\])tests?[/\\]/.test(rel);

/** Packages a rules test may use besides the rules themselves. */
const RULES_TEST_PACKAGES = /^(?:vitest(?:\/.*)?|node:.+)$/;

/**
 * Resolve a relative or `@game/` specifier to a repo-relative file in `known`, or null.
 * @param {string} fromRel @param {string} spec @param {Set<string>} known
 */
export function resolveLocal(fromRel, spec, known) {
  const bare = spec.split('?')[0];
  let base;
  if (bare.startsWith('.')) base = join(dirname(fromRel), bare);
  else if (bare.startsWith('@game/')) base = join('src', bare.slice('@game/'.length));
  else return null;
  const stem = base.replace(/\.(m?js|ts|json)$/, '');
  const candidates = [
    base,
    `${stem}.ts`,
    `${stem}.mjs`,
    `${stem}.js`,
    `${stem}.json`,
    join(base, 'index.ts'),
  ];
  for (const c of candidates) {
    const n = c.split(sep).join('/');
    if (known.has(n)) return n;
  }
  return null;
}

/** A local specifier as a repo-relative path (no extension resolution), or null for a package. */
function localPath(fromRel, spec) {
  const bare = spec.split('?')[0];
  if (bare.startsWith('@game/')) return `src/${bare.slice('@game/'.length)}`;
  if (bare.startsWith('.')) return join(dirname(fromRel), bare).split(sep).join('/');
  return null;
}

/** A local specifier (relative or `@game/`) whose file is not in the tree: where it would be. */
function localArea(fromRel, spec) {
  const bare = spec.split('?')[0];
  if (bare.startsWith('@game/')) return placeOf(join('src', bare.slice('@game/'.length)));
  if (bare.startsWith('.')) return placeOf(join(dirname(fromRel), bare).split(sep).join('/'));
  return undefined;
}

/**
 * Check a set of files. Pure: the caller reads the tree.
 * @param {{ rel: string; text: string }[]} files repo-relative paths with `/` separators
 * @param {Set<string>} engineEntryPoints
 * @returns {string[]} `file:line  'spec'  reason`
 */
export function checkFiles(files, engineEntryPoints) {
  /** @type {string[]} */
  const problems = [];
  const report = (rel, line, spec, why) => problems.push(`${rel}:${line}  '${spec}'  ${why}`);
  const known = new Set(files.map((f) => f.rel));
  /** rel → local files it imports, and whether it imports the engine itself. */
  const graph = new Map();

  for (const { rel, text } of files) {
    const place = placeOf(rel);
    const isRules = place?.area === 'rules';
    const isContent = place?.area === 'content';
    const test = isTest(rel);
    const isController = inController(rel);
    const edges = [];
    let engine = false;
    for (const { spec, line, typeOnly } of importsOf(text)) {
      const bare = spec.split('?')[0];
      if (bare === '@engine' || bare.startsWith('@engine/') || /^@thunderclap\//.test(bare)) {
        report(rel, line, spec, 'old name; import from @thunderclap-engine/<package>');
        continue;
      }
      if (/(^|[/\\])node_modules[/\\]/.test(bare) || /(^|[/\\])packages[/\\]engine/.test(bare)) {
        report(rel, line, spec, 'reaches into a package by path; use its public entry points');
        continue;
      }
      if (bare === ENGINE || bare.startsWith(`${ENGINE}/`)) {
        engine = true;
        if (!engineEntryPoints.has(bare)) {
          report(rel, line, spec, `not a public entry point of ${ENGINE}`);
        } else if (isRules) {
          report(rel, line, spec, 'rules/ must not import the engine');
        } else if (isContent && !test) {
          report(rel, line, spec, 'content/ must not import the engine');
        }
        if (isController && engineEntryPoints.has(bare) && !CONTROLLER_ENGINE.has(bare)) {
          report(rel, line, spec, `controller/ may use only ${[...CONTROLLER_ENGINE].join(', ')}`);
        }
        if (NETWORK_ENTRIES.has(bare) && place && place.area !== 'stormwatch') {
          report(rel, line, spec, 'the network entries are for stormwatch/ only');
        }
        continue;
      }
      const isLocal = bare.startsWith('.') || bare.startsWith('@game/');
      if (!isLocal) {
        // A package. Rules use none (tests: vitest and node builtins only).
        if (isRules && !(test && RULES_TEST_PACKAGES.test(bare))) {
          report(rel, line, spec, 'rules/ imports only rules/ (and `import type` from content/)');
        }
        if (isController && !(test && RULES_TEST_PACKAGES.test(bare))) {
          report(rel, line, spec, 'controller/ imports no package but the engine save entry');
        }
        continue;
      }
      const target = resolveLocal(rel, spec, known);
      const to = target ? placeOf(target) : localArea(rel, spec);
      if (target) edges.push({ target, line, spec, typeOnly });
      const toPath = target ?? localPath(rel, spec);
      if (isController && to && !(toPath && inController(toPath))) {
        if (to.area !== 'rules' && to.area !== 'content') {
          report(rel, line, spec, 'controller/ imports only controller/, rules/ and content/');
        }
      }
      if (place && NOT_TO_CONTROLLER.has(place.area) && toPath && inController(toPath)) {
        report(rel, line, spec, `${place.area}/ must not import the controller (only scenes do)`);
      }
      if (!place || !to) {
        if (isRules && !to) report(rel, line, spec, 'rules/ imports nothing outside src/');
        continue;
      }
      if (isRules && to.area !== 'rules') {
        const typeContent = to.area === 'content' && (typeOnly || test);
        if (!typeContent) {
          report(
            rel,
            line,
            spec,
            to.area === 'content'
              ? 'rules/ may import content/ only with `import type`'
              : `rules/ must not import ${to.area || 'src/'}${to.area ? '/' : ''}`,
          );
        }
      }
      if (isContent && !test && to.area !== 'content') {
        const typesOk = to.area === 'rules' && target && /^src\/rules\/types\.ts$/.test(target);
        if (!typesOk) report(rel, line, spec, 'content/ imports only content/ and rules/types.ts');
      }
    }
    graph.set(rel, { edges, engine });

    if (place && !test) {
      const code = stripComments(text).split('\n');
      code.forEach((src, i) => {
        if (isController) {
          for (const [re, why] of CONTROLLER_FORBIDDEN) {
            const m = src.match(re);
            if (m) report(rel, i + 1, m[0], `controller/ ${why}`);
          }
        }
        if (isRules) {
          for (const [re, why] of RULES_FORBIDDEN) {
            const m = src.match(re);
            if (m) report(rel, i + 1, m[0], `rules/ ${why}`);
          }
        } else if (STORAGE.test(src)) {
          report(rel, i + 1, src.match(STORAGE)?.[0] ?? '', 'storage only through the save store');
        }
        const net = src.match(NETWORK) ?? (NETWORK_EXEMPT.has(rel) ? null : src.match(FETCH));
        if (net) {
          report(rel, i + 1, net[0], 'no runtime network calls; Stormwatch uses the engine client');
        }
      });
    }
  }

  // Rules and content must not reach the engine through anything they import at run time
  // (a type-only import is erased by the compiler, so it cannot).
  /** @type {Map<string, string[] | null>} rel → a path to an engine import, or null */
  const memo = new Map();
  const reach = (rel, seen) => {
    if (memo.has(rel)) return memo.get(rel);
    if (seen.has(rel)) return null;
    seen.add(rel);
    const node = graph.get(rel);
    let found = node?.engine ? [rel] : null;
    for (const e of node?.edges ?? []) {
      if (found) break;
      if (e.typeOnly) continue;
      const sub = reach(e.target, seen);
      if (sub) found = [rel, ...sub];
    }
    memo.set(rel, found);
    return found;
  };
  for (const [rel, node] of graph) {
    const area = placeOf(rel)?.area;
    if (area !== 'rules' && !(area === 'content' && !isTest(rel))) continue;
    for (const e of node.edges) {
      if (e.typeOnly) continue;
      const path = reach(e.target, new Set([rel]));
      if (path) {
        report(rel, e.line, e.spec, `${area}/ reaches the engine through ${path.join(' → ')}`);
      }
    }
  }
  return problems;
}

function main() {
  const allowed = publicSpecifiers(ENGINE);
  const paths = [
    ...walk(join(root, 'src')),
    ...walk(join(root, 'tests')),
    ...walk(join(root, 'scripts')),
    ...readdirSync(root)
      .filter((n) => CODE.test(n) && statSync(join(root, n)).isFile())
      .map((n) => join(root, n)),
  ].filter((p) => existsSync(p));
  const files = paths.map((p) => ({
    rel: relative(root, resolve(p)).split(sep).join('/'),
    text: readFileSync(p, 'utf8'),
  }));
  const problems = checkFiles(files, allowed);
  for (const rel of NETWORK_EXEMPT.keys()) {
    if (!files.some((f) => f.rel === rel)) {
      problems.push(`${rel}  'fetch'  a network exemption names a file that is gone; drop it`);
    }
  }
  if (problems.length) {
    console.error(`check-boundaries: ${problems.length} violation(s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  const rules = files.filter((f) => placeOf(f.rel)?.area === 'rules').length;
  console.log(
    `check-boundaries: ok (${files.length} files, ${rules} in src/rules; ${ENGINE}: ${allowed.size} entry points; rules and content layering held)`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
