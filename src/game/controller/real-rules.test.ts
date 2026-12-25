// The real rules through the controller's soak and replay (P0, the board tells the truth): on
// every Reedwater map, the cached preview equals a fresh preview equals the dispatch result.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules } from '../../rules/index';
import { createRng } from '../../rules/rng';
import { battleState, replay } from './replay';
import { soak } from './testing';

describe('real rules soak', () => {
  const content = loadContent();
  const rules = createRules(content);
  const maps = Object.values(content.maps).filter((m) => m.region === 'reedwater');

  it('covers the Reedwater maps', () => expect(maps.length).toBeGreaterThan(0));

  for (const map of maps) {
    it(`soaks and replays ${map.id}`, () => {
      // kit11: a battle can end in a handful of dispatches, so one game may sample none; the
      // truth checks are counted over the map's six games.
      let truths = 0;
      for (let i = 0; i < 6; i++) {
        const setup = setupForMap(content, map.id, { seed: `soak/${map.id}/${i}` });
        const r = soak(rules, battleState(rules, setup), createRng(`soak-bot/${map.id}/${i}`), {
          sample: 0.5,
        });
        expect(r.outcome).not.toBeNull();
        truths += r.truthsChecked;
        const again = replay(rules, setup, r.actions);
        expect(JSON.stringify(again.state)).toBe(JSON.stringify(r.final));
      }
      expect(truths).toBeGreaterThan(0);
    });
  }
});
