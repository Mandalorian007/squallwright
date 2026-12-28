// change27: a unit with no model draws as nothing (unitKindOf returns null), so a new Drowned
// added to units.json alone was invisible on the board. Every unit needs a model of its own (a
// kind in kinds.ts) or a `looksLike` naming one.
import { describe, expect, it } from 'vitest';
import units from '../../content/data/units.json' with { type: 'json' };
import { unitKindOf } from './index';

describe('unit models', () => {
  it('every unit in units.json has one, its own or the one it looks like', () => {
    const none = Object.keys(units).filter((id) => unitKindOf(id) === null);
    expect(none, 'give these `"looksLike": "<a Drowned id>"` in units.json').toEqual([]);
  });
  it('a variant borrows the model it names', () => {
    expect(unitKindOf('beetle')).toBe('beetle');
    expect(unitKindOf('no-such-unit')).toBeNull();
  });
});
