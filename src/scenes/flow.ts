/**
 * Real runs (R-14, D-024) for the scenes: start one, say where a saved state opens, label it for
 * the title's Continue, and decide which battle the tutorial teaches. Pure; no DOM.
 *
 * The run itself lives in the rules (`newRun`, the run actions, `settleBattle`); this file only
 * reads it.
 */

import type { ContentPack } from '../content';
import type { Action, GameState, MapId, RegionId, RulesApi } from '../rules/types';
import { progressOf } from './run/view';

/** The region a dev battle (`?scene=battle`) opens in: the gentlest, where Millrace lives. */
export const FIRST_REGION: RegionId = 'reedwater';

/** A new standard run at its region map (stage `chooseRegion`). */
export function newRunState(rules: Pick<RulesApi, 'newRun'>, seed: string): GameState {
  return rules.newRun({ seed, mode: 'standard', date: null });
}

/**
 * A new run already in its first battle, in `region` if it is open (else the first open region).
 * For the dev route `?scene=battle` and the battle scene's fallback.
 */
export function firstRunBattle(
  rules: Pick<RulesApi, 'newRun' | 'legalActions' | 'applyAction'>,
  seed: string,
  region: RegionId = FIRST_REGION,
): GameState {
  const run = newRunState(rules, seed);
  const legal = rules.legalActions(run);
  const pick =
    legal.find((a) => a.type === 'chooseRegion' && a.region === region) ??
    legal.find((a) => a.type === 'chooseRegion');
  if (!pick) throw new RangeError('a new run has no region to choose');
  return rules.applyAction(run, pick as Action).state;
}

/** Which scene a state belongs to: the battle while one is being fought, else the run's screens. */
export function sceneFor(state: GameState): 'battle' | 'run' {
  if (state.run) return state.run.stage === 'battle' && state.battle ? 'battle' : 'run';
  return 'battle';
}

/** The run is over (won or lost): its end screen is the last thing it shows. */
export function runOver(state: GameState | null): boolean {
  const stage = state?.run?.stage;
  return stage === 'won' || stage === 'lost';
}

/**
 * "The Reedwater, battle 2 of 3" for the title's Continue; "1 of 4 regions held" between regions.
 * Null when the state holds no run (an old single-battle save: Continue has no place to name).
 */
export function runLabel(content: ContentPack, state: GameState | null): string | null {
  const run = state?.run;
  if (!run) return null;
  if (run.stage === 'won' || run.stage === 'lost') return 'the end of the run';
  const p = progressOf(content, run);
  if (run.stage === 'chooseRegion' || !p.regionName) {
    return `${p.regionsDone} of ${p.regionsTotal} regions held`;
  }
  if (run.stage === 'upgrade') return `${p.regionName}, a charge core`;
  return `${p.regionName}, ${p.battleLabel}`;
}

/**
 * The map the tutorial teaches on (D-023, PD-RW1): a run's first battle, whatever the Reedwater
 * drew for it, because a first-time player meets that battle first; otherwise Millrace.
 * The tutorial stops for good once the battle it taught ends, so it teaches one battle only.
 */
export function tutorialMap(state: GameState, fallback: MapId): MapId {
  const run = state.run;
  const b = state.battle;
  if (run && b && run.regionsDone.length === 0 && run.battleIndex === 0) return b.mapId;
  return fallback;
}
