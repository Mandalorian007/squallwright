/**
 * Real runs (R-14, D-024) for the scenes: start one, say where a saved state opens, label it for
 * the title's Continue, and decide which battle the tutorial teaches. Pure; no DOM.
 *
 * The run itself lives in the rules (`newRun`, the run actions, `settleBattle`); this file only
 * reads it.
 */

import type { ContentPack } from '../content';
import { t } from '../content/copy';
import { FIRST_HERO, FIRST_REGION as OPENING_REGION } from '../content/registry';
import type {
  Action,
  DifficultyId,
  GameState,
  MapId,
  RegionId,
  RulesApi,
  UpgradeId,
  WrightId,
} from '../rules/types';
import { progressOf } from './run/view';

/** The region a dev battle (`?scene=battle`) opens in: the gentlest, where Millrace lives. */
export const FIRST_REGION: RegionId = OPENING_REGION;

/** A new standard run at its region map (stage `chooseRegion`), at `difficulty` (difficulty20). */
export function newRunState(
  rules: Pick<RulesApi, 'newRun'>,
  seed: string,
  difficulty?: DifficultyId,
  extras?: readonly UpgradeId[],
): GameState {
  return rules.newRun({
    seed,
    mode: 'standard',
    date: null,
    ...(difficulty ? { difficulty } : {}),
    ...(extras && extras.length > 0 ? { extras } : {}),
  });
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

/**
 * cont34 (panel23i-b #2): what the title's Continue opens for a saved state, and the words on
 * it, from one place, so the label and the place it opens can never disagree. `mapId` and `turn`
 * name the battle it opens (null on the run's screens). Null when the state holds nothing to
 * continue.
 */
export interface ContinuePlan {
  scene: 'battle' | 'run';
  /** "The Reedwater, battle 2 of 4"; null for a save with no run to name (a plain Continue). */
  label: string | null;
  mapId: MapId | null;
  turn: number | null;
}

export function continuePlan(content: ContentPack, state: GameState | null): ContinuePlan | null {
  if (!state || (!state.run && !state.battle)) return null;
  const scene = sceneFor(state);
  const b = scene === 'battle' ? state.battle : null;
  return {
    scene,
    label: runLabel(content, state),
    mapId: b?.mapId ?? null,
    turn: b?.turn ?? null,
  };
}

/**
 * cont34: whether a battle scene writes the player's run slot. Only a run's own battle does: a
 * replay from the Battles list (or "One more?", "Replay for ★★★"), the Daily Squall (PD-D5),
 * situations and bot battles never touch it, so Continue still opens the run after any of them.
 */
export function keepsRunSave(o: {
  situation?: unknown;
  bot?: boolean;
  daily?: unknown;
  noSave?: boolean;
}): boolean {
  return !o.situation && !o.bot && !o.daily && !o.noSave;
}

/** The run is over (won or lost): its end screen is the last thing it shows. */
export function runOver(state: GameState | null): boolean {
  const stage = state?.run?.stage;
  return stage === 'won' || stage === 'lost';
}

/**
 * "The Reedwater, battle 2 of 3" for the title's Continue ("battle 1 won" on the reward screen); "1 of 4 regions held" between regions.
 * Null when the state holds no run (an old single-battle save: Continue has no place to name).
 */
export function runLabel(content: ContentPack, state: GameState | null): string | null {
  const run = state?.run;
  if (!run) return null;
  if (run.stage === 'won' || run.stage === 'lost') return t('flow.label.end');
  const p = progressOf(content, run);
  if (run.stage === 'chooseRegion' || !p.regionName) {
    return t('flow.regionsHeld', { done: p.regionsDone, total: p.regionsTotal });
  }
  if (run.stage === 'upgrade') return t('flow.label.upgrade', { region: p.regionName });
  // Waiting on the battle-won screen: name the battle just won, not the one after it.
  if (run.stage === 'reward') {
    return t('flow.label.reward', {
      region: p.regionName,
      n: p.pips.filter((x) => x.state === 'done').length,
    });
  }
  // es37 (panel23l-b #5): the region's last battle is its boss, and the label says so, as the
  // region map ("2 battles · the last is the boss") and the run's "Continue: the boss" do.
  return t(p.boss ? 'flow.label.boss' : 'flow.label.battle', {
    region: p.regionName,
    battle: p.battleLabel ?? '',
  });
}

/**
 * The map the tutorial teaches on (D-023, PD-RW1): a run's first battle, because a first-time
 * player meets that battle first; otherwise Millrace. A first-timer's run puts Millrace there
 * (`tutorialRunBattle`, D-030a). The tutorial stops for good once the battle it taught is won;
 * lost, it is played again and taught again.
 */
export function tutorialMap(state: GameState, fallback: MapId): MapId {
  const run = state.run;
  const b = state.battle;
  if (run && b && run.regionsDone.length === 0 && run.battleIndex === 0) return b.mapId;
  return fallback;
}

/**
 * The map a first-timer's run opens on (D-030a): Millrace, built to teach, with one house in
 * reach on turn 1. Its other battles are the ones the shuffle drew.
 */
export const TUTORIAL_MAP: MapId = 'millrace';

/**
 * flow15 (panel: the throw lesson landed in the Dredger fight): the Reedwater runs three short
 * battles before its boss, one lesson each, in this order. Millrace teaches Wren's Bolt; Sluice's
 * ice and chasm suit Osric's throw; Reedbeds' wet lines suit Hesper's Rime. Then the Dredger.
 */
export const TUTORIAL_MAPS: readonly MapId[] = [TUTORIAL_MAP, 'sluice', 'reedbeds'];

/** roster16: the heroes a tutorial run starts with. Wren alone: move and Bolt, nothing else. */
export const TUTORIAL_PARTY: readonly WrightId[] = [FIRST_HERO];

/**
 * A new run already in its first battle, on the tutorial map (D-030a): `firstRunBattle` with the
 * Reedwater's maps reordered so the lesson maps come first, in `TUTORIAL_MAPS` order. Only the
 * order changes: the list keeps its length and its boss.
 */
export function tutorialRunBattle(
  rules: Pick<RulesApi, 'newRun' | 'applyAction'>,
  seed: string,
  difficulty?: DifficultyId,
): GameState {
  const run = newRunState(rules, seed, difficulty);
  const r = run.run!;
  const maps = r.regionMaps[FIRST_REGION];
  if (maps && maps.length > 0) {
    const boss = maps[maps.length - 1]!;
    const fights = maps.slice(0, -1);
    const lessons = TUTORIAL_MAPS.slice(0, Math.max(1, fights.length));
    const rest = fights.filter((m) => !lessons.includes(m));
    const next = [...lessons, ...rest].slice(0, Math.max(1, fights.length));
    r.regionMaps = { ...r.regionMaps, [FIRST_REGION]: [...next, boss] };
  }
  // roster16 (R-14.1a): the tutorial run opens with Wren alone; Osric joins for battle 2,
  // Hesper for battle 3 (`growParty`).
  r.party = [...TUTORIAL_PARTY];
  return rules.applyAction(run, { type: 'chooseRegion', region: FIRST_REGION }).state;
}

/** The battle is a standard run's first: no region held yet, the region's first battle. */
export function isRunBattleOne(state: GameState | null): boolean {
  const run = state?.run;
  return (
    !!run &&
    run.mode === 'standard' &&
    run.region !== null &&
    run.regionsDone.length === 0 &&
    run.battleIndex === 0 &&
    !!state?.battle
  );
}

/**
 * The state a standard run's first battle began from (D-030a, "Try this battle again"): the run
 * as `newRun` made it (full glass, nothing won), with the same maps, back in that battle's deploy.
 * Null for any other battle. Pure: the same run always gives the same start.
 */
export function battleOneStart(
  rules: Pick<RulesApi, 'newRun' | 'applyAction'>,
  state: GameState,
): GameState | null {
  if (!isRunBattleOne(state)) return null;
  const run = state.run!;
  const fresh = rules.newRun({ seed: run.seed, mode: 'standard', date: null });
  const start: GameState = {
    ...fresh,
    run: {
      ...fresh.run!,
      regionMaps: structuredClone(run.regionMaps),
      // roster16: a retry keeps the party the battle began with (Wren alone in the tutorial).
      ...(run.party ? { party: run.party.slice() } : {}),
      // difficulty20: and the level the run plays at.
      ...(run.difficulty ? { difficulty: run.difficulty } : {}),
      // unlocks21: and the extra upgrades its pool held.
      ...(run.extras ? { extras: run.extras.slice() } : {}),
    },
  };
  return rules.applyAction(start, { type: 'chooseRegion', region: run.region! }).state;
}
