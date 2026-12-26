import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';
import { nextWeather } from './weather-next';

describe('nextWeather (flow15)', () => {
  const content = loadContent();
  const rules = createRules(content);

  it.each(['the-eye', 'sea-wall', 'millrace', 'mill-dam'])(
    'names the card the next turn draws, every turn, through reshuffles (%s)',
    (map) => {
      for (const seed of ['a', 'b', 'c']) {
        if (!content.maps[map]) continue;
        const battle = rules.newBattle(setupForMap(content, map, { seed }));
        let s = rules.autoDeploy({ run: null, battle } as GameState);
        for (let i = 0; i < 12 && s.battle?.phase === 'player'; i++) {
          const before = JSON.stringify([s.battle.almanac, s.battle.rng]);
          const want = nextWeather(s.battle);
          // It reads the state: never moves it.
          expect(JSON.stringify([s.battle.almanac, s.battle.rng])).toBe(before);
          s = rules.applyAction(s, { type: 'endTurn' }).state;
          if (s.battle?.phase !== 'player') break;
          expect(s.battle.almanac.current?.kind).toBe(want);
        }
      }
    },
  );

  it('has no next card on the last turn of a timed battle', () => {
    const battle = rules.newBattle(setupForMap(content, 'sea-wall', { seed: 'p' }));
    const s = rules.autoDeploy({ run: null, battle } as GameState);
    const b = s.battle!;
    expect(nextWeather({ ...b, turnLimit: b.turn })).toBeNull();
  });
});
