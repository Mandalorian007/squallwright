/**
 * The battle scene's public types (BattleOptions, BattleProbe, BattleScene, BattleEndInfo) and
 * `Exit`, where a battle goes when it ends. src/scenes/battle.ts re-exports them.
 */

import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import type { DailySetup } from '../../game/daily';
import type { Pick } from '../../game/view';
import type { Action, GameEvent, GameState } from '../../rules/types';
import type { Selection } from '../battle-model';

export interface BattleOptions {
  /** `?seed=`: the battle seed. */
  seed: number | null;
  /** `?situation=1..9`: a rules situation, played from its start (best line's setup). */
  situation: number | null;
  /** `?bot=1`: the controller's bot plays. */
  bot?: boolean;
  /** Never open the run save, even played by hand (dev `?scene=maps&hand=1`). */
  noSave?: boolean;
  /** Ignore the save and begin a new run's first battle (dev `?scene=battle` only). */
  fresh?: boolean;
  /**
   * Start from this state: a run's battle (the run scene opened it, or the title's Continue).
   * Absent: resume the saved battle, or begin a new run's first Reedwater battle (dev routes).
   */
  start?: GameState;
  /**
   * The Daily Squall (D-014, D-023): play this setup; no run save, no tutorial; at the end the
   * result is recorded and the daily card shows on the result panel, and Continue goes to the
   * title.
   */
  daily?: DailySetup;
  /** levels21: a replay from the Battles list (`start`, `noSave`): no tutorial; Continue replays. */
  replay?: boolean;
  /**
   * Leave the battle. `run` carries a run's state once its battle is over (the run scene shows
   * the reward or the run's end); `restart` plays the same battle anew (a situation, the daily).
   */
  /**
   * The battle is over (won or lost), once, as its result shows: Stormwatch's report (main.ts,
   * D-028). Not called for situations or bots unless the caller passes it; `tutorial` says the
   * battle taught (Millrace's first play), `daily` names the squall and its attempt.
   */
  onEnded?(state: GameState, info: BattleEndInfo): void;
  onExit?(
    to:
      | { kind: 'title' }
      /** `lastHits` (D-030b): houses hit in the turn that ended a lost battle, for the run's end. */
      | { kind: 'run'; state: GameState; lastHits?: number }
      | { kind: 'restart'; state: GameState },
  ): void;
}

/** What `BattleOptions.onEnded` is told besides the final state. */
export interface BattleEndInfo {
  /** Seconds the battle was played on this page, paused time left out. */
  playSeconds: number;
  /** The battle taught (the tutorial was not yet finished when it began). */
  tutorial: boolean;
  /** The Daily Squall: its UTC date and which attempt on that date (1 on the first). */
  daily: { date: string; attempt: number } | null;
}

/** What the dev probe (`window.__sw.battle`) can see and do. Plain reads; dev only. */
export interface BattleProbe {
  state(): GameState;
  legal(): Action[];
  /** Dispatch through the scene exactly as input would; refuses an action not in legal(). */
  dispatch(action: Action): GameEvent[];
  busy(): boolean;
  paused(): boolean;
  selection(): Selection;
  /** flow15: the action the last Hint pointed at (it never arms it), for tests and the bot. */
  hinted(): Action | null;
  /** gap33b: how long each Hint tap took, ms (dev; the last 50). */
  hintTimes(): number[];
  /** gap33b: the Hint's read-ahead for the state in hand has finished. */
  hintWarmed(): boolean;
  /** Client (page) coordinates of a tile's centre, for taps in the tests. */
  screenOf(x: number, y: number): { x: number; y: number };
  /** fix29b: a unit's body on screen (client px), or null. */
  bodyOf(unit: string): { x: number; y: number; w: number; h: number } | null;
  /** fix29b: what a tap at this client point picks. */
  pickAt(x: number, y: number): Pick | null;
  skip(): void;
  /**
   * Input-to-highlight timings, ms: in the handler, and to the next rendered frame. `interval`
   * pairs each `frame` sample with the length of the frame it landed in (render to render), so a
   * test can judge the latency against this page's own frame rate at that moment.
   */
  latency(): { handler: number[]; frame: number[]; interval: number[] };
  /** Every dispatch this scene made: the action, its event count, the playback length (s). */
  history(): { action: Action; events: number; seconds: number }[];
  /**
   * The last dispatch's beats as the queue played them (pace7): each group's event types and its
   * length in queue seconds (before the Drowned pace and speed divide it).
   */
  beats(): { types: string[]; seconds: number }[];
  mismatches(): string[];
  zoom(): number;
  speed(): number;
  /** story13: the bark showing now, or null. */
  bark(): string | null;
}

/** Where a battle goes when it ends (BattleOptions.onExit's argument). */
export type Exit = Parameters<NonNullable<BattleOptions['onExit']>>[0];

export interface BattleScene extends Scene<unknown, Frame, Camera> {
  readonly probe: BattleProbe;
}
