// The real content pack through the rules: a Reedwater map plays to an end (D-015).

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from './index';
import { createRng, nextInt } from './rng';
import type { GameState } from './types';

describe('real content', () => {
  const content = loadContent();
  const rules = createRules(content);

  it('runs millrace through newBattle with a seeded random walk to an end', () => {
    for (let i = 0; i < 20; i++) {
      const battle = rules.newBattle(setupForMap(content, 'millrace', { seed: `millrace/${i}` }));
      expect(battle.phase).toBe('deploy');
      expect(battle.units.filter((u) => u.side === 'wright')).toHaveLength(3);
      let state: GameState = { version: 1, run: null, battle };
      const rng = createRng(`walk/${i}`);
      for (
        let n = 0;
        n < 400 && state.battle?.phase !== 'won' && state.battle?.phase !== 'lost';
        n++
      ) {
        const legal = rules.legalActions(state).filter((a) => a.type !== 'rewind');
        const a = legal[nextInt(rng, 0, legal.length - 1)]!;
        state = rules.applyAction(state, a).state;
      }
      expect(['won', 'lost']).toContain(state.battle?.phase);
    }
  });
});
