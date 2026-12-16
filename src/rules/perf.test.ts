// Perf budget (brief item 6): legalActions plus a previewAction for every legal action, on a busy
// board, in under 8 ms. Best of several runs, so a busy machine doesn't make it flaky.

import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { createRules } from './index';
import { TEST_CONTENT } from './test/content';
import { walkBattle } from './test/walk';
import type { GameState } from './types';

const rules = createRules(TEST_CONTENT);

/** The player-phase state with the most units (then legal actions) seen across a few walks. */
function busyBoard(): GameState {
  let best: GameState | null = null;
  let bestScore = -1;
  for (let i = 0; i < 40; i++) {
    walkBattle(`perf/${i}`, TEST_CONTENT.maps['marsh-b']!, {
      onStep: ({ after }) => {
        const b = after.battle!;
        if (b.phase !== 'player') return;
        const score = b.units.length * 1000 + rules.legalActions(after).length;
        if (score > bestScore) {
          best = after;
          bestScore = score;
        }
      },
    });
  }
  return best!;
}

describe('perf', () => {
  it('legalActions + previewAction for each legal action takes under 8 ms on a busy board', () => {
    const state = busyBoard();
    let count = 0;
    const once = () => {
      const t0 = performance.now();
      const legal = rules.legalActions(state);
      for (const a of legal) rules.previewAction(state, a);
      count = legal.length;
      return performance.now() - t0;
    };
    for (let i = 0; i < 5; i++) once(); // warm up the JIT
    const times = Array.from({ length: 15 }, once).sort((a, b) => a - b);
    const ms = times[0]!;
    console.log(
      `perf: ${state.battle!.units.length} units, ${count} legal actions, best ${ms.toFixed(2)} ms, median ${times[7]!.toFixed(2)} ms`,
    );
    expect(state.battle!.units.length).toBeGreaterThanOrEqual(8);
    expect(ms).toBeLessThan(8);
  });
});
