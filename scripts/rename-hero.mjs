#!/usr/bin/env node
// Rename a hero in every word file at once (change27). A hero's display name is set once, in
// src/content/data/units.json (`registry.ts` HEROES reads it from there), but the copy spells it
// out in prose ("Osric's Gust", "a Osric", story lines), in English and in every translation.
// This rewrites the old name to the new one, whole words only and case-sensitive, in:
//   - src/content/data/*.json (units, abilities, upgrades, text, story, the locale overlays)
//   - src/content/data/maps/**/*.json (blurbs and lessons)
// The id (`osric`) never changes: saves, tests and code key off it.
//
//   node scripts/rename-hero.mjs osric Oren          rewrite, then print what changed
//   node scripts/rename-hero.mjs osric Oren --dry    only print what would change
//
// Then: `pnpm exec vitest run src/content src/ui` and look at the story and How to play screens.
// A name that changes length can change line fits: run the i18n22 e2e if it got much longer.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = join(root, 'src/content/data');

/** @param {string} dir @returns {string[]} */
function jsonFiles(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return jsonFiles(p);
    return f.endsWith('.json') ? [p] : [];
  });
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Rename `id`'s hero to `next` in the word files under `dataDir`. Returns each changed file with
 * its count. Pure but for the file system; `dry` writes nothing.
 * @param {string} id @param {string} next @param {{ dataDir?: string, dry?: boolean }} [opts]
 */
export function renameHero(id, next, { dataDir = data, dry = false } = {}) {
  const unitsPath = join(dataDir, 'units.json');
  const units = JSON.parse(readFileSync(unitsPath, 'utf8'));
  const hero = units[id];
  if (hero?.side !== 'wright') throw new Error(`"${id}" is not a hero id in units.json`);
  const old = hero.name;
  if (!next || !/^\p{Lu}[\p{L}' -]*$/u.test(next))
    throw new Error(`"${next}" should be a capitalised name`);
  if (old === next) return { old, changed: [] };
  const word = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRe(old)}(?![\\p{L}\\p{N}_])`, 'gu');
  const changed = [];
  for (const file of jsonFiles(dataDir)) {
    const before = readFileSync(file, 'utf8');
    const n = (before.match(word) ?? []).length;
    if (!n) continue;
    changed.push({ file, n });
    if (!dry) writeFileSync(file, before.replace(word, next));
  }
  return { old, changed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [id, next] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const dry = process.argv.includes('--dry');
  if (!id || !next) {
    console.error('usage: node scripts/rename-hero.mjs <hero id> <New name> [--dry]');
    process.exit(2);
  }
  try {
    const { old, changed } = renameHero(id, next, { dry });
    for (const c of changed) console.log(`${relative(root, c.file)}: ${c.n}`);
    const total = changed.reduce((a, c) => a + c.n, 0);
    console.log(
      `${dry ? 'would rename' : 'renamed'} ${old} -> ${next}: ${total} in ${changed.length} files`,
    );
  } catch (e) {
    console.error(String(e instanceof Error ? e.message : e));
    process.exit(1);
  }
}
