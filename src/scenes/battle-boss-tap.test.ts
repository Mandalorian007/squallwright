import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from '../rules';
import type { Action, GameState } from '../rules/types';
import { actionUnder, resolveTap, type Selection } from './battle-model';

/**
 * qa P0: a tap on a size-2 boss comes back from `render.pick` as the unit, at its origin tile.
 * A wright lined up with the footprint's other row or column has legal targets under the boss
 * but not at the origin, and no tap could reach them: the Anchor, the Maelstrom and the Engine
 * could not be bolted from half the lines.
 */
describe('battle-model: a tap on a size-2 boss', () => {
  const content = loadContent();
  const rules = createRules(content);
  const start = (): GameState => {
    let s: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle(setupForMap(content, 'blowhole', { seed: 'qa-boss-tap' })),
    };
    s = rules.applyAction(s, { type: 'confirmDeploy' }).state;
    // Wren steps to (2,4): west of the Anchor's south row. The Anchor stands on (3,3)-(4,4).
    return rules.applyAction(s, { type: 'move', unit: 'wren', x: 2, y: 4 }).state;
  };
  const sel: Selection = { unit: 'wren', ability: 'bolt', armed: null, auto: true };
  const onBoss = { kind: 'unit', unit: 'd1', x: 3, y: 3 } as const;
  const isBolt = (a: Action | undefined) =>
    a?.type === 'ability' && a.unit === 'wren' && a.ability === 'bolt';

  it('has legal bolts under the boss, none of them at its origin', () => {
    const s = start();
    const anchor = s.battle!.units.find((u) => u.id === 'd1')!;
    expect([anchor.x, anchor.y, anchor.size]).toEqual([3, 3, 2]);
    const bolts = rules.legalActions(s).filter(isBolt) as Extract<Action, { type: 'ability' }>[];
    expect(bolts.some((a) => a.x === 3 && a.y === 4)).toBe(true);
    expect(bolts.some((a) => a.x === 3 && a.y === 3)).toBe(false);
  });

  it('arms the bolt on the footprint tile the wright can reach', () => {
    const s = start();
    const r = resolveTap(s, rules.legalActions(s), sel, onBoss, 'touch');
    expect(r.kind).toBe('arm');
    if (r.kind !== 'arm') return;
    expect(r.action).toMatchObject({ type: 'ability', ability: 'bolt', x: 3, y: 4 });
    // The second tap on the boss confirms it.
    const again = resolveTap(s, rules.legalActions(s), r.sel, onBoss, 'touch');
    expect(again).toMatchObject({ kind: 'dispatch', action: r.action });
  });

  it('hovering the boss previews the same action', () => {
    const s = start();
    expect(actionUnder(rules.legalActions(s), sel, s, onBoss)).toMatchObject({ x: 3, y: 4 });
  });

  it('still prefers the origin tile when that is legal', () => {
    let s = start();
    s = rules.applyAction(s, { type: 'undoMove', unit: 'wren' }).state;
    s = rules.applyAction(s, { type: 'move', unit: 'wren', x: 2, y: 3 }).state;
    const r = resolveTap(s, rules.legalActions(s), sel, onBoss, 'touch');
    expect(r).toMatchObject({ kind: 'arm', action: { x: 3, y: 3 } });
  });
});
