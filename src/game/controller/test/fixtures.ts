// Test-only fixtures for the controller's tests: the real rules (the same `createRules(content)`
// the game builds its controller on, src/main.ts) and seeded battles on a real content map.

import { FIRST_MAP, loadContent, setupForMap } from '../../../content';
import { createRules } from '../../../rules/index';
import type { BattleSetup, GameState, MapId, RulesApi } from '../../../rules/types';

/** The real rules API on the real content, as the game builds it. */
export function realRules(): RulesApi {
  return createRules(loadContent());
}

/** A seeded standalone battle setup on a real map (the first battle's map by default). */
export function battleSetup(
  seed: string,
  opts: { map?: MapId; glass?: number; glassMax?: number } = {},
): BattleSetup {
  const { map = FIRST_MAP, ...rest } = opts;
  return setupForMap(loadContent(), map, { seed, ...rest });
}

/** A fresh standalone battle (no run) as a GameState, in its deploy phase. */
export function seededBattle(
  rules: RulesApi,
  seed: string,
  opts: { map?: MapId; glass?: number; glassMax?: number } = {},
): GameState {
  return { version: 1, run: null, battle: rules.newBattle(battleSetup(seed, opts)) };
}
