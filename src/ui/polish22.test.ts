// polish22: rule numbers in the copy come from the rules, and the turn count from the state.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { GROUNDED_REACH, HEADWIND_IMPACT } from '../rules/abilities';
import { SQUALL_DAMAGE } from '../rules/almanac';
import { SHATTER_BONUS } from '../rules/damage';
import { SPAWN_BLOCK_DAMAGE } from '../rules/drowned';
import { turnNumber } from './hud/copy';

describe('turnNumber (polish22)', () => {
  it('is built from the turn and the limit, not cut out of a label', () => {
    expect(turnNumber(3, 5)).toBe(t('hud.turn.count', { turn: 3, limit: 5 }));
    expect(turnNumber(3, 0)).toBe('3');
  });
});

describe('rule numbers in the copy (polish22)', () => {
  const content = loadContent();
  it('every line with a rule-number hole is filled from the rules', () => {
    const lines = [
      t('words.effect.squall', { n: 2, damage: SQUALL_DAMAGE }),
      t('words.short.squall', { damage: SQUALL_DAMAGE }),
      t('hud.insp.foeFrozen', { damage: SHATTER_BONUS }),
      t('hud.insp.rises', { who: 'x', damage: SPAWN_BLOCK_DAMAGE }),
      t('flow.upgradeShort.grounded', { n: content.abilities.bolt.maxRange + GROUNDED_REACH }),
      t('flow.upgradeShort.headwind', { n: content.abilities.gust.damage + HEADWIND_IMPACT }),
      t('hud.firstInLine.draft'),
    ];
    for (const l of lines) expect(l, l).not.toMatch(/[{}]/);
  });

  it('the filled numbers are the rules’ own', () => {
    expect(t('words.short.squall', { damage: 7 })).toContain('7');
    expect(t('hud.insp.foeFrozen', { damage: 7 })).toContain('7');
    expect(t('hud.insp.rises', { who: 'x', damage: 7 })).toContain('7');
    expect(t('hud.firstInLine.draft')).toContain(String(content.abilities.draft.size));
  });
});

describe('bump words are true (D-082)', () => {
  it('a Drowned takes the Drowned bump, a hero or boss the smaller one', async () => {
    const { bumpCost } = await import('./words');
    const { BUMP_DROWNED, BUMP_HERO } = await import('../rules/tuning');
    const content = loadContent();
    const boss = Object.keys(content.units).find((id) => content.units[id]?.boss)!;
    const foe = Object.keys(content.units).find(
      (id) => !content.units[id]?.boss && !['wren', 'osric', 'hesper'].includes(id),
    )!;
    const b = {
      units: [
        { id: 'w', def: 'wren', side: 'wright' },
        { id: 'f', def: foe, side: 'drowned' },
        { id: 'b', def: boss, side: 'drowned' },
      ],
    } as unknown as Parameters<typeof bumpCost>[0];
    expect(bumpCost(b, 'f')).toBe(BUMP_DROWNED);
    expect(bumpCost(b, 'w')).toBe(BUMP_HERO);
    expect(bumpCost(b, 'b')).toBe(BUMP_HERO);
  });
});
