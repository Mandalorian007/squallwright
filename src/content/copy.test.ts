import { describe, expect, it } from 'vitest';
import { BUMP_DROWNED, BUMP_HERO, GROUNDED_REACH, HEADWIND_IMPACT } from '../rules/types';
import { kitWords } from '../ui/kit-card';
import { createCopy, t } from './copy';
import { loadContent, rawContent, validateContent } from './index';
import { fill, holes, ruleRefs } from './template';

/** A deep copy of the shipped raw content, safe to change. */
const cloneRaw = () => structuredClone(rawContent());

describe('fill', () => {
  it('fills named holes and leaves unknown ones as written', () => {
    expect(fill('Hits for {n}.', { n: 3 })).toBe('Hits for 3.');
    expect(fill('{who} takes {n}', { who: 'Wren' })).toBe('Wren takes {n}');
  });

  it('picks ICU-style plurals, with # as the number and holes inside branches', () => {
    const s = '{n, plural, =0 {No one} one {# Drowned for {who}} other {# Drowned}}';
    expect(fill(s, { n: 0 })).toBe('No one');
    expect(fill(s, { n: 1, who: 'Wren' })).toBe('1 Drowned for Wren');
    expect(fill(s, { n: 4 })).toBe('4 Drowned');
  });

  it('lists the holes a template needs', () => {
    expect(holes('{a} and {b.c}, {n, plural, one {x} other {y}}')).toEqual(['a', 'b.c', 'n']);
  });
});

describe('t', () => {
  it('reads keyed copy, existing keys included', () => {
    expect(t('ui.endTurn.skip')).toBe(loadContent().text.ui?.endTurn.skip);
    expect(t('levels.newBest')).toBe(loadContent().text.levels?.newBest);
  });

  it('picks a { one, other } entry by n', () => {
    // A fixture table, so the shipped words can change freely.
    const copy = createCopy({
      kit: { where: { targets: { one: '{tap} the one', other: '# marked, {tapLower} one' } } },
    });
    expect(copy.tx('kit.where.targets', { n: 1, tap: 'Tap', tapLower: 'tap' })).toBe('Tap the one');
    expect(copy.tx('kit.where.targets', { n: 2, tap: 'Tap', tapLower: 'tap' })).toBe(
      '2 marked, tap one',
    );
  });

  it('returns the key itself for a key that is gone', () => {
    expect(createCopy({}).tx('nope.gone')).toBe('nope.gone');
  });

  it('leaves no rule-number hole unfilled in the shipped pack', () => {
    const pack = loadContent();
    const dotted = (v: unknown): string[] =>
      typeof v === 'string'
        ? holes(v).filter((h) => h.includes('.'))
        : v && typeof v === 'object'
          ? Object.values(v).flatMap(dotted)
          : [];
    expect(dotted(pack.text)).toEqual([]);
    expect(dotted(pack.abilities)).toEqual([]);
    expect(dotted(pack.upgrades)).toEqual([]);
    expect(JSON.stringify(pack.abilities)).not.toMatch(/\{(damage|range|minRange|maxRange)\}/);
  });
});

describe('rule numbers in copy (one number, every card)', () => {
  it('names each ability and unit number as id.field', () => {
    const raw = rawContent() as unknown as {
      abilities: Record<string, Record<string, number>>;
      units: Record<string, Record<string, number>>;
    };
    const refs = ruleRefs(raw.abilities, raw.units);
    const bolt = raw.abilities.bolt!;
    expect(refs['bolt.damage']).toBe(bolt.damage);
    expect(refs['bolt.range']).toBe(`${bolt.minRange} to ${bolt.maxRange}`);
    expect(refs['wren.hp']).toBe(raw.units.wren!.hp);
  });

  it('changing Bolt damage in the data updates every Bolt string', () => {
    const shipped = loadContent();
    const raw = cloneRaw();
    const bolt = (raw.abilities as Record<string, Record<string, unknown>>).bolt!;
    // change27: from the data, so a Bolt damage change does not break this test.
    const was = shipped.abilities.bolt.damage;
    const now = was + 4;
    expect(bolt.damage).toBe(was);
    bolt.damage = now;
    const pack = validateContent(raw);
    const b = pack.abilities.bolt;
    const word = (n: number) => new RegExp(`\\b${n}\\b`);

    // The ability's own prose: the rules card, the inspect card, the button line.
    expect(b.text).toContain(`for ${now}.`);
    expect(b.effect).toContain(`for ${now},`);
    expect(shipped.abilities.bolt.text).toContain(`for ${was}.`);
    for (const s of [b.text, b.effect, b.action])
      expect(s).not.toMatch(new RegExp(`\\bfor ${was}\\b|\\{`));

    // The kit card over the ability button: its numbers come from the same entry.
    const line = kitWords('bolt', { hit: b.damage, min: b.minRange, max: b.maxRange }, null).line;
    expect(line).toMatch(word(now));
    if (![b.minRange, b.maxRange].includes(was)) expect(line).not.toMatch(word(was));

    // Any text.json line that names {bolt.damage} follows too.
    const copy = createCopy(pack.text);
    const all = JSON.stringify(pack.text);
    expect(all).not.toContain('{bolt.');
    expect(copy.t('kit.bolt.line', { range: '1\u20134', damage: b.damage, shock: 1 })).toMatch(
      word(now),
    );
  });

  it('changing Bolt reach updates its prose and the upgrade that names it', () => {
    const raw = cloneRaw();
    (raw.abilities as Record<string, Record<string, unknown>>).bolt!.maxRange = 5;
    const pack = validateContent(raw);
    expect(pack.abilities.bolt.text).toContain('1 to 5 away');
    expect(pack.abilities.bolt.effect).toContain('1 to 5 away');
    expect(pack.upgrades.grounded.text).toContain('instead of 5');
  });

  it('a hole naming no rule number fails validation', () => {
    const raw = cloneRaw();
    (raw.abilities as Record<string, Record<string, unknown>>).bolt!.text =
      'Zap for {bolt.dmg}, a full stop.';
    expect(() => validateContent(raw)).toThrow(/bolt\.dmg/);
  });
});

describe('rule tunables in copy (D-082)', () => {
  it('the upgrade cards state the upgraded numbers from the rules and the data', () => {
    const pack = loadContent();
    const reach = String(pack.abilities.bolt.maxRange + GROUNDED_REACH);
    const slam = String(pack.abilities.gust.damage + HEADWIND_IMPACT);
    for (const s of [pack.upgrades.grounded!.text, pack.upgrades.grounded!.effect])
      expect(s).toContain(`${reach} tiles`);
    for (const s of [pack.upgrades.headwind!.text, pack.upgrades.headwind!.effect])
      expect(s).toMatch(new RegExp(`\\b${slam} instead`));
    // A data change moves them too.
    const raw = cloneRaw();
    (raw.abilities as Record<string, Record<string, unknown>>).bolt!.maxRange = 5;
    expect(validateContent(raw).upgrades.grounded!.text).toContain(`${5 + GROUNDED_REACH} tiles`);
  });

  it('rock and crag say what a bump costs each side', () => {
    for (const k of ['words.tile.rock.text', 'words.tile.mountain.text'] as const) {
      const s = t(k);
      expect(s, k).toContain(String(BUMP_DROWNED));
      expect(s, k).toContain(String(BUMP_HERO));
      expect(s, k).not.toMatch(/[{}]/);
    }
  });
});
