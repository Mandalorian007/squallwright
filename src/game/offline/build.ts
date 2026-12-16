/**
 * What the build writes for the offline worker (vite.config.ts `offlineWorker`): the precache
 * list from Vite's output, and dist/sw.js itself. Plain code: runs in Node (the Vite config),
 * in tests and in scripts/check-dist.mjs's reading of sw.js (by the `SW_CONFIG` line).
 */
import { type SwConfig, swMain } from './sw';

export const SW_FILE = 'sw.js';
/** Every cache this game makes starts with this (the origin is shared with other games). */
export const CACHE_PREFIX = 'squallwright-offline-';
/** The cache prefix under the game's old name (before the rename to Squallwright), deleted on activate. */
export const RETIRED_PREFIXES = [`${['storm', 'wright'].join('')}-offline-`];
export const INDEX_FILE = 'index.html';
/** A page load waits this long on a slow network before it plays from the cache. */
export const NAV_TIMEOUT_MS = 4000;

/** Built files that are never precached: the worker itself, source maps, OS litter. */
const SKIP = /(?:^|\/)(?:sw\.js|\.DS_Store)$|\.map$/;

/** The precache list: every built file but the worker, sorted, `/`-separated. */
export function precacheFiles(names: Iterable<string>): string[] {
  return [...new Set([...names].map((n) => n.replaceAll('\\', '/')))]
    .filter((n) => !SKIP.test(n))
    .sort();
}

/** The worker's config for a build whose files hash to `hash`. */
export function swConfig(files: string[], hash: string): SwConfig {
  return {
    cache: `${CACHE_PREFIX}${hash}`,
    prefix: CACHE_PREFIX,
    retired: RETIRED_PREFIXES,
    files,
    index: INDEX_FILE,
    navTimeoutMs: NAV_TIMEOUT_MS,
  };
}

/**
 * dist/sw.js: the config on one `const SW_CONFIG = {...};` line (read back by check-dist), then
 * `swMain`'s own source called with the worker global.
 */
export function workerSource(config: SwConfig): string {
  return [
    '// Squallwright offline worker: src/game/offline/sw.ts, written by the build.',
    `const SW_CONFIG = ${JSON.stringify(config)};`,
    `(${swMain.toString()})(self, SW_CONFIG);`,
    '',
  ].join('\n');
}
