/**
 * i18n22: every translation overlay matches its English source. No key the English lacks (a
 * typo would be silently dropped), and every string carries the same holes, plural counts
 * included, so `{bolt.damage}` and `{n}` fill the same in every language.
 */
import { describe, expect, it } from 'vitest';
import abilities from './data/abilities.json' with { type: 'json' };
import esContent from './data/content.es.json' with { type: 'json' };
import regions from './data/regions.json' with { type: 'json' };
import story from './data/story.json' with { type: 'json' };
import esText from './data/text.es.json' with { type: 'json' };
import enText from './data/text.json' with { type: 'json' };
import units from './data/units.json' with { type: 'json' };
import upgrades from './data/upgrades.json' with { type: 'json' };
import { rawContent } from './index';
import { missingKeys, unknownKeys } from './locale';

/** Index of the `}` closing the `{` at `open`, or -1. */
function closing(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/** Every hole name in a template, inside plural branches too, sorted and unique. */
function deepHoles(s: string, out = new Set<string>()): string[] {
  let i = 0;
  while (i < s.length) {
    const open = s.indexOf('{', i);
    if (open < 0) break;
    const close = closing(s, open);
    if (close < 0) break;
    const inner = s.slice(open + 1, close);
    const m = /^\s*([\w.]+)\s*,\s*plural\s*,(.*)$/s.exec(inner);
    if (m) {
      out.add(m[1]!);
      // Each branch body `key {…}`: recurse into the body.
      const body = m[2]!;
      let j = 0;
      while (j < body.length) {
        const bo = body.indexOf('{', j);
        if (bo < 0) break;
        const bc = closing(body, bo);
        if (bc < 0) break;
        deepHoles(body.slice(bo + 1, bc), out);
        j = bc + 1;
      }
    } else if (/^[\w.]+$/.test(inner)) out.add(inner);
    i = close + 1;
  }
  return [...out].sort();
}

/** `path: en [..] vs es [..]` for each string whose holes differ. */
function holeDiffs(en: unknown, over: unknown, path = ''): string[] {
  if (typeof en === 'string') {
    if (typeof over !== 'string') return [];
    const a = deepHoles(en).join(',');
    const b = deepHoles(over).join(',');
    return a === b ? [] : [`${path}: en [${a}] vs es [${b}]`];
  }
  if (!en || typeof en !== 'object' || !over || typeof over !== 'object') return [];
  const o = over as Record<string, unknown>;
  return Object.entries(en as Record<string, unknown>).flatMap(([k, v]) =>
    holeDiffs(v, o[k], path ? `${path}.${k}` : k),
  );
}

const maps = Object.fromEntries(
  rawContent('en').maps.map((m) => [(m.data as { id: string }).id, m.data]),
);
const contentEn = { units, abilities, upgrades, regions, maps, story };

describe('text.es.json', () => {
  it('has no keys the English lacks', () => {
    expect(unknownKeys(enText, esText)).toEqual([]);
  });
  it('fills the same holes as the English, key by key', () => {
    expect(holeDiffs(enText, esText)).toEqual([]);
  });
  it('translates every key (coverage)', () => {
    expect(missingKeys(enText, esText)).toEqual([]);
  });
});

describe('content.es.json', () => {
  it('names only sections, ids and fields the English has', () => {
    expect(unknownKeys(contentEn, esContent)).toEqual([]);
  });
  it('fills the same holes as the English', () => {
    expect(holeDiffs(contentEn, esContent)).toEqual([]);
  });
  // change27: a new map, unit, upgrade or story line in English with no Spanish was silent (the
  // English showed through). Every word field is translated; data fields (ids, rows, speakers)
  // are not words. A new data field: add its key to NOT_WORDS. A hero's name stays as it is.
  const NOT_WORDS = new Set([
    ...['id', 'side', 'kind', 'abilities', 'nextPhase', 'exploit', 'def', 'wright', 'style'],
    ...['order', 'mapPool', 'bossMap', 'enemyPool', 'deck', 'hardy', 'region', 'rows', 'deploy'],
    ...['spawnZone', 'units', 'spawnSchedule', 'teaches', 'spawnCycle', 'who', 'mood', 'looksLike'],
  ]);
  const heroName = /^units\.(\w+)\.name$/;
  it('translates every word field (coverage)', () => {
    const missing = missingKeys(contentEn, esContent).filter((p) => {
      const hero = heroName.exec(p)?.[1];
      if (hero && (units as Record<string, { side?: string }>)[hero]?.side === 'wright')
        return false;
      return !NOT_WORDS.has(
        p
          .split('.')
          .pop()!
          .replace(/\[\d+\]$/, ''),
      );
    });
    expect(missing, 'add these to content.es.json (or the key to NOT_WORDS)').toEqual([]);
  });
  it('gives each story scene as many lines as the English (the overlay goes by position)', () => {
    const en = story.scenes as Record<string, { lines: unknown[] }>;
    const es = (esContent.story as { scenes?: Record<string, { lines?: unknown[] }> }).scenes ?? {};
    const off = Object.entries(en)
      .filter(([id, sc]) => es[id]?.lines && es[id].lines.length !== sc.lines.length)
      .map(([id, sc]) => `${id}: en ${sc.lines.length} lines, es ${es[id]?.lines?.length}`);
    expect(off).toEqual([]);
  });
});

describe('deepHoles', () => {
  it('sees holes inside plural branches, not branch words', () => {
    expect(deepHoles('{n, plural, one {is {who}} other {are}} {x}')).toEqual(['n', 'who', 'x']);
  });
});
