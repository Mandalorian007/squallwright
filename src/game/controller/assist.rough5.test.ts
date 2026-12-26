// rough5 (polish wave 5): the Hint names the Maelstrom's own move, a Drowned thrown into its eye,
// when the board offers one, over chipping the eye with Bolt. kit11: Gust hurls, so the Drowned
// is eaten on the spot when its flight ends against the eye (R-6.7 step 3).

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules, GLASS_MAX } from '../../rules';
import type { GameState, Unit } from '../../rules/types';
import { hintPlan, MAELSTROM_WORTH, RULE_WORTH } from './assist';
import { steadyClock } from './test/steady-clock';

// The Hint's time box would close early on a loaded machine: the full search, every time.
steadyClock();

const content = loadContent();
const rules = createRules(content);

/**
 * The final at deploy, with a fresh brine beetle (3 HP) on (1,4): one tile west of the eye's ring
 * (the eye sits on 3..4 × 3..4, its ring on 2..5). Osric on (0,6) can walk to (0,4) and Gust it
 * east: it flies across the ring and is eaten when it reaches the eye. Wren on (6,4) has walked
 * already (a small search, so the Hint's time box never cuts it) and can Bolt the eye instead.
 * Hesper has already acted: a lance on the eye for 5 is worth more than feeding it, and should
 * be, since eating doesn't hurt the Maelstrom.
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
    x: 1,
    y: 4,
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
      u.id === 'wren'
        ? { ...u, x: 6, y: 4, moved: true }
        : u.id === 'osric'
          ? { ...u, x: 0, y: 6 }
          : u.id === 'hesper'
            ? { ...u, x: 7, y: 0, moved: true, acted: true }
            : u,
    );
  return { ...s0, battle: { ...b, units: [...units, beetle] } };
}

describe('rough5: the Hint feeds the Maelstrom', () => {
  it('weighs a push into the eye above any other boss rule', () => {
    expect(MAELSTROM_WORTH).toBeGreaterThan(RULE_WORTH);
  });

  it('names Osric walking up and throwing the Drowned into the eye, over bolting the eye', () => {
    const s = board();
    // The eye can be hit this turn: the throw has to beat that, not an empty board.
    expect(rules.legalActions(s).some((a) => a.type === 'ability' && a.ability === 'bolt')).toBe(
      true,
    );
    const plan = hintPlan(rules, s)!;
    expect(plan.kind).toBe('step');
    expect(plan.action).toEqual({ type: 'move', unit: 'osric', x: 0, y: 4 });
    expect(plan.follow).toEqual({ type: 'ability', unit: 'osric', ability: 'gust', x: 1, y: 4 });
    expect(plan.gain?.rule).toBe('maelstrom');
    // And the throw really feeds it: the Gust's own events have the eye eat the beetle.
    const moved = rules.previewAction(s, plan.action!).state;
    const eaten = rules
      .previewAction(moved, plan.follow!)
      .events.filter((e) => e.type === 'eaten' && e.unit === 'b9');
    expect(eaten).toHaveLength(1);
  });
});
