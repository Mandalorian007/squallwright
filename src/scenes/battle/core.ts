/**
 * The one object every battle part shares (src/scenes/battle.ts builds it, each battle/*.ts mount
 * fills its section). It holds only what crosses a module line: the scene's state, its four layers
 * and the functions one part calls in another. Anything used by one module stays local to it.
 * Sections are named for the module that sets the member; to change a member, edit that module.
 */

import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import type { ContentText } from '../../content/types';
import type { hintPlan } from '../../game/controller';
import type { DailySetup, GlassTrack } from '../../game/daily';
import type { DailyCard } from '../../game/daily/card';
import type { SwCtx } from '../../game/engine';
import type { RetryOffer } from '../../game/retry';
import type { Tutorial, TutorialCue } from '../../game/tutorial';
import type { FxLayer, Pick, RenderLayer, UiIntent } from '../../game/view';
import type { RngState } from '../../rules/rng';
import type { Situation } from '../../rules/situations/fixtures';
import type {
  AbilityId,
  Action,
  Content,
  GameEvent,
  GameState,
  Preview,
  RulesApi,
  UnitId,
  WeatherKind,
} from '../../rules/types';
import type { HudExtra, HudLayer } from '../../ui';
import type { Barks } from '../../ui/barks';
import type { bindHintButton } from '../../ui/hint';
import type { Intros } from '../../ui/intro-card';
import type { PeekChips, PeekProject, PeekRect } from '../../ui/peek-chips';
import type { BattleDeps, RunSave } from '../battle-deps';
import type { Controller, Selection } from '../battle-model';
import type { EdgeHints } from '../edge-hint';
import type { EventQueue } from '../event-queue';
import type { Gestures, PointerKind } from '../gestures';
import type { PeekTarget } from '../peek';
import type { BattleOptions, BattleProbe, Exit } from './types';

export interface BattleCore {
  // ---- index ----
  ctx: SwCtx;
  opts: BattleOptions;
  // ---- state ----
  content: Content;
  rules: RulesApi;
  doc: Document;
  canvas: HTMLCanvasElement;
  now: () => number;
  situation: Situation | undefined;
  seedText: string;
  daily: DailySetup | null;
  save: RunSave | null;
  words: ContentText | undefined;
  /**
   * An ability's reach as played now (the dim lane under its targets, rime1; the aim line): content
   * plus Long reach on Bolt (refine3 #8, hud3 hook: critic2 saw "1-4 tiles" with 6 lit).
   */
  rangeOf: (a: AbilityId) => { min: number; max: number } | null;
  controller: Controller;
  render: RenderLayer;
  fx: FxLayer;
  ui: HudLayer;
  audio: ReturnType<BattleDeps['createAudio']>;
  queue: EventQueue;
  startState: GameState;
  offs: (() => void)[];
  sel: Selection;
  rewindArmed: boolean;
  paused: boolean;
  ended: boolean;
  state: () => GameState;
  legal: () => Action[];
  /**
   * final5, intro10: a card is up. The board takes no input until it closes, so the card comes
   * before the turn's first tap (never just after it, over the Hint's glow), and the glow and the
   * coach line come after the card is closed. (Its backdrop takes taps; this also holds keys.)
   */
  introPending: () => boolean;
  gameInputLocked: () => boolean;
  // ---- save ----
  freshState: () => GameState;
  initialState: () => GameState;
  restartState: () => GameState;
  // ---- story ----
  /** story13: the heroes' one-liners, and what the last dispatch was played from. */
  barks: Barks | null;
  barkFrom: { action: Action; before: GameState; doom: number } | null;
  /** story17: house hits in an end-turn forecast (a bark knows when a move saved a house). */
  houseDoom: (p: { events: readonly GameEvent[] }) => number;
  /** refine3 #7: the weather kind on the chip at the last settle, to spot a mid-battle change. */
  lastWeather: WeatherKind | null;
  /** Seconds until the weather-change ribbon plays (after the turn's own ribbon); 0 when none. */
  weatherRibbonIn: number;
  weatherRibbonKind: WeatherKind | null;
  hearBark: (s: GameState) => void;
  noteWeather: (s: GameState) => void;
  tickWeatherRibbon: (dt: number) => void;
  // ---- hint ----
  /** D-032 help: the Hint's outline is up (cleared by the next action or selection change). */
  hintOn: boolean;
  /** The wright the board's hint ghost and arrow are drawn for (refine3 #3), or null. */
  hintUnit: string | null;
  hintButton: ReturnType<typeof bindHintButton> | null;
  /** refine4 #2: the plan the last hint showed, and the one whose move was just taken. */
  hintShown: ReturnType<typeof hintPlan>;
  hintAfter: ReturnType<typeof hintPlan>;
  /** refine4 #2: the hinted move was taken; show step 2 once it has played. */
  hintStepTwo: boolean;
  hintHero: string | null;
  showHint: () => void;
  showHintMarks: (plan: ReturnType<typeof hintPlan> | null) => void;
  clearHint: () => void;
  stepTwo: () => void;
  /** gap33b: read the Hint's plan and ★ outlook ahead in idle time (each idle frame; cheap). */
  warmHint: () => void;
  /** gap33b (dev): how long each Hint tap took, ms (the last 50). */
  hintTimes: number[];
  /** gap33b (probe): the read-ahead for the state in hand has finished. */
  hintWarmed: () => boolean;
  /**
   * guard35: the hero the Hint would point at now (`usefulHero`): the one meaning of "something
   * useful to do" that End turn's confirm and the command line share with the Hint's line. null:
   * the Hint says nobody has anything useful left; undefined: no Hint here.
   */
  usefulHero: () => string | null | undefined;
  // ---- tutorial ----
  /** refine2 (words5): a card the first time each kind of Drowned or boss is on the board. */
  intros: Intros | null;
  /** The battle began with the tutorial still to teach. */
  taught: boolean;
  /** Millrace's teaching (null off it, in bot runs, situations and the daily). */
  tutorial: Tutorial | null;
  cue: TutorialCue | null;
  stepTutorial: (preview: Preview | null) => void;
  showCue: (next: TutorialCue | null) => void;
  checkIntros: (s: GameState) => void;
  // ---- end ----
  /** Seconds left before a won run battle moves on to the reward screen; 0 when not waiting. */
  winHold: number;
  /**
   * fix29a (panel23e #3): a won daily or replay holds its result panel for the same beat (s
   * left, then `go` opens it and records the end); null when not waiting.
   */
  resultHold: { left: number; go: () => void } | null;
  /** bossfeel15: a tap skipped the boss set-piece: go on as soon as the battle settles. */
  skipFall: boolean;
  bossWin: (s: GameState) => boolean;
  /** A boss battle won by the playback now running, on its way to the run's own screen. */
  bossFallNow: () => boolean;
  /** Where the result panel's Continue goes, once the battle has ended. */
  onward: Exit | null;
  /** D-032: what a loss of this battle offers ("Try again"), fixed at its start. */
  retry: RetryOffer;
  /** The lost battle's start, while the loss panel offers to play it again. */
  retryState: GameState | null;
  /**
   * A loss that offered a retry is not over until the player says so: "Give up run" reports it
   * (Stormwatch) and empties the slot; "Try again" leaves nothing to report (D-032).
   */
  pendingEnd: (() => void) | null;
  /** The daily's glass per turn (the share text's row), its record and its card. */
  track: GlassTrack | null;
  dailyCard: DailyCard | null;
  battleOver: (s: GameState) => void;
  tagDaily: (d: DailySetup) => void;
  exit: (to: Exit) => void;
  // ---- playback ----
  /** Houses hit in the turn now playing (the HUD keeps the same count for its loss panel). */
  turnHits: number;
  fastPlayback: boolean;
  /** Pointers pressed down during the Drowned turn and not yet lifted (hold to fast-forward). */
  held: Set<number>;
  /** The bot's dice, per battle: a run's battle by its place in the run, so a seed replays. */
  botRng: RngState;
  history: { action: Action; events: number; seconds: number }[];
  /** The last dispatch's beats (probe `beats()`). */
  beatLog: { types: string[]; seconds: number }[];
  mismatches: string[];
  latency: { handler: number[]; frame: number[]; interval: number[] };
  /** Unpaused seconds since the battle began on this page (Stormwatch's `play_seconds`). */
  liveSeconds: number;
  /** The Drowned-act playback speed: the HUD saves it; read once at battle start (D-021). */
  drownedSpeed: 1 | 2;
  settledEvents: readonly GameEvent[];
  mark: (t0: number) => void;
  dispatch: (action: Action) => GameEvent[];
  onSettled: (s: GameState) => void;
  updateScene: (dt: number) => void;
  renderScene: (frame: Frame, _camera: Camera, alpha: number) => void;
  // ---- input ----
  lastDevice: PointerKind;
  armedAt: { px: number; py: number } | null;
  /**
   * What the inspect card is open on. The card is words about the state, so it is read again
   * whenever the state settles (qa: an open Anchor card kept last turn's chain into the next).
   */
  inspected: Pick | null;
  inspect: (pick: Pick | null) => void;
  /**
   * camera17 (panel16 itb #6: "taps get eaten"): the playback running is the player's own action
   * (a move, a cast, an undo), not the Drowned's turn, and when it began. A board tap made during
   * it is held (`tapAfter`) and runs once it settles, instead of being refused: the first tap on
   * a hero right after her move used to do nothing. The board no longer moves (D-030d), so the
   * held point still names the tile the player saw.
   */
  ownPlay: boolean;
  tapAfter: (() => void) | null;
  wouldDoNothing: (a: Action) => boolean;
  gestures: Gestures;
  onBack: () => void;
  // ---- selection ----
  showPreview: (p: Preview | null) => void;
  abilityName: (a: NonNullable<Selection['ability']>) => string;
  wrightName: (id: string) => string;
  /** Mirror the selection on the board and HUD; preview the armed action from the cache. */
  missNote: string | null;
  cueFresh: boolean;
  applySelection: (next: Selection, _focus?: boolean) => void;
  disarm: () => void;
  showHelp: () => void;
  showForecast: (s: GameState) => void;
  // ---- peek ----
  /** clarity12: the chips over the picked hero's live targets (null in tests without a DOM). */
  peekChips: PeekChips | null;
  peekAt: PeekProject;
  /**
   * hud17: what a peek chip keeps off: every standing unit's body (the acting hero's first of
   * all), and the plates and badges in the same layer.
   */
  peekAvoid: () => PeekRect[];
  peekHint: (line: string | null) => string | null;
  /** guide17: can this hero do some good this turn (cached per state, scenes/guide-truth)? */
  canHelpNow: (state: GameState, unit: UnitId) => boolean;
  hurtWrights: (events: readonly GameEvent[]) => { unit: string; damage: number }[];
  peekNow: () => PeekTarget[];
  // ---- camera ----
  /**
   * D-031: a side corner tile the crop (or a drag) leaves partly off the screen, holding a unit,
   * a threatened house or a lit tile, gets a chevron on that screen edge. Checked a few times a
   * second, not every frame: it is a hint, and the check allocates a little.
   */
  edges: EdgeHints | null;
  edgeTick: () => void;
  // ---- intents ----
  onIntent: (i: UiIntent) => void;
  onExtra: (e: HudExtra) => void;
  openPause: () => void;
  // ---- scene ----
  probe: BattleProbe;
  enterScene: () => void;
  exitScene: () => void;
}
