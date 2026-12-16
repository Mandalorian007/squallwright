import { describe, expect, it } from 'vitest';
import { apply, chainGroups, cloneState, sampleState } from './sample';

describe('fx sample', () => {
  it('chains a bolt through water depth by depth and lets the Siphon drink it', () => {
    const s = sampleState();
    const groups = chainGroups(s.battle!, { x: 2, y: 2 }, 'bolt');
    expect(groups[0]![0]!.type).toBe('strike');
    expect(groups.length).toBeGreaterThan(3);
    const all = groups.flat();
    expect(all.some((e) => e.type === 'siphonFed')).toBe(true);
    for (let d = 1; d < groups.length; d++)
      for (const e of groups[d]!) if (e.type === 'chain') expect(e.depth).toBe(d);
  });

  it('stops at ice', () => {
    const s = sampleState();
    const b = s.battle!;
    b.tiles[2 * 8 + 1]!.kind = 'ice';
    b.tiles[2 * 8 + 2]!.kind = 'ice';
    b.tiles[3 * 8 + 2]!.kind = 'ice';
    const groups = chainGroups(b, { x: 0, y: 0 }, 'bolt');
    const reached = groups.flat().filter((e) => e.type === 'chain');
    expect(reached.every((e) => e.type === 'chain' && e.to.y <= 1)).toBe(true);
  });

  it('applies pushes, deaths and tile changes to a copy', () => {
    const s = sampleState();
    const c = cloneState(s);
    apply(c, [
      {
        type: 'push',
        unit: 'd1',
        from: { x: 4, y: 3 },
        to: { x: 3, y: 3 },
        dir: 'W',
        cause: 'gust',
      },
      { type: 'tile', at: { x: 0, y: 0 }, from: 'water', to: 'ice', cause: 'rime' },
      { type: 'death', unit: 'd3', at: { x: 6, y: 4 }, side: 'drowned', def: 'shellback' },
    ]);
    expect(c.battle!.units.find((u) => u.id === 'd1')!.x).toBe(3);
    expect(c.battle!.tiles[0]!.kind).toBe('ice');
    expect(c.battle!.units.some((u) => u.id === 'd3')).toBe(false);
    expect(s.battle!.tiles[0]!.kind).toBe('water');
  });
});
