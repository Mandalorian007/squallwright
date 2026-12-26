// The casual contracts other lanes code against (D-032): suggestAction, autoDeploy, starsFor.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules, GLASS_MAX, starsFor } from '../../rules';
import type { GameState } from '../../rules/types';
import { suggestAction } from './bot';

const content = loadContent();
const rules = createRules(content);
const J = (x: unknown) => JSON.stringify(x);

const battle = (map: string, seed: string): GameState => ({
  version: 1,
  run: null,
  battle: rules.newBattle(setupForMap(content, map, { seed, glassMax: GLASS_MAX })),
});

describe('starsFor', () => {
  it('3 stars for no house hit, 2 for one, 1 for more', () => {
    expect([0, 1, 2, 5].map(starsFor)).toEqual([3, 2, 1, 1]);
  });
});

describe('autoDeploy', () => {
  it('places the wrights on deploy tiles and starts the first turn, the same way every time', () => {
    for (const map of ['millrace', 'the-stair', 'reed-maze', 'the-eye']) {
      const s = battle(map, 'auto');
      expect(s.battle!.phase).toBe('deploy');
      const out = rules.autoDeploy(s);
      expect(out.battle!.phase, map).toBe('player');
      expect(J(rules.autoDeploy(s)), map).toBe(J(out));
      // Outside the deploy phase it changes nothing.
      expect(J(rules.autoDeploy(out)), map).toBe(J(out));
    }
  });
});

describe('suggestAction', () => {
  it('is null outside a player turn', () => {
    expect(suggestAction({ version: 1, run: null, battle: null })).toBeNull();
    expect(suggestAction(battle('millrace', 'h'))).toBeNull();
  });

  it('always names a legal action, the same one each time, and plays a battle to its end', () => {
    let slowest = 0;
    for (const map of ['millrace', 'blowhole', 'still-pool', 'the-eye']) {
      let s = rules.autoDeploy(battle(map, 'hint'));
      for (let i = 0; i < 200 && s.battle!.phase === 'player'; i++) {
        // CPU time, not wall time (gatefast): on a loaded machine a call can wait for a core far
        // longer than it computes, and that wait is the machine's, not the Hint's.
        const t = process.cpuUsage();
        const a = suggestAction(s, rules);
        const used = process.cpuUsage(t);
        slowest = Math.max(slowest, (used.user + used.system) / 1000);
        expect(a, map).not.toBeNull();
        expect(J(suggestAction(s, rules)), map).toBe(J(a));
        expect(rules.legalActions(s).map(J), map).toContain(J(a));
        s = rules.applyAction(s, a!).state;
      }
      expect(['won', 'lost'], map).toContain(s.battle!.phase);
    }
    // The contract is 50 ms on a phone; a test machine gets a wide margin over that.
    expect(slowest).toBeLessThan(250);
    console.info(`suggestAction slowest: ${slowest.toFixed(1)} ms`);
  });
});
