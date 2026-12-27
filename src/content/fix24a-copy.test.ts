// fix24a (panel23b N3): Spanish names Wren's ability one way. The noun is "Rayo" (the card's
// name, "el Rayo de Wren"); the verb is "dar un rayo" ("da un rayo al agua"). "Rayo el agua"
// (the noun used as a verb), "electrocutar" and "descarga" were three more names for one thing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import content from './data/content.es.json';
import text from './data/text.es.json';
import textEn from './data/text.json';
import { setActiveLocale } from './locale';

afterEach(() => {
  setActiveLocale(null);
  vi.resetModules();
});

function strings(o: unknown, path = ''): [string, string][] {
  if (typeof o === 'string') return [[path, o]];
  if (Array.isArray(o)) return o.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (o && typeof o === 'object')
    return Object.entries(o).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
}

const BANNED: { why: string; re: RegExp }[] = [
  { why: 'electrocutar is not the verb (use "dar un rayo")', re: /electroc/i },
  { why: 'descarga is not a name for it (use "rayo")', re: /descarga/i },
  // The noun leading a clause straight into its object reads as a verb: "Rayo el agua".
  {
    why: 'Rayo used as a verb',
    re: /(^|[:.!?¡¿]\s*)rayo\s+(el|la|los|las|al|a|un|una)\b/i,
  },
];

describe('fix24a: one name and one verb for Bolt in Spanish', () => {
  it('no Spanish line uses a banned form', () => {
    const bad: string[] = [];
    for (const [path, s] of [...strings(text, 'text'), ...strings(content, 'content')]) {
      for (const b of BANNED) if (b.re.test(s)) bad.push(`${path}: ${b.why}: "${s}"`);
    }
    expect(bad).toEqual([]);
  });

  it('the Hint step reads "Wren: da un rayo al agua junto al escarabajo salobre."', async () => {
    vi.resetModules();
    const locale = await import('./locale');
    locale.setActiveLocale('es');
    const { t } = await import('./copy');
    const { unitShort } = await import('../ui/words');
    const beetle = t('hint.to.the', { name: unitShort('beetle') });
    const line = t('hint.step', {
      who: 'Wren',
      ability: t('hint.ability.bolt'),
      target: t('hint.by', { place: t('hint.to.water'), foe: beetle }),
    });
    expect(line).toBe('Wren: da un rayo al agua junto al escarabajo salobre.');
    expect(t('hint.step', { who: 'Wren', ability: t('hint.ability.bolt'), target: beetle })).toBe(
      'Wren: da un rayo al escarabajo salobre.',
    );
    for (const b of BANNED) expect(line).not.toMatch(b.re);
  });
});

// fix24a (panel23b item 5): the threat colour follows the colour-blind setting (magenta there),
// so no line may name the strike marks by a colour.
describe('fix24a: the strike marks are named without a colour', () => {
  it('no en or es line calls them red', () => {
    const RED = /\b(red|reds)\b|\b(roj[oa]s?)\b/i;
    const bad = [...strings(textEn, 'en'), ...strings(text, 'es')]
      .filter(([, s]) => RED.test(s) && /mark|marca|aim|apunt/i.test(s))
      .map(([p, s]) => `${p}: ${s}`);
    expect(bad).toEqual([]);
  });
});
