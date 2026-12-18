// rough5 (polish wave 5): the Hint names the Maelstrom's own move, a Drowned pushed into its ring,
// when the board offers one, over chipping the eye with Bolt or Rime.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules, GLASS_MAX } from '../../rules';
import type { GameState, Unit } from '../../rules/types';
import { hintPlan, MAELSTROM_WORTH, RULE_WORTH } from './assist';

const content = loadContent();
const rules = createRules(content);

/**
 * The final at deploy, with a fresh brine beetle (3 HP) on (2,1): one tile north of the eye's
 * ring (the eye sits on 3..4 × 3..4, its ring on 2..5). Osric on (0,1) can walk to (2,0) and
 * Gust it south onto (2,2), where the eye eats it in the coming turn. Wren and Hesper stand where
 * they can hit the eye instead (Bolt or Rime for 3).
 */
function board(): GameState {
  const s0 = rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, 'the-eye', { seed: 'a', glassMax: GLASS_MAX })),
  });
  const b = s0.battle!;
  const eye = b.units.find((u) => u.def === 'maelstrom')!;
  const beetle: Unit = {
    ...eye,
    id: 'b9',
    def: 'beetle',
    size: 1,
    x: 2,
    y: 1,
    hp: 3,
    maxHp: 3,
    order: 9,
    intent: null,
    phase: 1,
  };
  // Only the eye and the beetle: whatever else surfaced on turn 1 is taken off.
  const units = b.units
    .filter((u) => u.side === 'wright' || u === eye)
    .map((u) =>
      u.id === 'osric' ? { ...u, x: 0, y: 1 } : u.id === 'hesper' ? { ...u, x: 0, y: 4 } : u,
    );
  return { ...s0, battle: { ...b, units: [...units, beetle] } };
}

describe('rough5: the Hint feeds the Maelstrom', () => {
  it('weighs a push into the eye above any other boss rule', () => {
    expect(MAELSTROM_WORTH).toBeGreaterThan(RULE_WORTH);
  });

  it('names Osric walking up and pushing the Drowned into the ring, over hitting the eye', () => {
    const s = board();
    // The eye can be hit this turn: the push has to beat that, not an empty board.
    expect(
      rules
        .legalActions(s)
        .some((a) => a.type === 'ability' && (a.ability === 'bolt' || a.ability === 'rime')),
    ).toBe(true);
    const plan = hintPlan(rules, s)!;
    expect(plan.kind).toBe('step');
    expect(plan.action).toEqual({ type: 'move', unit: 'osric', x: 2, y: 0 });
    expect(plan.follow).toEqual({ type: 'ability', unit: 'osric', ability: 'gust', x: 2, y: 1 });
    expect(plan.gain?.rule).toBe('maelstrom');
    // And the push really feeds it: after the Gust, the coming turn eats the beetle.
    const moved = rules.previewAction(s, plan.action!).state;
    const pushed = rules.previewAction(moved, plan.follow!).state;
    const eaten = rules
      .forecastTurn(pushed)
      .events.filter((e) => e.type === 'eaten' && e.unit === 'b9');
    expect(eaten).toHaveLength(1);
  });
});
