// The board tells the truth: replaying each action's events onto the state before it gives the
// state the rules returned (positions, HP, tiles, glass, status, intents, visible spawn marks).

import { describe, expect, it } from 'vitest';
import { SITUATIONS } from './situations/fixtures';
import { replay, visible } from './test/applier';
import { TEST_CONTENT } from './test/content';
import { rules, runLine } from './test/scenario';
import { ALL_UPGRADES, walkBattle } from './test/walk';
import type { Action, BattleState, GameEvent } from './types';

function check(before: BattleState, action: Action, after: BattleState, events: GameEvent[]) {
  const got = visible(replay(TEST_CONTENT, before, events));
  const want = visible(after);
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    expect({ action, ...got }).toEqual({ action, ...want });
  }
}

describe('event truth', () => {
  it('replays every situation line', () => {
    SITUATIONS.forEach((s, i) => {
      s.lines.forEach((_, j) => {
        let state = runLine(i, j).start;
        for (const a of s.lines[j]!.actions) {
          const r = rules.applyAction(state, a);
          check(state.battle!, a, r.state.battle!, r.events);
          state = r.state;
        }
      });
    });
  });

  it('replays 120 random battles on every test map, with and without upgrades', () => {
    const maps = Object.values(TEST_CONTENT.maps);
    let steps = 0;
    for (let i = 0; i < 120; i++) {
      const map = maps[i % maps.length]!;
      walkBattle(`truth/${i}`, map, {
        upgrades: i % 2 ? ALL_UPGRADES : [],
        cap: 300,
        onStep: ({ before, action, after, events }) => {
          steps++;
          check(before.battle!, action, after.battle!, events);
        },
      });
    }
    expect(steps).toBeGreaterThan(3000);
  });
});
