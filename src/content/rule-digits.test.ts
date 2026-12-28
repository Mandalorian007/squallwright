// change27: a rule number in a card's words is a hole ({damage}, {rules.boltShock},
// {gust.galeReach}), never a typed digit. A digit typed into the prose goes stale without a
// sound when the number in abilities.json, upgrades.json or src/rules/tuning.ts changes: the card
// then tells the player something false. This test finds every digit outside a hole in the unit,
// ability and upgrade words (English and every translation).
//
// Fix a failure: put the number in src/rules/tuning.ts (or the entry's own JSON field), add a
// ref for it in `tuningRefs` (src/content/validate.ts) if it is not an entry field, and write the
// hole in the prose in every language. docs/cookbook.md "Change an upgrade's number" has the
// steps. A digit that is not a rule number (a fixed "1 tile" the rules never vary) goes in ALLOW
// with its reason.
import { describe, expect, it } from 'vitest';
import abilities from './data/abilities.json';
import es from './data/content.es.json';
import units from './data/units.json';
import upgrades from './data/upgrades.json';

/** path → why its digit is not a rule number. */
const ALLOW: Record<string, string> = {
  'abilities.gust.text': "a hero's nudge is always 1 tile (rules/force.ts), not a tunable",
  'es.abilities.gust.text': 'the same fixed nudge, in Spanish',
};

function digits(v: unknown, path: string, out: string[]): string[] {
  if (typeof v === 'string') {
    if (/\d/.test(v.replace(/\{[^}]*\}/g, '')) && !ALLOW[path]) out.push(`${path}: "${v}"`);
  } else if (Array.isArray(v)) {
    for (const [i, x] of v.entries()) digits(x, `${path}[${i}]`, out);
  } else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      // A number field is the rule itself; only words can go stale.
      if (typeof x !== 'number') digits(x, `${path}.${k}`, out);
    }
  return out;
}

describe('rule numbers in card words', () => {
  it('are holes, not typed digits, in English and Spanish', () => {
    const tables = { abilities, upgrades, units } as Record<string, unknown>;
    const loc = es as Record<string, unknown>;
    const bad: string[] = [];
    for (const [name, table] of Object.entries(tables)) {
      digits(table, name, bad);
      digits(loc[name], `es.${name}`, bad);
    }
    expect(bad, 'write the number as a {hole}: see the note at the top of this file').toEqual([]);
  });

  it('allows only digits that are still there', () => {
    const stale = Object.keys(ALLOW).filter((p) => {
      const [first, ...rest] = p.split('.');
      const root =
        first === 'es' ? (es as Record<string, unknown>) : { abilities, upgrades, units };
      const keys = first === 'es' ? rest : [first as string, ...rest];
      let v: unknown = root;
      for (const k of keys) v = (v as Record<string, unknown> | undefined)?.[k];
      return typeof v !== 'string' || !/\d/.test(v.replace(/\{[^}]*\}/g, ''));
    });
    expect(stale, 'drop these from ALLOW').toEqual([]);
  });
});
