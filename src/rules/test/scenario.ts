// Run one situation line headlessly (shared by the scenario, truth and determinism tests).

import { createRules } from '../index';
import { SITUATIONS, setupOf } from '../situations/fixtures';
import type { GameEvent, GameState } from '../types';
import { TEST_CONTENT } from './content';

export const rules = createRules(TEST_CONTENT);

export function runLine(sIndex: number, lIndex: number) {
  const s = SITUATIONS[sIndex]!;
  const line = s.lines[lIndex]!;
  const start: GameState = { version: 1, run: null, battle: rules.newBattle(setupOf(s, line)) };
  let state = start;
  const events: GameEvent[] = [];
  for (const a of line.actions) {
    const r = rules.applyAction(state, a);
    state = r.state;
    events.push(...r.events);
  }
  return { s, line, start, state, events };
}
