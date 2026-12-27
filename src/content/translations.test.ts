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
});

describe('deepHoles', () => {
  it('sees holes inside plural branches, not branch words', () => {
    expect(deepHoles('{n, plural, one {is {who}} other {are}} {x}')).toEqual(['n', 'who', 'x']);
  });
});
