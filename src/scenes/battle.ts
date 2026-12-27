/**
 * The battle scene (docs/archive/workstreams/battle.md; C10, C11; D-012, D-014). It is the integrator:
 * it builds content, rules and the controller, the four view layers, and drives them.
 *
 *   input ─> resolveTap (battle-model) ─> controller.dispatch ─> event queue ─> layers ─> sync
 *
 * - Input is touch first (D-012): a move is one tap (Undo is unlimited, taps2); an ability is
 *   two taps on the same target (the first previews, the second fires) or a tap then Confirm;
 *   a mouse click acts at once because hovering already previewed. Drag pans, pinch
 *   zooms, hold sees through, tapping the sea zooms out. Gestures never count as taps
 *   (gestures.ts). Only actions from `controller.legal()` are ever dispatched.
 * - While events play, game input is locked; skip, pause, the camera and hold stay live.
 * - The run slot is saved after every action (C8), so a reload resumes exactly (D-014).
 * - Dev: every dispatch is checked against its events (event-shadow.ts) and a mismatch is a
 *   console error; `probe` is exposed as `window.__sw.battle` by main.ts.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { createSaveStore } from '@thunderclap-engine/engine/save';
import { sting } from '../audio/stings';
import { type ContentPack, FIRST_MAP, setupForMap } from '../content';
import { t } from '../content/copy';
import { deployed } from '../game/casual';
import {
  discard,
  hintPlan,
  restartTurn,
  resume,
  turnTouched,
  undoStep,
  writeSave,
} from '../game/controller';
import { battleState } from '../game/controller/replay';
import {
  createDailySave,
  createGlassTrack,
  type DailySave,
  type DailySetup,
  dailyResult,
  type GlassTrack,
  readRecord,
  recordResult,
  streaks,
  utcDateKey,
} from '../game/daily';
import { type DailyCard, mountDailyCard } from '../game/daily/card';
import type { SwCtx } from '../game/engine';
import { onBackground, onForeground, savedRun } from '../game/mobile';
import {
  addRetrySeconds,
  forgetStart,
  keepStart,
  type RetryOffer,
  type RetryRecord,
  type RetryStore,
  retryOffer,
  retrySeconds,
  retryStoreOptions,
  startOf,
} from '../game/retry';
import { haptic } from '../game/settings';
import { recordStars, type StarredRun } from '../game/stars';
import {
  type CueId,
  createTutorial,
  loadProgress,
  type ProgressStore,
  saveProgress,
  type Tutorial,
  type TutorialCue,
  type TutorialProgress,
  tutorialStoreOptions,
} from '../game/tutorial';
import type { FxLayer, Pick, RenderLayer, UiIntent } from '../game/view';
import { celebrate, rainOut, ribbon } from '../render/floaters';
import { GROUNDED_REACH } from '../rules/abilities';
import { battleStars, easyStart } from '../rules/goals';
import { createRng } from '../rules/rng';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type {
  AbilityId,
  Action,
  GameEvent,
  GameState,
  Preview,
  WeatherKind,
  WrightId,
} from '../rules/types';
import {
  ABILITY_NAME,
  abilityNeed,
  type HudExtra,
  type HudLayer,
  refusalLine,
  unitName,
  unitShort,
  WRIGHT_NAME,
} from '../ui';
import { type Barks, createBarks } from '../ui/barks';
import { bindHintButton, DOOM_UNDO, describeHint, doomWords, wordCount } from '../ui/hint';
import { createIntros, type Intros } from '../ui/intro-card';
import { outcomeChips } from '../ui/outcome';
import {
  createPeekChips,
  type PeekChips,
  type PeekProject,
  type PeekRect,
  peekBoxes,
} from '../ui/peek-chips';
import { forecastDooms } from '../ui/readout';
import { flashWeatherChip, weatherChanged, weatherRibbonText } from '../ui/weather-flash';
import { type BattleDeps, contentAndRules, DEPS, type RunSave } from './battle-deps';
import {
  abilitiesOf,
  actionUnder,
  aimHighlight,
  type Controller,
  canStillAct,
  findLegal,
  flowHint,
  foesOf,
  helpLine,
  highlightOf,
  NO_SELECTION,
  nearestTarget,
  reachOf,
  reachReason,
  resolveTap,
  type Selection,
  selectionAfter,
  settle,
  stepBack,
  type TapResult,
  targetsOf,
  unitById,
} from './battle-model';
import { cornerHolds, createEdgeHints, type EdgeHints, overhang, sideCorners } from './edge-hint';
import { EventQueue } from './event-queue';
import { eventMismatches } from './event-shadow';
import { firstRunBattle, runLabel, runOver, sceneFor, tutorialMap } from './flow';
import { bindGestures, Gestures, type PointerKind } from './gestures';
import { helpCache, helpsFromHere } from './guide-truth';
import {
  chipsNameKills,
  type PeekTarget,
  peekLabel,
  peekTargets,
  peekTiles,
  peekWarn,
} from './peek';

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
  /** Client (page) coordinates of a tile's centre, for taps in the tests. */
  screenOf(x: number, y: number): { x: number; y: number };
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

export interface BattleScene extends Scene<unknown, Frame, Camera> {
  readonly probe: BattleProbe;
}

/**
 * The Drowned turn plays a little brisker than the player's own actions. pace7 (feel7 E1): 1.4 →
 * 1.5, with the one-strip banner, the shorter ribbon and house beats, a typical turn is ≤ 1.8 s
 * at 1× (was 2.7-4.3 s on Reedwater battle 1; docs/archive/workstreams/pace7.md has the timings).
 */
export const DROWNED_PACE = 1.5;
/** pace7 (feel7 E2): a finger held down anywhere during the Drowned turn plays it at this. */
export const HOLD_PACE = 2.5;
/** The Drowned turn's playback rate: the pace times the saved speed, or the hold's when faster. */
export function drownedPace(speed: 1 | 2, holding: boolean): number {
  const r = DROWNED_PACE * speed;
  return holding ? Math.max(r, DROWNED_PACE * HOLD_PACE) : r;
}
/** How long a won run battle holds its "Shore cleared" banner before the reward screen. */
const WIN_HOLD_S = 1.8;
/**
 * bossfeel15: a boss's fall holds less: its set-piece banner went up as the boss began to go
 * down (hud `FALL_BANNER_AT`), so it has already been read through the collapse. Blow to reward
 * is about two seconds; a tap during it skips straight on.
 */
const BOSS_WIN_HOLD_S = 0.2;
/** refine3 #7: the weather-change ribbon waits this long after the settle (the turn ribbon's sweep). */
const WEATHER_RIBBON_DELAY_S = 0.6;
/** The tutorial's hands-on cues: an intro card waits while one of them is up (refine2). */
const HANDS_ON: ReadonlySet<string> = new Set(['select', 'move', 'ability']);

/** The scene's marker fills the stage and takes no input (the HUD owns every panel, D-021). */
const STYLE = `
.sw-battle { position:absolute; inset:0; pointer-events:none; }
`;

/**
 * The Daily Squall on the HUD's result panel: the daily card takes the place of the run's
 * stats and notes (it has its own), and Continue goes to the title.
 */
const DAILY_STYLE = `
.sw-result--daily > :not(.sw-panel__title):not(.sw-panel__row):not(.sw-daily) { display:none; }
.sw-result--daily > .sw-panel__title { display:none; }
.sw-result--daily .sw-daily { display:flex; flex-direction:column; gap:8px; }
.sw-result--daily .swdc { max-width:none; border:0; padding:0; background:transparent; }
.sw-daily__note { margin:0; font-size:13px; color:rgba(221, 210, 179, 0.72); }
@media (max-height: 500px) and (orientation: landscape) {
  .tc-overlay .sw-panel.sw-result.sw-result--daily { width: min(600px, calc(100vw - 120px));
    max-width: none; }
  .sw-result--daily .swdc { display:grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    column-gap:12px; align-items:start; }
  .sw-result--daily .swdc__kicker { grid-column:1; grid-row:1; }
  .sw-result--daily .swdc__title { grid-column:1; grid-row:2; font-size:24px; margin:2px 0 6px; }
  .sw-result--daily .swdc__stats { grid-column:1; grid-row:3; margin:0; }
  .sw-result--daily .swdc__stat { padding:3px 6px; }
  .sw-result--daily .swdc__stat b { font-size:18px; }
  .sw-result--daily .swdc__stat span { font-size:10px; letter-spacing:0.03em; }
  .sw-result--daily .swdc__share { grid-column:2; grid-row:1 / span 2; margin:0; font-size:12px;
    line-height:1.3; }
  .sw-result--daily .swdc__legend { grid-column:2; grid-row:3; margin:4px 0 0; font-size:11px; }
  .sw-result--daily .swdc__row { grid-column:1; grid-row:4; margin-top:8px; }
  .sw-result--daily .swdc__streak { grid-column:2; grid-row:4; margin:8px 0 0; align-self:center;
    font-size:12px; line-height:1.3; }
}
/* In the battle: the Almanac's label says it is the Daily Squall, on every form factor. */
.sw-daily-tag { color: var(--sw-lamp); }
.sw-daily-tag::after { content: ' · '; color: rgba(221, 210, 179, 0.72); }
.sw-daily-tag__short { display: none; }
/* Phone landscape's Almanac card is ~80 px wide: "Daily #3" alone takes the label's place. */
.tc-overlay[data-form-factor="phone-landscape"] .sw-alm > .sw-label:has(.sw-daily-tag) { font-size: 0; }
.tc-overlay[data-form-factor="phone-landscape"] .sw-daily-tag { font-size: 11px; }
.tc-overlay[data-form-factor="phone-landscape"] .sw-daily-tag::after { content: none; }
.tc-overlay[data-form-factor="phone-landscape"] .sw-daily-tag__full { display: none; }
.tc-overlay[data-form-factor="phone-landscape"] .sw-daily-tag__short { display: inline; }
/* Storm Carnival (D-032) hides the card's label on phones in portrait and in short landscape: a
   label that carries the daily tag stays, as a small navy tab on the card's right. */
.tc-overlay[data-form-factor^="phone"] .sw-alm { position: relative; }
.tc-overlay[data-form-factor^="phone"] .sw-alm > .sw-label:has(.sw-daily-tag) { display: block;
  position: absolute; top: 2px; right: 10px; z-index: 1; font-size: 0; line-height: 1; padding: 2px 6px;
  border-radius: 8px; background: var(--sc-line); }
/* The portrait chip is one row with the weather's name in its top corner: the tab hangs off its
   bottom edge instead, as the skin's badges do. */
.tc-overlay[data-form-factor="phone-portrait"] .sw-alm > .sw-label:has(.sw-daily-tag) { top: auto; bottom: -9px; right: 8px; }
/* Landscape's chip is a column: the tab sits in it, under the band, never over the weather's
   name (hud5, uxa11y #3: "WI DAILY #4" hid "Wind"). */
.tc-overlay[data-form-factor="phone-landscape"] .sw-alm > .sw-label:has(.sw-daily-tag) { position: static;
  order: 9; align-self: flex-start; margin-top: 3px; }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag { font-size: 11px; font-weight: 800; color: var(--sc-gold); }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag::after { content: none; }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag__full { display: none; }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag__short { display: inline; }`;

function ensureStyle(doc: Document) {
  if (doc.getElementById('sw-battle-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-battle-style';
  st.textContent = STYLE + DAILY_STYLE;
  doc.head.append(st);
}

/** The daily record's slot (`thunderclap:squallwright:daily`), opened once per page. */
let dailySaveSlot: DailySave | null | undefined;
function openDailySave(): DailySave | null {
  if (dailySaveSlot !== undefined) return dailySaveSlot;
  try {
    dailySaveSlot = createDailySave();
  } catch {
    dailySaveSlot = null;
  }
  return dailySaveSlot;
}

/** The retry slot (D-030a), opened once per page; null where storage is unavailable. */
let retryStore: RetryStore | null | undefined;
function openRetryStore(): RetryStore | null {
  if (retryStore !== undefined) return retryStore;
  try {
    retryStore = createSaveStore<RetryRecord>(retryStoreOptions());
  } catch {
    retryStore = null;
  }
  return retryStore;
}

/** Today's squall (UTC `date`) is in the record already: the title shows it played (launch1). */
export function dailyPlayed(date: string): boolean {
  const save = openDailySave();
  if (!save) return false;
  try {
    return (readRecord(save).days[date]?.attempts ?? 0) > 0;
  } catch {
    return false;
  }
}

// ---- the tutorial (D-014, D-023) ------------------------------------------------------------

/** The tutorial's save slot, opened once per page; null where storage is unavailable. */
let tutorialStore: ProgressStore | null | undefined;
export function openTutorialStore(): ProgressStore | null {
  if (tutorialStore !== undefined) return tutorialStore;
  try {
    tutorialStore = createSaveStore<TutorialProgress>(tutorialStoreOptions());
  } catch {
    tutorialStore = null;
  }
  return tutorialStore;
}

/**
 * The words lane's tutorial ids (content `text.tutorial`) onto the tutorial's cue ids: the five
 * casual cues (D-032) and the onboard13 lessons.
 */
const TUTORIAL_WORDS: Readonly<Record<string, CueId>> = {
  selectWright: 'select',
  move: 'move',
  ability: 'ability',
  intents: 'intents',
  endTurn: 'endTurn',
  throwPick: 'throwPick',
  throwAim: 'throwAim',
  lancePick: 'lancePick',
  lanceAim: 'lanceAim',
};

/** A touch screen is present: the help lines say "tap" even before the first touch. */
const COARSE =
  typeof matchMedia === 'function' &&
  (matchMedia('(any-pointer: coarse)').matches || matchMedia('(hover: none)').matches);

/** "Tap a wright" for a finger, "Click a wright" for a mouse. */
export function forMouse(line: string): string {
  return line.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click');
}

export function tutorialText(
  words: Readonly<Record<string, string>> | undefined,
): Partial<Record<CueId, string>> {
  const out: Partial<Record<CueId, string>> = {};
  if (!words) return out;
  for (const [id, cue] of Object.entries(TUTORIAL_WORDS)) {
    const line = words[id];
    if (typeof line === 'string' && line) out[cue] = line;
  }
  return out;
}

export function createBattleScene(
  ctx: SwCtx,
  opts: BattleOptions = { seed: null, situation: null },
): BattleScene {
  const { content, rules } = contentAndRules();
  const doc = ctx.ui.layers.panels.ownerDocument;
  const canvas = ctx.surface.canvas as HTMLCanvasElement;
  const now = () => performance.now();

  // ---- what to play -------------------------------------------------------------------------
  const situation = opts.situation ? SITUATIONS.find((s) => s.id === opts.situation) : undefined;
  const seedText = opts.seed !== null ? `seed-${opts.seed}` : `run-${Date.now().toString(36)}`;
  // Situations and bot battles are dev runs, and the Daily Squall is not saved partway (PD-D5):
  // none of them touch the player's run save.
  const daily = opts.daily ?? null;
  const save: RunSave | null =
    situation || opts.bot || daily || opts.noSave ? null : DEPS.openSave();
  const words = (content as Partial<ContentPack>).text;
  /**
   * An ability's reach as played now (the dim lane under its targets, rime1; the aim line): content
   * plus Long reach on Bolt (refine3 #8, hud3 hook: critic2 saw "1-4 tiles" with 6 lit).
   */
  const rangeOf = (a: AbilityId) => {
    const d = content.abilities[a];
    if (!d) return null;
    const reach =
      a === 'bolt' && state().battle?.upgrades.includes('grounded') ? GROUNDED_REACH : 0;
    return { min: d.minRange, max: d.maxRange + reach };
  };

  function freshState(): GameState {
    if (daily) return battleState(rules, daily.battle);
    if (situation) {
      const line = situation.lines.find((l) => l.rating === 'best') ?? situation.lines[0]!;
      const setup = setupOf(situation, line);
      // Dev only (vfx7 shots): `?upgrades=glacier,splinter` swaps the line's upgrades, so each
      // upgrade's look can be filmed on a fixed board.
      if (import.meta.env.DEV) {
        const up = new URLSearchParams(location.search).get('upgrades');
        if (up !== null) setup.upgrades = up.split(',').filter(Boolean) as typeof setup.upgrades;
        // `?frozen=B2` starts those units frozen (a shatter to film in one action).
        const fz = new URLSearchParams(location.search).get('frozen')?.split(',') ?? [];
        for (const u of setup.start?.units ?? []) if (fz.includes(u.id)) u.frozen = true;
        // fx11 (kit shots): `?rows=ggcgg.ggggg...` swaps the map's rows, `?units=id:def:x:y[:hp],..`
        // its units, so each kit11 moment (a hurl into the wall, a lance's wake) films on a set board.
        const q = new URLSearchParams(location.search);
        const rows = q.get('rows');
        if (rows) setup.map = { ...setup.map, rows: rows.split('.') };
        const us = q.get('units');
        if (us && setup.start)
          setup.start.units = us.split(',').map((t) => {
            const [id, def, x, y, hp] = t.split(':');
            return {
              id: id!,
              def: def!,
              x: Number(x),
              y: Number(y),
              ...(hp ? { hp: Number(hp) } : {}),
            };
          });
      }
      return { version: 1, run: null, battle: rules.newBattle(setup) };
    }
    // Dev only (battles13 shots): `?map=sea-wall` opens that map as a lone battle, auto-deployed.
    if (import.meta.env.DEV) {
      const id = new URLSearchParams(location.search).get('map');
      const pack = content as ContentPack;
      if (id && pack.maps?.[id]) {
        const setup = setupForMap(pack, id, { seed: seedText });
        return { version: 1, run: null, battle: rules.newBattle(setup) };
      }
    }
    return firstRunBattle(rules, seedText);
  }

  function initialState(): GameState {
    if (opts.start) return opts.start;
    if (daily) return freshState();
    const saved = opts.fresh || !save ? null : resume(save);
    const b = saved?.battle;
    // Only a battle still being fought resumes here; the run's screens belong to the run scene.
    if (!saved || !b || b.phase === 'won' || b.phase === 'lost') return freshState();
    if (sceneFor(saved) !== 'battle') return freshState();
    return saved;
  }

  // ---- built on enter --------------------------------------------------------------------------
  let controller!: Controller;
  let render!: RenderLayer;
  let fx!: FxLayer;
  let ui!: HudLayer;
  let audio!: ReturnType<BattleDeps['createAudio']>;
  let queue!: EventQueue;
  let startState!: GameState;
  const offs: (() => void)[] = [];

  let sel: Selection = NO_SELECTION;
  /** story13: the heroes' one-liners, and what the last dispatch was played from. */
  let barks: Barks | null = null;
  let barkFrom: { action: Action; before: GameState; doom: number } | null = null;
  /** story17: house hits in an end-turn forecast (a bark knows when a move saved a house). */
  const houseDoom = (p: { events: readonly GameEvent[] }) =>
    p.events.reduce((n, e) => n + (e.type === 'houseHit' ? 1 : 0), 0);
  let rewindArmed = false;
  /** D-032 help: the Hint's outline is up (cleared by the next action or selection change). */
  let hintOn = false;
  /** The wright the board's hint ghost and arrow are drawn for (refine3 #3), or null. */
  let hintUnit: string | null = null;
  let hintButton: ReturnType<typeof bindHintButton> | null = null;
  /** refine4 #2: the plan the last hint showed, and the one whose move was just taken. */
  let hintShown: ReturnType<typeof hintPlan> = null;
  let hintAfter: ReturnType<typeof hintPlan> = null;
  /** refine4 #2: the hinted move was taken; show step 2 once it has played. */
  let hintStepTwo = false;
  // flow15: the Hint teaches in two taps: 1 rings the hero, 2 shows where. The hero rung last.
  let hintHero: string | null = null;
  /** refine2 (words5): a card the first time each kind of Drowned or boss is on the board. */
  let intros: Intros | null = null;
  /** refine3 #7: the weather kind on the chip at the last settle, to spot a mid-battle change. */
  let lastWeather: WeatherKind | null = null;
  /** Seconds until the weather-change ribbon plays (after the turn's own ribbon); 0 when none. */
  let weatherRibbonIn = 0;
  let weatherRibbonKind: WeatherKind | null = null;
  let paused = false;
  let ended = false;
  /** Seconds left before a won run battle moves on to the reward screen; 0 when not waiting. */
  let winHold = 0;
  /** bossfeel15: a tap skipped the boss set-piece: go on as soon as the battle settles. */
  let skipFall = false;
  const bossWin = (s: GameState) => {
    const r = s.battle?.result;
    return r?.outcome === 'won' && (r.reason === 'bossDefeated' || r.reason === 'engineBroken');
  };
  /** A boss battle won by the playback now running, on its way to the run's own screen. */
  const bossFallNow = () => {
    const s = state();
    const stage = s.run?.stage;
    return bossWin(s) && (stage === 'reward' || (stage === 'won' && s.run?.mode === 'standard'));
  };
  /** Where the result panel's Continue goes, once the battle has ended. */
  let onward: Exit | null = null;
  /** Houses hit in the turn now playing (the HUD keeps the same count for its loss panel). */
  let turnHits = 0;
  let hitsTurn = -1;
  let lastDevice: PointerKind = 'mouse';
  let armedAt: { px: number; py: number } | null = null;
  /**
   * What the inspect card is open on. The card is words about the state, so it is read again
   * whenever the state settles (qa: an open Anchor card kept last turn's chain into the next).
   */
  let inspected: Pick | null = null;
  function inspect(pick: Pick | null) {
    inspected = pick;
    // hud8: a tile's tip points at the tile, so the HUD gets its centre on the page.
    let at: { x: number; y: number } | null = null;
    if (pick?.kind === 'tile') {
      const r = canvas.getBoundingClientRect();
      const p = render.toScreen(pick.x, pick.y);
      at = { x: r.left + p.px, y: r.top + p.py };
    }
    ui.inspect(pick, state(), at);
    // marks15: the inspected Drowned's own telegraph stays lit, the rest dim (its target tiles).
    render.focusIntent?.(pick?.kind === 'unit' ? pick.unit : null);
  }
  let fastPlayback = false;
  /** Pointers pressed down during the Drowned turn and not yet lifted (hold to fast-forward). */
  const held = new Set<number>();
  let botWait = 0;
  /** The bot's dice, per battle: a run's battle by its place in the run, so a seed replays. */
  let botRng = createRng(`bot:${seedText}`);
  const history: { action: Action; events: number; seconds: number }[] = [];
  /** The last dispatch's beats (probe `beats()`). */
  let beatLog: { types: string[]; seconds: number }[] = [];
  const mismatches: string[] = [];
  const latency = { handler: [] as number[], frame: [] as number[], interval: [] as number[] };
  let pendingFrameMark: number | null = null;
  let lastRenderAt = 0;
  let playSeconds = 0;
  /** Unpaused seconds since the battle began on this page (Stormwatch's `play_seconds`). */
  let liveSeconds = 0;
  /** The battle began with the tutorial still to teach. */
  let taught = false;
  /** D-032: what a loss of this battle offers ("Try again"), fixed at its start. */
  let retry: RetryOffer = null;
  /** The lost battle's start, while the loss panel offers to play it again. */
  let retryState: GameState | null = null;
  /**
   * A loss that offered a retry is not over until the player says so: "Give up run" reports it
   * (Stormwatch) and empties the slot; "Try again" leaves nothing to report (D-032).
   */
  let pendingEnd: (() => void) | null = null;
  /** The Drowned-act playback speed: the HUD saves it; read once at battle start (D-021). */
  let drownedSpeed: 1 | 2 = 1;
  /** Millrace's teaching (null off it, in bot runs, situations and the daily). */
  let tutorial: Tutorial | null = null;
  let cue: TutorialCue | null = null;
  /** The last dispatch's events, handed to the tutorial once they have played. */
  let lastEvents: GameEvent[] = [];
  let settledEvents: readonly GameEvent[] = [];
  /** The daily's glass per turn (the share text's row), its record and its card. */
  let track: GlassTrack | null = null;
  let dailySave: DailySave | null = null;
  let dailyCard: DailyCard | null = null;

  const state = () => controller.state;
  const legal = () => controller.legal();
  /**
   * final5, intro10: a card is up. The board takes no input until it closes, so the card comes
   * before the turn's first tap (never just after it, over the Hint's glow), and the glow and the
   * coach line come after the card is closed. (Its backdrop takes taps; this also holds keys.)
   */
  const introPending = () => !!intros?.open();
  const gameInputLocked = () => queue.busy || paused || ended || !!opts.bot || introPending();
  /**
   * camera17 (panel16 itb #6: "taps get eaten"): the playback running is the player's own action
   * (a move, a cast, an undo), not the Drowned's turn, and when it began. A board tap made during
   * it is held (`tapAfter`) and runs once it settles, instead of being refused: the first tap on
   * a hero right after her move used to do nothing. The board no longer moves (D-030d), so the
   * held point still names the tile the player saw.
   */
  let ownPlay = false;
  let tapAfter: (() => void) | null = null;
  /** The last board tap the battle acted on: where and when (the double-tap guard's anchor). */
  let lastTap = { px: Number.NaN, py: Number.NaN, t: Number.NEGATIVE_INFINITY };
  /**
   * A tap this soon after, and this close to, the tap before it is the rest of a double tap on the
   * same tile (its move or confirm is playing): dropped, never replayed onto the new state. A
   * quick tap anywhere else (another hero) is held as above.
   */
  const TAP_GUARD_MS = 250;
  const TAP_GUARD_PX = 30;

  // ---- feedback --------------------------------------------------------------------------------

  function showPreview(p: Preview | null) {
    render.showPreview(p);
    ui.showPreview(p);
  }

  const abilityName = (a: NonNullable<Selection['ability']>): string => ABILITY_NAME[a] ?? a;
  const wrightName = (id: string): string => (WRIGHT_NAME as Record<string, string>)[id] ?? id;

  /** Mirror the selection on the board and HUD; preview the armed action from the cache. */
  let missNote: string | null = null;
  // The cue on screen arrived with the last change: a note keeps the line until the next tap.
  let cueFresh = false;

  /**
   * `_focus` is kept for the call sites: the camera no longer moves on a selection (D-030c), so
   * whether a change would have focused the wright no longer matters.
   */
  function applySelection(next: Selection, _focus = true) {
    // A cancelled selection drops the Hint's outline; anything else keeps it until the action.
    if (hintOn && next.unit === null) clearHint();
    if (next.unit !== hintHero) hintHero = null;
    // Refine3 #3: the hint's ghost and arrow belong to its wright; picking another drops them.
    if (hintUnit !== null && next.unit !== hintUnit) showHintMarks(null);
    sel = next;
    const hl = highlightOf(legal(), sel, state(), rangeOf, render.camera.pitch);
    // Polish5 (critic4 #18): the armed ability's tile is marked on the board, strongly.
    const aimed = sel.armed?.type === 'ability' ? { x: sel.armed.x, y: sel.armed.y } : null;
    // clarity12: picked with no ability chosen, the Drowned the ability can hit are marked too.
    const peek = peekNow();
    const lit = hl && aimed ? { ...hl, armed: aimed } : hl;
    render.select(
      lit && peek.length > 0 && sel.ability === null ? { ...lit, peek: peekTiles(peek) } : lit,
    );
    peekChips?.set(
      sel.unit,
      peek.map((t) => {
        // chain18: a hit that hurts another hero says so on its chip, in amber.
        const warn = peekWarn(t);
        return {
          x: t.x,
          y: t.y,
          ability: t.ability,
          label: peekLabel(t, chipsNameKills(state().battle)),
          ...(t.at ? { ax: t.at.x, ay: t.at.y } : {}),
          ...(warn ? { warn } : {}),
        };
      }),
    );
    ui.setSelection({ unit: sel.unit, ability: sel.ability });
    showCommand();
    const preview = sel.armed ? controller.preview(sel.armed) : null;
    showPreview(preview);
    cueFresh = false;
    stepTutorial(preview && sel.armed?.type !== 'move' ? preview : null);
    showHelp();
    // D-030c: the board keeps one framing all turn; picking a wright, an ability or Move never
    // re-zooms or pans it, so a tile stays under the finger between pick and confirm.
  }

  function disarm() {
    rewindArmed = false;
  }

  /** clarity12: the chips over the picked hero's live targets (null in tests without a DOM). */
  let peekChips: PeekChips | null = null;
  const peekAt: PeekProject = (x, y, height) => render.toScreen(x, y, height);
  /**
   * hud17: what a peek chip keeps off: every standing unit's body (the acting hero's first of
   * all), and the plates and badges in the same layer.
   */
  const peekAvoid = (): PeekRect[] => {
    const out = peekBoxes(ctx.ui.layers.layout, '.sw-hp, .sw-bdg');
    for (const u of state().battle?.units ?? []) {
      if (u.hp <= 0) continue;
      const n = u.size ?? 1;
      const cx = u.x + (n - 1) / 2;
      const cy = u.y + (n - 1) / 2;
      const c = render.toScreen(cx, cy);
      const top = render.toScreen(cx, cy, 0.9);
      const half = Math.abs(render.toScreen(cx + 1, cy).px - c.px) * 0.64 * n;
      out.push({ x: c.px - half, y: top.py, w: 2 * half, h: c.py - top.py + half * 0.3 });
    }
    return out;
  };
  /**
   * The picked hero's live targets while nothing else is chosen: a bare pick in the player's
   * turn, not the bot, no ability aimed and nothing waiting for Confirm.
   */
  /**
   * clarity12: a picked hero whose ability has Drowned marked on the board says so: "tap a lit
   * tile to move, or a marked Drowned to Gust it", not "Gust to act here" (which never said where).
   */
  function peekHint(line: string | null): string | null {
    if (!line || sel.unit === null || sel.ability !== null || sel.armed) return line;
    const all = peekNow();
    if (all.length === 0) return line;
    const tap = lastDevice === 'mouse' && !COARSE ? 'click' : 'tap';
    const names = new Set(all.map((t) => abilityName(t.ability)));
    const what = names.size === 1 ? [...names][0]! : t('battle.peek.act');
    // guide17 (casual 032: "tap the marked Drowned" onto a throw that slammed into a house): the
    // line never sends the player to a chip that costs a heart. Only house-hits marked: say so.
    const peek = all.filter((t) => (t.houses ?? 0) === 0);
    if (peek.length === 0) {
      return / a lit tile to move /.test(line) ? t('battle.peek.house', { tap, what }) : line;
    }
    // guide17 (casual 017: "tap the marked Drowned" over a chip on a water tile): name what the
    // chip stands on. One chip: its own words ("“Kills”"); every chip on a Drowned: "a marked
    // Drowned"; else "a marked tile".
    const b = state().battle;
    const onFoe = (t: PeekTarget) =>
      !!b?.units.some((u) => {
        if (u.side !== 'drowned' || u.hp <= 0) return false;
        const n = u.size ?? 1;
        return t.x >= u.x && t.x < u.x + n && t.y >= u.y && t.y < u.y + n;
      });
    const one =
      peek.length === 1
        ? `“${peekLabel(peek[0]!, chipsNameKills(b))}”`
        : peek.every(onFoe)
          ? t('battle.peek.markedFoe')
          : t('battle.peek.markedTile');
    // flow15 (≤10 words): "Move: tap a lit tile. Bolt: tap a marked Drowned."
    if (/ a lit tile to move /.test(line)) return t('battle.peek.line', { tap, what, one });
    return line.replace(/a lit target(, then Confirm)?\.$/, `${one}$1.`);
  }

  /** guide17: can this hero do some good this turn (cached per state, scenes/guide-truth)? */
  const canHelpNow = helpCache(rules);

  /** guide17: heroes the end-turn forecast hurts, with the damage, for the "All set" line. */
  function hurtWrights(events: readonly GameEvent[]): { unit: string; damage: number }[] {
    const b = state().battle;
    const out = new Map<string, number>();
    for (const e of events) {
      if (e.type !== 'damage' || e.amount <= 0) continue;
      if (b?.units.find((u) => u.id === e.unit)?.side !== 'wright') continue;
      out.set(e.unit, (out.get(e.unit) ?? 0) + e.amount);
    }
    return [...out].map(([unit, damage]) => ({ unit, damage }));
  }

  function peekNow(): PeekTarget[] {
    if (opts.bot || sel.unit === null || sel.armed) return [];
    if (state().battle?.phase !== 'player' || queue.busy) return [];
    const all = peekTargets(state(), legal(), sel.unit, (a) => controller.preview(a));
    // Aiming: the chips stay on the Drowned this ability can hit, so the lit tiles that matter
    // stand out from the rest of its lines (input12: Gust's target was hard to find).
    return sel.ability === null ? all : all.filter((t) => t.ability === sel.ability);
  }

  /**
   * Feed the tutorial one moment: after every selection change (no events) and after every
   * dispatch has played (its events), never mid-playback. The line and the outlines follow.
   */
  function stepTutorial(preview: Preview | null) {
    if (!tutorial) return;
    const events = settledEvents;
    settledEvents = [];
    if (queue.busy) return;
    const s = state();
    const next = tutorial.step(s, events, {
      selection: { unit: sel.unit, ability: sel.ability },
      preview,
      // guide17: a cue names a hero only when that hero has a move that helps.
      helps: (u) => canHelpNow(s, u),
      helpsHere: (u) => helpsFromHere(rules, s, u),
    });
    showCue(next);
  }

  function showCue(next: TutorialCue | null) {
    if (next === cue) return;
    cue = next;
    if (!next && !queue.busy) {
      const s = state();
      if (s.battle?.phase === 'player') checkIntros(s);
    }
    cueFresh = true;
    hintOn = false;
    showHintMarks(null);
    const h = cue?.highlight;
    render.highlight?.(h?.tiles ?? null, h?.unit ?? null);
    ui.highlight?.(h?.hudPart ?? null);
  }

  /**
   * One line of help at most (D-014): what the next tap does. A waiting second tap first, then
   * the tutorial's cue, then the command line for the selection (critic2 C3).
   */
  function showHelp() {
    const s = state();
    // A touch screen never reads "Click" (launch1): a stray mouse-typed event on a phone
    // (an emulated hover, a synthetic click) does not turn the copy.
    const device = lastDevice === 'mouse' && !COARSE ? 'mouse' : 'touch';
    const L = legal();
    // hint9 (critic8 P0): with nothing picked, a hero the end of the turn would lose (the weather
    // sliding them into a chasm, a Drowned's blow) is the line, never "End the turn".
    const doom =
      !opts.bot && sel.unit === null && s.battle?.phase === 'player' && !ended
        ? doomWords(forecastDooms(controller.forecast().events))
        : null;
    const free = doom ? canStillAct(L, s) : [];
    const hint = opts.bot
      ? null
      : doom
        ? free.length > 0
          ? t('battle.doomHint', { doom })
          : `${doom} ${DOOM_UNDO}`
        : peekHint(
            flowHint(s, L, sel, device, abilityName, wrightName, rangeOf, {
              helps: (u) => canHelpNow(s, u),
              helpsHere: (u) => helpsFromHere(rules, s, u),
              // guide17 (calm16 note): never "All set. Tap Ready." over a hero the turn hurts.
              hurt:
                sel.unit === null && s.battle?.phase === 'player' && !ended
                  ? hurtWrights(controller.forecast().events)
                  : [],
            }),
          );
    // Why the last tap did nothing, until the next thing happens.
    const note = missNote;
    missNote = null;
    const { text: line, more } = helpLine({
      rewind: rewindArmed,
      note,
      hint,
      cue,
      fresh: cueFresh,
      sel,
      live: sel.unit !== null && canStillAct(L).includes(sel.unit),
      // D-032: no deploy phase (auto-deploy), so no deploy line.
      deploy: null,
      device,
      marked: !!hint && sel.ability === null && !sel.armed && peekNow().length > 0,
    });
    ui.setHelp(
      // A mouse player clicks (critic C16): the lines are written for a finger.
      line && lastDevice === 'mouse' && !COARSE ? forMouse(line) : line,
      // A tutorial note goes on a tap: the line says so ("Next").
      more,
    );
  }

  /**
   * D-031: a side corner tile the crop (or a drag) leaves partly off the screen, holding a unit,
   * a threatened house or a lit tile, gets a chevron on that screen edge. Checked a few times a
   * second, not every frame: it is a hint, and the check allocates a little.
   */
  let edges: EdgeHints | null = null;
  let edgeWait = 0;
  function edgeTick() {
    if (!edges || --edgeWait > 0) return;
    edgeWait = 6;
    const b = state().battle;
    const show = b && render.camera.zoom <= 1.01 && b.phase !== 'won' && b.phase !== 'lost';
    const r = show ? canvas.getBoundingClientRect() : null;
    let left: number | null = null;
    let right: number | null = null;
    if (b && r) {
      const hl = highlightOf(legal(), sel, state(), rangeOf, render.camera.pitch);
      const lit = hl ? [...hl.reach, ...hl.targets] : [];
      for (const c of sideCorners(b)) {
        const p = render.toScreen(c.x, c.y);
        const n = render.toScreen(c.x + (c.x === 0 ? 1 : -1), c.y);
        const side = overhang(p.px, Math.abs(n.px - p.px), r.width);
        if (side === 0 || !cornerHolds(b, c, lit)) continue;
        if (side < 0) left = r.top + p.py;
        else right = r.top + p.py;
      }
    }
    edges.set('left', left, r ? r.left : 0);
    edges.set('right', right, r ? r.right : 0);
  }
  /** Tell the HUD what the selected wright can do and what waits for Confirm. */
  function showCommand() {
    if (sel.unit === null || state().battle?.phase !== 'player') return ui.setCommand(null);
    const L = legal();
    // hud5: while a move waits for Confirm, the abilities read from the previewed spot.
    const moving = sel.armed?.type === 'move' ? sel.armed : null;
    ui.setCommand({
      canMove: reachOf(L, sel.unit).length > 0,
      usable: abilitiesOf(L, sel.unit),
      // clarity12: how many Drowned the board marks for the bare pick (the kit strip counts them).
      peek: sel.ability === null && !sel.armed ? peekNow().length : null,
      // rime1: which of those touch a Drowned; the rest say "No Drowned in reach".
      foes: foesOf(state(), L, sel.unit, (a) => controller.preview(a)),
      afterMove: moving
        ? abilitiesOf(rules.legalActions(controller.preview(moving).state), sel.unit)
        : null,
      confirm:
        sel.armed && lastDevice !== 'mouse'
          ? sel.armed.type === 'ability'
            ? sel.armed.ability
            : 'move'
          : null,
    });
  }

  /** The end-turn forecast under End turn, whenever the player could end the turn. */
  function showForecast(s: GameState) {
    const live = s.battle?.phase === 'player' && !ended;
    // Who can still act, one definition for the headline, the cards and End turn (polish7).
    // refine2 #9: the cards, the glow and the coach line read one list (an acted wright is done).
    ui.setActive?.(live ? canStillAct(legal(), s) : null);
    render.setReady?.(live ? canStillAct(legal(), s) : null);
    hintButton?.setEnabled(live);
    ui.setForecast(live ? controller.forecast() : null);
  }

  // ---- the Hint (D-032, lane help) -------------------------------------------------------------

  /**
   * Show the Hint's plan (refine2, hint2): select its wright and ability and arm its action, so
   * the preview chip (and a move's ghost) show at once and one tap on the glow does it; pulse
   * the tile and, after a move, the target it sets up. With no step, say why and point at End turn.
   */
  function showHint() {
    // final5: an intro card is about to open; the Hint waits for it (silently: it is coming).
    if (introPending()) return;
    if (gameInputLocked() || state().battle?.phase !== 'player') return audio.cue('invalid');
    const t0 = now();
    // truth18 (casual 20/21: "Tap Osric…" up top, "Try Wren" from Hint): while a tutorial line
    // teaches one hero, the Hint plans for that hero, so the two never point different ways.
    const plan = hintPlan(rules, state(), hintAfter, cueHero());
    hintShown = plan;
    // flow15: the first tap rings the hero; the second (or a tap with that hero already picked,
    // or step 2 of a hinted move) shows where. It never arms: the player taps and confirms.
    const hero = plan?.kind === 'step' ? (plan.action as { unit?: string } | null)?.unit : null;
    const stage: 1 | 2 =
      hero && (hintHero === hero || sel.unit === hero || plan?.part === 2) ? 2 : 1;
    hintHero = hero ?? null;
    const focus = describeHint(state(), plan, lastDevice !== 'mouse', stage);
    if (!focus) return audio.cue('invalid');
    inspect(null);
    disarm();
    if (focus.select) {
      const L = legal();
      const armed = focus.select.armed ? (findLegal(L, focus.select.armed) ?? null) : null;
      const next: Selection = { unit: focus.select.unit, ability: null, armed };
      if (
        focus.select.ability &&
        targetsOf(L, focus.select.unit, focus.select.ability as never).length > 0
      )
        next.ability = focus.select.ability as never;
      applySelection(next);
    } else applySelection(NO_SELECTION);
    hintOn = true;
    render.highlight?.(focus.tiles.length ? focus.tiles : null, focus.unit);
    showHintMarks(stage === 2 ? plan : null);
    // hint9: a hero would be lost on End turn: never point at it.
    if (!focus.unit && !focus.doomed) ui.highlight?.('endTurn');
    missNote = focus.text;
    showHelp();
    // An armed step holds the readout with its preview: the hint's line goes over it (as a
    // refused tap's note does), so the words and the ghost show together.
    if (sel.armed) ui.sayNote?.(focus.text);
    audio.cue('select');
    if (import.meta.env.DEV && now() - t0 > 50)
      console.warn(`[sw:hint] suggestion took ${Math.round(now() - t0)} ms`);
  }

  /**
   * Refine3 #3 (overlay3): hand the plan's step to the board, which stands a see-through copy of
   * the wright on the move's end tile, draws a thick arrow there and dims the other lit tiles.
   */
  function showHintMarks(plan: ReturnType<typeof hintPlan> | null) {
    const a = plan?.action;
    if (!a || (a.type !== 'move' && a.type !== 'ability')) {
      if (hintUnit !== null) render.showHint?.(null);
      hintUnit = null;
      return;
    }
    const f = plan.follow;
    hintUnit = a.unit;
    render.showHint?.({
      unit: a.unit,
      move: a.type === 'move' ? { x: a.x, y: a.y } : null,
      target:
        a.type === 'ability'
          ? { x: a.x, y: a.y }
          : f?.type === 'ability'
            ? { x: f.x, y: f.y }
            : null,
    });
  }

  /**
   * truth18: the hero the tutorial's line is teaching now (an instruction that names and rings a
   * hero, "Tap Osric, then throw the beetle."), or null.
   */
  function cueHero(): string | null {
    if (!cue || cue.dismiss !== 'onAction') return null;
    const u = cue.highlight?.unit;
    return u && unitById(state(), u)?.side === 'wright' ? u : null;
  }

  /** Drop the Hint's outline, giving the board back to the tutorial's cue (if any). */
  function clearHint() {
    showHintMarks(null);
    if (!hintOn) return;
    hintOn = false;
    const h = cue?.highlight;
    render.highlight?.(h?.tiles ?? null, h?.unit ?? null);
    ui.highlight?.(h?.hudPart ?? null);
  }

  function mark(t0: number) {
    latency.handler.push(now() - t0);
    if (latency.handler.length > 50) latency.handler.shift();
    pendingFrameMark = t0;
  }

  // ---- acting ----------------------------------------------------------------------------------

  function dispatch(action: Action): GameEvent[] {
    const ok = findLegal(legal(), action);
    if (!ok) throw new RangeError(`not a legal action: ${JSON.stringify(action)}`);
    const before = controller.state;
    // refine4 #2: taking the hinted move keeps the plan, so step 2 follows it; anything else drops it.
    const hinted = hintShown?.action;
    hintAfter =
      hinted?.type === 'move' &&
      hintShown?.follow &&
      ok.type === 'move' &&
      ok.unit === hinted.unit &&
      ok.x === hinted.x &&
      ok.y === hinted.y
        ? hintShown
        : null;
    hintStepTwo = hintAfter !== null;
    hintShown = null;
    hintHero = null;
    disarm();
    clearHint();
    showPreview(null);
    render.hover(null);
    render.select(null);
    // polish14: the peek chips ("Kills") go with the pick they described: a stale one stayed up
    // through the Drowned's turn after End turn.
    peekChips?.set(null, []);
    // story17: the forecast is cached for this state already (End turn shows it), so this is free.
    const doom =
      ok.type === 'ability' && before.battle?.phase === 'player'
        ? houseDoom(controller.forecast())
        : 0;
    const events = controller.dispatch(ok);
    const after = controller.state;
    barkFrom = { action: ok, before, doom };
    if (import.meta.env.DEV) {
      const bad = eventMismatches(before, events, after);
      if (bad.length) {
        mismatches.push(...bad);
        console.error(`[sw:mismatch] ${ok.type}: ${bad.join('; ')}`);
      }
    }
    fastPlayback = ok.type === 'endTurn';
    ownPlay = ok.type !== 'endTurn' && ok.type !== 'confirmDeploy';
    tapAfter = null;
    if (ok.type === 'endTurn') render.setReady?.(null);
    playSeconds = 0;
    history.push({ action: ok, events: events.length, seconds: 0 });
    beatLog = [];
    lastEvents = events;
    ui.heard?.(events);
    for (const e of events) {
      if (e.type === 'step' && e.turn !== hitsTurn) {
        hitsTurn = e.turn;
        turnHits = 0;
      } else if (e.type === 'houseHit') turnHits++;
    }
    queue.push(events, after);
    return events;
  }

  /** story13: a hero may say one short line about what just played (src/ui/barks.ts). */
  function hearBark(s: GameState) {
    const from = barkFrom;
    barkFrom = null;
    // bossfeel15: a boss's fall has its hero line in the set-piece banner; no second pill.
    if (!barks || !from || bossWin(s)) return;
    const units = [...(from.before.battle?.units ?? []), ...(s.battle?.units ?? [])];
    const now = s.battle?.units ?? [];
    const alive = now.filter((u) => u.side === 'wright' && u.hp > 0).map((u) => u.def as WrightId);
    barks.hear({
      action: from.action,
      events: settledEvents,
      unitOf: (id) => units.find((u) => u.id === id),
      alive,
      hpOf: (w) => now.find((u) => u.def === w)?.hp ?? 0,
      housesSaved:
        from.doom > 0 && s.battle?.phase === 'player'
          ? Math.max(0, from.doom - houseDoom(controller.forecast()))
          : 0,
    });
  }

  function onSettled(s: GameState) {
    fastPlayback = false;
    // Any later playback the battle did not dispatch (a weather pass, an intro) is not "own".
    ownPlay = false;
    held.clear();
    const h = history[history.length - 1];
    if (h) h.seconds = Math.round(playSeconds * 100) / 100;
    // The tutorial hears the dispatch's events now they have played (applySelection steps it).
    settledEvents = lastEvents;
    lastEvents = [];
    hearBark(s);
    sel = settle(
      legal(),
      sel.unit && unitById(s, sel.unit) ? { ...sel, armed: null } : NO_SELECTION,
    );
    applySelection(sel, false);
    // A unit that is gone closes its card; anything else reads the new intent, health and tile.
    if (inspected) ui.inspect(inspected, s);
    const b = s.battle;
    if (b && (b.phase === 'won' || b.phase === 'lost')) battleOver(s);
    else {
      noteWeather(s);
      checkIntros(s);
    }
    showForecast(s);
    stepTwo();
    // camera17: a board tap held through the player's own playback lands now.
    const tap = tapAfter;
    tapAfter = null;
    if (tap && !gameInputLocked() && s.battle?.phase === 'player') tap();
  }

  /**
   * refine4 #2: the hinted move has played; its plan's step 2 shows without another tap. An intro
   * card that opened on this settle goes first: step 2 waits for it to close (update polls), so the
   * hint never sits under the card (integrate refine4).
   */
  function stepTwo() {
    if (!hintStepTwo || queue.busy) return;
    if (state().battle?.phase !== 'player') {
      hintStepTwo = false;
      return;
    }
    if (intros?.open()) return;
    hintStepTwo = false;
    if (!gameInputLocked()) showHint();
  }

  /**
   * refine3 #7: the weather turned into another kind mid-battle. The chip pulses now; the ribbon
   * waits out the "Your turn" sweep that just played, so the two never cover each other.
   */
  function noteWeather(s: GameState) {
    const k = s.battle?.almanac.current?.kind ?? null;
    const changed = weatherChanged(lastWeather, k);
    lastWeather = k;
    if (!changed || !k || opts.bot) return;
    flashWeatherChip(doc);
    weatherRibbonKind = k;
    weatherRibbonIn = WEATHER_RIBBON_DELAY_S;
  }

  /**
   * Intro cards for new Drowned, bosses and weather (words5, refine3 #7). The battle the tutorial
   * teaches holds them through its hands-on cues (refine2: a card over the first cues buried the
   * lesson), then shows them there, so a kind is introduced the first time it is on the board
   * (critic2, harden5 #2: the beetle card came one battle late). Turn 3 also counts, for a cue
   * whose moment never comes. At most two cards a player turn, back to back, the most urgent
   * first (intros.check; final5, critic5 #1).
   */
  function checkIntros(s: GameState) {
    if (!intros) return;
    const phase = s.battle?.phase;
    // uxa11y #1 (P0): won or lost, no card is due; one up or queued goes, never over the result.
    if (phase === 'won' || phase === 'lost') {
      intros.flush();
      return;
    }
    // teach5 (critic4 #2): the taught battle holds its Drowned cards only through the hands-on
    // lessons (pick, move, act), never a battle late. polish9: the weather is never held. Its card
    // opens at the turn's start, before the first tap (input waits for it), so the lesson starts
    // after it, never under it, and the player knows the weather before it strikes. (Held with
    // the rest, it slipped to after the first cast.)
    const handsOn =
      taught &&
      tutorial &&
      !tutorial.taught &&
      cue &&
      HANDS_ON.has(cue.id) &&
      (s.battle?.turn ?? 0) < 3;
    // onboard13 (audit #9, research "start gameplay at launch"): the first battle opens with no
    // card at all. Its Drowned are taught by the red-badge line (taughtHere at the start) and its
    // weather by the board's own "Now: Rain" ribbon; the weather's card waits for a later battle,
    // when the heroes it names have been met.
    intros.hold(
      taught
        ? (kind) => kind.startsWith('weather:') || !!handsOn
        : handsOn
          ? (kind) => !kind.startsWith('weather:')
          : null,
    );
    // intro10 (critic9 P1): a new turn's card opens the moment the Drowned turn settles, before
    // the hero bar takes a tap. It used to wait 0.6 s for the "Your turn" sweep, which the beat9
    // stage can queue behind a callout, so the card came ~1.9 s after the ribbon with the bar
    // live. An open card hides the ribbon (floaters' CSS), so the card stands in place of it.
    // hud8 (critic8): never between a player's picks. A card opens at the turn's start (input
    // waits for it) or after an action settles with nobody picked; with a wright picked or an
    // ability aimed it waits for the next settle, or the next turn.
    if (sel.unit !== null && !intros.open()) return;
    intros.check(s);
    // The weather's own card names it: the "Now: <weather>" ribbon would only cover the card.
    if (weatherRibbonKind && intros.kinds().includes(`weather:${weatherRibbonKind}`)) {
      weatherRibbonKind = null;
      weatherRibbonIn = 0;
    }
  }

  // ---- taps and gestures ----------------------------------------------------------------------

  function onTap(px: number, py: number, kind: PointerKind) {
    // A tap during the win's beat goes on to the reward screen at once.
    if (winHold > 0 && onward && !queue.busy) {
      winHold = 0;
      exit(onward);
      return;
    }
    // bossfeel15: a tap during a boss's fall (its set-piece) skips the rest and goes on.
    if (queue.busy && bossFallNow()) {
      skipFall = true;
      queue.skip();
      return;
    }
    const t0 = now();
    lastDevice = kind;
    const pick = render.pick(px, py);
    if (gameInputLocked()) {
      if (queue.busy && ownPlay && !paused && !ended && !opts.bot && !introPending()) {
        const twin =
          t0 - lastTap.t < TAP_GUARD_MS &&
          Math.hypot(px - lastTap.px, py - lastTap.py) <= TAP_GUARD_PX;
        if (!twin) tapAfter = () => onTap(px, py, kind);
        return;
      }
      if (queue.busy) {
        audio.cue('invalid');
        if (pick) render.tapFlash?.(pick, 'refused');
      }
      return;
    }
    lastTap = { px, py, t: t0 };
    if (pick === null) render.camera.focus(null);
    if (rewindArmed) {
      disarm();
      showPreview(null);
    }
    // A second tap where the first one armed confirms it, even if the camera has eased under the
    // finger since (the select zoom) and the point now lands on the next tile.
    const again =
      kind !== 'mouse' &&
      sel.armed &&
      armedAt &&
      Math.hypot(px - armedAt.px, py - armedAt.py) <= 24;
    const r: TapResult = again
      ? { kind: 'dispatch', action: sel.armed!, sel: selectionAfter(sel.armed!) }
      : resolveTap(
          state(),
          legal(),
          sel,
          pick,
          kind === 'mouse' ? 'mouse' : 'touch',
          // truth15 (38z): a tap on a target's chip aims at the target, never walks under it.
          // truth18 (casual 24/91: "No effect" from a chip tap): with the ability picked too, the
          // chip sits beside its target, so the tile under the finger is a neighbour.
          sel.unit !== null && !sel.armed ? (peekChips?.hit(px, py) ?? null) : null,
        );
    // Polish5 (critic4 #18): a second tap never fires an ability that would do nothing; it is
    // refused with a word, and the armed tile stays armed (its Confirm is greyed, "No effect").
    if (r.kind === 'dispatch' && r.action.type === 'ability' && wouldDoNothing(r.action)) {
      const note = t('battle.nothing', { name: abilityName(r.action.ability) });
      missNote = note;
      showHelp();
      ui.sayNote?.(note);
      ui.nudgeHelp();
      audio.cue('invalid');
      if (pick) render.tapFlash?.(pick, 'refused');
      return;
    }
    // taps2 (D-032, critic-casual #7): resolveTap commits a move on one tap (Undo is unlimited);
    // an ability still previews first, and the second tap on the same target (or Confirm) fires it.
    armedAt = r.kind === 'arm' ? { px, py } : null;
    // No board tap is silent (board4): its tile flashes, bone for a refusal, muted for a move
    // or a pick, charge while an ability is aimed.
    if (pick) {
      const aimed =
        r.kind === 'arm' || r.kind === 'dispatch'
          ? (r.kind === 'arm' ? r.sel.armed : r.action)?.type === 'ability'
          : sel.ability !== null;
      render.tapFlash?.(
        pick,
        r.kind === 'miss' || r.kind === 'none' ? 'refused' : aimed ? 'ability' : 'move',
      );
    }
    switch (r.kind) {
      case 'select':
        inspect(null);
        applySelection(settle(legal(), r.sel));
        audio.cue(r.cue);
        break;
      case 'miss':
        // input12 (critic11 P1): an unlit tile or the sea keeps the aim; the line says what to do
        // (a tile also says why it is unlit, from reachNote).
        missNote =
          r.why === 'unlit' && r.ability !== null && pick === null
            ? t('battle.pickLit', { name: abilityName(r.ability) })
            : r.ability !== null
              ? reachNote(r.ability, r.on ?? null, pick)
              : state().battle?.phase === 'deploy'
                ? t('battle.cantStart', { who: wrightName(sel.unit!) })
                : reachOf(legal(), sel.unit!).length > 0
                  ? t('battle.cantWalk', { who: wrightName(sel.unit!) })
                  : t('battle.moved', { who: wrightName(sel.unit!) });
        {
          const said = missNote;
          showHelp();
          // A waiting move or target holds the readout with its preview: the note goes over it.
          if (sel.armed && said) ui.sayNote?.(said);
        }
        ui.nudgeHelp();
        audio.cue('invalid');
        // input12: a short buzz on a touch refusal, where the phone has one (the tile shakes too).
        if (kind !== 'mouse') haptic(18);
        // hud8 (critic8): an empty tile the wright can't walk to also says what it is (river,
        // wet ground), in the small tip over the tile; the commands below stay as they are.
        if (r.ability === null && pick?.kind === 'tile' && state().battle?.phase === 'player') {
          inspect(pick);
        }
        break;
      case 'arm':
        applySelection(r.sel);
        // audiopass: an aimed hit that would hurt another hero (its amber warning) cautions.
        if (
          r.sel.armed?.type === 'ability' &&
          controller.preview(r.sel.armed).summary.wrightDamage > 0
        )
          sting('ui.warn');
        else audio.cue('tap');
        break;
      case 'dispatch':
        audio.cue('confirm');
        sel = r.sel;
        dispatch(r.action);
        break;
      case 'inspect':
        inspect(pick);
        audio.cue('tap');
        // guide17 (casual 100/108: Wren beside the Dredger, diagonally, and the tap did nothing
        // with no word why): a picked hero tapping a Drowned it can't hit says why, in plain words.
        if (sel.unit !== null && sel.ability === null && !sel.armed && pick?.kind === 'unit') {
          const why = unreachableWhy(pick.unit);
          if (why) {
            missNote = why;
            showHelp();
            ui.nudgeHelp();
          }
        }
        break;
      case 'none':
        inspect(null);
        break;
    }
    mark(t0);
  }

  /** Why the aimed ability can't take this tap (hud5): "Bolt can't reach the beetle: not in a line." */
  /** An ability whose preview changes nothing on the board (its card's chip: "No effect"). */
  function wouldDoNothing(a: Action): boolean {
    if (a.type !== 'ability') return false;
    const b = state().battle;
    if (!b) return false;
    return outcomeChips(b, controller.preview(a).events, 1)[0]?.kind === 'none';
  }

  /**
   * guide17: why the picked hero can't hit this Drowned with any ability it holds now ("Wren's
   * Bolt only goes straight."), or null when it can, or it has acted.
   */
  function unreachableWhy(target: string): string | null {
    const s = state();
    const u = unitById(s, target);
    if (u?.side !== 'drowned' || sel.unit === null) return null;
    const L = legal();
    const abilities = abilitiesOf(L, sel.unit);
    if (abilities.length === 0) return null;
    const ability = abilities[0]!;
    return reachNote(ability, target, null);
  }

  function reachNote(
    ability: NonNullable<Selection['ability']>,
    on: string | null,
    pick: Pick | null,
  ) {
    const s = state();
    const u = on ? unitById(s, on) : undefined;
    const tiles: { x: number; y: number }[] = [];
    if (u) {
      for (let dy = 0; dy < u.size; dy++)
        for (let dx = 0; dx < u.size; dx++) tiles.push({ x: u.x + dx, y: u.y + dy });
    } else if (pick) tiles.push({ x: pick.x, y: pick.y });
    const range = rangeOf(ability) ?? { min: 1, max: 1 };
    const why = reachReason(s, sel.unit!, ability, tiles, range);
    const name = u ? unitName(u.def) : '';
    const what = !u
      ? null
      : u.side === 'wright'
        ? name
        : name.startsWith('The ')
          ? `the ${name.slice(4)}`
          : `the ${unitShort(u.def)}`;
    // refine2 #2: flash the nearest tile that works (one that touches this Drowned first).
    const L = legal();
    const near = nearestTarget(L, sel.unit!, ability, tiles, (a) =>
      u ? controller.preview(a).events.some((e) => 'unit' in e && e.unit === u.id) : false,
    );
    if (near) {
      hintOn = true;
      render.highlight?.([near], sel.unit);
    }
    // A blocked line's reason is long enough on its own: it fits two lines at 360 px (polish11).
    const next =
      why.code === 'inTheWay' ? '' : near ? ` ${t('battle.tryGlowing')}` : ` ${t('battle.tapLit')}`;
    // critic3 #9: the rule first, in the ability's words ("Rime only goes straight."), from
    // words.refusalLine.
    // guide17: the hero's name leads ("Wren's Bolt"), the ability's second.
    // Prompts stay at 10 words or fewer: past that, the glowing tile says the rest by itself.
    const who = t('battle.whose', { who: wrightName(sel.unit!), name: abilityName(ability) });
    const rule = refusalLine(who, what, why, range);
    return wordCount(rule + next) <= 10 ? `${rule}${next}` : rule;
  }

  function onHover(p: { px: number; py: number } | null) {
    lastDevice = 'mouse';
    if (gameInputLocked()) return;
    const pick = p ? render.pick(p.px, p.py) : null;
    render.hover(pick ? { x: pick.x, y: pick.y } : null);
    if (sel.armed) return;
    const a = actionUnder(legal(), sel, state(), pick);
    showPreview(a ? controller.preview(a) : null);
  }

  const gestures = new Gestures({
    tap: onTap,
    hover: onHover,
    holdStart(px, py) {
      const pick: Pick | null = render.pick(px, py);
      render.setSeeThrough(true);
      inspect(pick);
    },
    holdEnd() {
      render.setSeeThrough(false);
      inspect(null);
    },
    pan: (dx, dy) => render.camera.panBy(dx, dy),
    zoom: (px, py, f) => render.camera.zoomAt(px, py, f),
  });

  // ---- HUD intents -----------------------------------------------------------------------------

  function onIntent(i: UiIntent) {
    const t0 = now();
    if (i.kind === 'skip') return queue.skip();
    if (i.kind === 'pause') {
      // The HUD opens its pause panel; the battle holds until it says resume.
      paused = true;
      gestures.reset();
      return;
    }
    if (gameInputLocked()) return;
    const L = legal();
    switch (i.kind) {
      case 'selectUnit':
        disarm();
        applySelection(settle(L, { unit: i.unit, ability: null, armed: null }));
        audio.cue('select');
        break;
      case 'chooseAbility': {
        disarm();
        const ability = i.ability as Selection['ability'] & string;
        const moving = sel.unit === i.unit && sel.armed?.type === 'move' ? sel.armed : null;
        if (moving && findLegal(L, moving)) {
          // Into the Breach (ux10, critic9 P2): an ability tapped while a move waits for Confirm
          // commits the move, then aims from the new tile. Undo still takes the move back.
          const after = rules.legalActions(controller.preview(moving).state);
          if (targetsOf(after, i.unit, ability as never).length > 0) {
            armedAt = null;
            audio.cue('confirm');
            sel = { unit: i.unit, ability: ability as never, armed: null };
            dispatch(moving);
          } else {
            missNote = t('battle.noTargetThere', {
              name: abilityName(ability as never),
              need: abilityNeed(ability as never),
            });
            showHelp();
            ui.nudgeHelp();
            audio.cue('invalid');
          }
          break;
        }
        if (sel.unit === i.unit && sel.ability === ability && !sel.auto) {
          // input12 (critic11 P1): the aimed ability tapped again puts it away, back to the bare
          // wright (her lit move tiles). With Cancel and the wright herself, the only ways out.
          applySelection(settle(L, { unit: i.unit, ability: null, armed: null }));
          audio.cue('cancel');
        } else if (sel.unit === i.unit && sel.ability === ability) {
          // One `settle` picked after a move (she can't move, it's all she has): it stays chosen
          // (critic2 C2), and `auto` goes, since the player has now asked for it by name.
          applySelection({ unit: i.unit, ability: ability as never, armed: sel.armed });
          audio.cue('select');
        } else if (targetsOf(L, i.unit, ability as never).length > 0) {
          applySelection({ unit: i.unit, ability: ability as never, armed: null });
          audio.cue('select');
        } else {
          // No target from here: say so (input3: no tap goes unanswered).
          missNote =
            reachOf(L, i.unit).length > 0
              ? t('battle.noTargetMove', {
                  name: abilityName(ability as never),
                  need: abilityNeed(ability as never),
                })
              : t('battle.noTargetHere', {
                  name: abilityName(ability as never),
                  need: abilityNeed(ability as never),
                });
          showHelp();
          ui.nudgeHelp();
          audio.cue('invalid');
        }
        break;
      }
      case 'cancel':
        // One step back: the waiting tap, then the ability, then the wright.
        disarm();
        applySelection(stepBack(L, sel), false);
        audio.cue('cancel');
        break;
      case 'undoMove': {
        // D-032: Undo takes back the last action of this turn, step by step (assist.undoStep:
        // core's step undo once it lands, today's undoMove until then).
        const a = undoStep(state(), L, i.unit);
        if (!a) return audio.cue('invalid');
        audio.cue('confirm');
        dispatch(a);
        break;
      }
      case 'rewind': {
        // D-032: Restart turn is unlimited (assist.restartTurn: core's restartTurn, else rewind).
        const a = restartTurn(L);
        if (!a || !turnTouched(state())) return audio.cue('invalid');
        if (!rewindArmed) {
          rewindArmed = true;
          showHelp();
          audio.cue('tap');
          return;
        }
        audio.cue('confirm');
        sel = NO_SELECTION;
        dispatch(a);
        break;
      }
      case 'endTurn': {
        const a = L.find((x) => x.type === 'endTurn' || x.type === 'confirmDeploy');
        if (!a) return audio.cue('invalid');
        // The HUD has already taken the two taps (D-012): the first showed the forecast. In deploy
        // its End turn reads Begin and raises this at once: it confirms the deploy (R-3).
        audio.cue('confirm');
        sel = NO_SELECTION;
        dispatch(a);
        break;
      }
      case 'hint':
        showHint();
        break;
      case 'hoverAbility':
        if (i.ability && sel.unit === i.unit) {
          render.select(aimHighlight(L, i.unit, i.ability as never, state(), rangeOf));
        } else render.select(highlightOf(L, sel, state(), rangeOf, render.camera.pitch));
        break;
      case 'hoverEndTurn':
        // End turn is armed or hovered: the board shows what the Drowned will do.
        if (i.on) {
          rewindArmed = false;
          showHelp();
        }
        if (!sel.armed && state().battle?.phase === 'player')
          render.showPreview(i.on ? controller.forecast() : null);
        break;
    }
    mark(t0);
  }

  // ---- the HUD's panels (D-021) --------------------------------------------------------------

  type Exit = Parameters<NonNullable<BattleOptions['onExit']>>[0];

  function onExtra(e: HudExtra) {
    switch (e.kind) {
      case 'hint': {
        // The HUD's own Hint button (one path: bindHintButton leaves it alone and only wires a
        // fallback button). A bot-driven battle has no hint.
        if (opts.bot) break;
        const t0 = now();
        showHint();
        mark(t0);
        break;
      }
      case 'move': {
        // The Move button: back to the lit tiles, whatever was aimed.
        if (gameInputLocked() || sel.unit === null) break;
        if (reachOf(legal(), sel.unit).length === 0) {
          const u = unitById(state(), sel.unit);
          missNote = u?.moved
            ? t('battle.moved', { who: wrightName(sel.unit) })
            : t('battle.cantMove', { who: wrightName(sel.unit) });
          showHelp();
          ui.nudgeHelp();
          audio.cue('invalid');
          break;
        }
        applySelection({ unit: sel.unit, ability: null, armed: null }, false);
        audio.cue('select');
        break;
      }
      case 'confirm': {
        // The Confirm button is the second tap: the same armed action, checked legal again.
        if (gameInputLocked() || !sel.armed || wouldDoNothing(sel.armed)) break;
        const a = sel.armed;
        armedAt = null;
        audio.cue('confirm');
        sel = selectionAfter(a);
        dispatch(a);
        break;
      }
      case 'resume':
        paused = false;
        break;
      case 'speed':
        drownedSpeed = e.speed;
        break;
      case 'quit':
        exit({ kind: 'title' });
        break;
      case 'continue':
        // The battle the tutorial teaches never ends the run (D-030a): its loss only retries.
        if (retry === 'tutorial' && retryState) {
          addRetrySeconds(openRetryStore(), state(), liveSeconds);
          exit({ kind: 'restart', state: retryState });
          break;
        }
        pendingEnd?.();
        pendingEnd = null;
        exit(onward ?? { kind: 'title' });
        break;
      case 'retry':
        if (retryState) {
          addRetrySeconds(openRetryStore(), state(), liveSeconds);
          // battles13: "Try again on Easy" is the same start with every wave halved.
          const b = retryState.battle;
          const start = e.easy && b ? { ...retryState, battle: easyStart(b) } : retryState;
          exit({ kind: 'restart', state: start });
        }
        break;
      case 'helpTap':
        // D-023: a tap on the help line sends an `onTap` note away and brings the next cue.
        if (tutorial) {
          showCue(tutorial.tap());
          showHelp();
        }
        break;
    }
  }

  /** Escape, back and the phone going to the background open the HUD's pause panel. */
  function openPause() {
    if (ended || paused) return;
    ui.openPause();
  }

  function restartState(): GameState {
    if (situation || state().battle?.mapId === startState.battle?.mapId)
      return structuredClone(startState);
    return freshState();
  }

  /** The HUD shows the result from the battle's last events; this decides where Continue goes. */
  function battleOver(s: GameState) {
    if (ended) return;
    ended = true;
    checkIntros(s);
    // D-032 (juice): confetti and one ping per star on a win; a soft rain on a loss. The run's
    // last battle leaves its win to the run-won screen next, which has its own confetti and
    // sting (run/flow.ts), so the climax plays once.
    if (s.battle?.phase === 'won') {
      // bossfeel15: a run battle's reward screen rings its stars as they pop (run/flow.ts).
      if (s.run?.stage !== 'won' && s.run?.stage !== 'reward')
        celebrate(battleStars(s.battle) || 1);
    } else rainOut();
    if (daily) return dailyOver(s);
    const won = s.battle!.phase === 'won';
    const report = () => {
      try {
        // D-032: lost attempts of this battle (retried) count as played time in its report.
        const carried = retry ? retrySeconds(openRetryStore(), s) : 0;
        opts.onEnded?.(s, { playSeconds: liveSeconds + carried, tutorial: taught, daily: null });
      } catch {
        // A report never stops the battle's end.
      }
    };
    // D-032: stars for a won run battle (★ win, ★★ at most one house hit, ★★★ none), kept on
    // the run so the reward screen, the run map and the run's end all read them.
    if (won && s.run && s.battle) {
      recordStars(s.run, battleStars(s.battle));
      const live = controller.state.run;
      if (live && live !== s.run) (live as StarredRun).stars = (s.run as StarredRun).stars;
      if (save) writeSave(save, s);
    }
    // D-032: any lost run battle can be played again from its start, with the hearts it began
    // with, as often as the player likes. The slot holds that start at once, so a reload or Quit
    // to title comes back to it. Nothing is reported until the player gives up the run.
    const again =
      !won && retry && s.run ? (startOf(openRetryStore(), s) ?? structuredClone(startState)) : null;
    if (again && s.run) {
      retryState = again;
      if (save) writeSave(save, again);
      pendingEnd = () => {
        report();
        forgetStart(openRetryStore());
        if (save && runOver(s)) discard(save);
      };
      onward = { kind: 'run', state: s, lastHits: turnHits };
      return;
    }
    report();
    // A run's battle: the rules have already settled it into the run (reward, lost or won, and
    // the save holds that), so Continue opens the run scene on it.
    if (s.run) {
      // The run ended with this battle: the slot is emptied now, not on the end screen, so a
      // reload from here offers no Continue for a run that is over.
      if (save && runOver(s)) discard(save);
      onward = won ? { kind: 'run', state: s } : { kind: 'run', state: s, lastHits: turnHits };
      // One win screen (osric9): a won battle that leads to the run's reward screen shows no
      // result panel of its own. The HUD's banner says why it was won; after a beat (or a tap)
      // the scene goes on to the reward, which shows the glass and the spoils.
      // screens5 (critic4 #7): the run's last win goes the same way, straight to the run-won
      // celebration (which has the confetti, the hearts and the stars), after the banner's beat.
      if (won && (s.run.stage === 'reward' || (s.run.stage === 'won' && s.run.mode === 'standard')))
        winHold = skipFall ? 0.01 : bossWin(s) ? BOSS_WIN_HOLD_S : WIN_HOLD_S;
      skipFall = false;
      return;
    }
    // A battle with no run (an old single-battle save): nothing follows it.
    if (save) discard(save);
    // A lost situation (dev) retries; everything else goes to the title.
    onward =
      (!won && situation) || opts.replay
        ? { kind: 'restart', state: restartState() }
        : { kind: 'title' };
  }

  /**
   * The squall is over: record it (best per date, PD-D3), report it (`onEnded`: Stormwatch,
   * inert if the hub URL is null), and show the daily card on the HUD's result panel. Continue
   * goes to the title; the card's second button plays the same squall again.
   */
  function dailyOver(s: GameState) {
    if (!daily || !s.battle) return;
    track?.note(s.battle);
    const result = dailyResult(daily, s.battle, track?.losses() ?? []);
    dailySave ??= openDailySave();
    const record = dailySave ? recordResult(dailySave, result) : null;
    const day = record?.days[result.date];
    try {
      opts.onEnded?.(s, {
        playSeconds: liveSeconds,
        tutorial: false,
        daily: { date: result.date, attempt: day?.attempts ?? 1 },
      });
    } catch {
      // A report never stops the battle's end.
    }
    const dw = words?.daily;
    onward = { kind: 'title' };
    const panel = doc.querySelector<HTMLElement>('.sw-result');
    const host = doc.createElement('div');
    host.className = 'sw-daily';
    host.dataset.testid = 'daily-result';
    dailyCard = mountDailyCard(host, {
      result: day?.best ?? result,
      number: daily.number,
      streaks: record ? streaks(record, utcDateKey(new Date())) : null,
      attempts: day?.attempts ?? 1,
      // One closing line: the streak, the tries and what a replay does (critic, launch1).
      done: true,
      action: {
        label: dw?.retry ?? t('daily.retry'),
        // Leaving the scene disposes the HUD, which closes its result panel.
        run: () => exit({ kind: 'restart', state: freshState() }),
      },
    });
    if (panel) {
      panel.classList.add('sw-result--daily');
      panel.insertBefore(host, panel.querySelector('.sw-panel__row'));
      // One way out: Continue (to the title). "Quit to title" would say the same thing.
      const row = panel.querySelector('.sw-panel__row');
      const buttons = row ? [...row.querySelectorAll('button')] : [];
      for (const b of buttons.slice(1)) b.hidden = true;
    } else {
      // No HUD result panel (a stand-in HUD): the card sits over the board on its own.
      host.classList.add('sw-daily--alone');
      ctx.ui.layers.panels.append(host);
    }
  }

  /**
   * The Daily Squall says so all battle long (critic, launch1: nothing in the battle said it was
   * the daily): "Daily Squall #3 · Almanac" on the Almanac card's label, which every form factor
   * shows in its top-left corner. A stand-in HUD without the card is left alone.
   */
  function tagDaily(d: DailySetup) {
    const label = doc.querySelector<HTMLElement>('.sw-alm > .sw-label');
    if (!label || label.querySelector('.sw-daily-tag')) return;
    const tag = doc.createElement('span');
    tag.className = 'sw-daily-tag';
    tag.dataset.testid = 'daily-tag';
    const title = words?.daily?.title ?? t('daily.title');
    const full = doc.createElement('span');
    full.className = 'sw-daily-tag__full';
    full.textContent = title;
    const short = doc.createElement('span');
    short.className = 'sw-daily-tag__short';
    short.textContent = title.split(' ')[0] ?? title;
    tag.append(full, short, d.number >= 1 ? ` #${d.number}` : '');
    tag.setAttribute('aria-label', d.number >= 1 ? `${title} #${d.number}` : title);
    label.prepend(tag);
  }

  function exit(to: Exit) {
    if (to.kind === 'title') save?.flush();
    if (save && to.kind !== 'title' && !runOver(to.state)) writeSave(save, to.state);
    opts.onExit?.(to);
  }

  // ---- the probe -------------------------------------------------------------------------------

  const probe: BattleProbe = {
    bark: () => barks?.showing ?? null,
    state: () => controller.state,
    legal: () => controller.legal(),
    dispatch(action) {
      if (queue.busy) throw new Error('busy: events are playing');
      return dispatch(action);
    },
    busy: () => queue.busy,
    paused: () => paused,
    selection: () => sel,
    hinted: () => hintShown?.action ?? null,
    screenOf(x, y) {
      const r = canvas.getBoundingClientRect();
      const p = render.toScreen(x, y);
      return { x: r.left + p.px, y: r.top + p.py };
    },
    skip: () => queue.skip(),
    latency: () => ({
      handler: [...latency.handler],
      frame: [...latency.frame],
      interval: [...latency.interval],
    }),
    history: () => history.map((h) => ({ ...h })),
    beats: () => beatLog.map((b) => ({ types: [...b.types], seconds: b.seconds })),
    mismatches: () => [...mismatches],
    zoom: () => render.camera.zoom,
    speed: () => drownedSpeed,
  };

  // ---- the scene -------------------------------------------------------------------------------

  return {
    name: 'battle',
    probe,
    enter() {
      ensureStyle(doc);
      // The scene's own marker (tests, and the shell's data-scene): fills the stage, takes no input.
      const marker = doc.createElement('div');
      marker.className = 'sw-battle';
      marker.dataset.testid = 'battle';
      ctx.ui.layers.panels.append(marker);
      offs.push(() => marker.remove());
      // The phone sends the page to the background (D-014): pause the battle and its sound. Back
      // in the foreground the sound returns and the pause panel stays up for the player.
      offs.push(
        onBackground(() => {
          openPause();
          ctx.audio.pause();
        }),
        onForeground(() => ctx.audio.unpause()),
      );
      // D-032: no deploy phase. A battle still in deploy is placed and begun (auto-deploy).
      startState = deployed(rules, initialState());
      const run = startState.run;
      if (run) botRng = createRng(`bot:${run.seed}/${run.region}/${run.battleIndex}`);
      controller = DEPS.createController(rules, { initial: startState, save });
      if (save) writeSave(save, startState);
      if (daily) {
        const t = createGlassTrack(daily.battle.glassMax);
        track = t;
        if (startState.battle) t.note(startState.battle);
        offs.push(controller.subscribe((_e, st) => st.battle && t.note(st.battle)));
      }
      // The tutorial teaches one battle (D-023): a run's first, whatever map the Reedwater drew
      // (flow.ts tutorialMap), and never bot runs, situations or the daily.
      tutorial = null;
      cue = null;
      if (!opts.bot && !situation && !daily && !opts.replay) {
        const store = openTutorialStore();
        tutorial = createTutorial(
          { mapId: tutorialMap(startState, FIRST_MAP), text: tutorialText(words?.tutorial) },
          store ? { progress: loadProgress(store), onProgress: (p) => saveProgress(store, p) } : {},
        );
      }
      // This battle is the one the tutorial teaches (not merely "the tutorial is unfinished":
      // after "replay the tutorial", a saved run's later battles are still real battles).
      taught =
        tutorial !== null &&
        !tutorial.finished &&
        startState.battle?.mapId === tutorialMap(startState, FIRST_MAP);
      // D-032: every hand-played battle of a standard run can be played again if lost; its
      // start (hearts and all, after auto-deploy) is kept for "Try again".
      const runBattle =
        !opts.bot && !situation && !daily && !opts.noSave && startState.run?.mode === 'standard';
      retry = retryOffer({ teaches: taught, runBattle });
      if (retry) keepStart(openRetryStore(), startState);
      retryState = null;
      pendingEnd = null;
      liveSeconds = 0;
      render = DEPS.createRender(ctx);
      fx = DEPS.createFx(ctx, render);
      audio = DEPS.createAudio(ctx);
      ui = DEPS.createUi(ctx, { audio });
      const hints = createEdgeHints(doc, ctx.ui.layers.panels);
      edges = hints;
      offs.push(() => {
        hints.dispose();
        if (edges === hints) edges = null;
      });
      const chips = createPeekChips(doc, ctx.ui.layers.layout);
      peekChips = chips;
      offs.push(() => {
        chips.dispose();
        if (peekChips === chips) peekChips = null;
      });
      if (daily) tagDaily(daily);
      drownedSpeed = ui.speed;
      ui.offerRetry?.(retry);
      queue = new EventQueue({
        players: [render, fx, ui, audio],
        onBusy: (b) => ui.setBusy(b, b && ownPlay),
        onSettled,
        onGroup: (g, d) => {
          if (beatLog.length < 200) beatLog.push({ types: g.map((e) => e.type), seconds: d });
        },
      });
      for (const l of [render, fx, ui, audio]) l.sync(startState);
      offs.push(ui.onIntent(onIntent), ui.onExtra(onExtra));
      if (!opts.bot) {
        const hb = bindHintButton(doc, doc.body, ctx.ui.layers.panels, () => {
          const t0 = now();
          showHint();
          mark(t0);
        });
        hintButton = hb;
        offs.push(() => {
          hb.dispose();
          if (hintButton === hb) hintButton = null;
        });
      }
      offs.push(bindGestures(canvas, gestures, now));
      const onDown = (e: PointerEvent) => {
        lastDevice =
          e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
        // The inspect card goes at the next press anywhere (hud4): it never outstays the tap that
        // opened it. A tap that inspects again reopens it when the finger lifts. hud17: its own
        // "More" (a boss card's other rules) is the one press that keeps it.
        const more = e.target instanceof Element && e.target.closest('.sw-insp__morebtn');
        if (inspected && !more) inspect(null);
        // pace7 (feel7 E2): a press that starts during the Drowned turn fast-forwards it while held.
        if (fastPlayback && queue.busy) held.add(e.pointerId);
      };
      const onUp = (e: PointerEvent) => {
        held.delete(e.pointerId);
      };
      doc.addEventListener('pointerdown', onDown, { capture: true });
      doc.addEventListener('pointerup', onUp, { capture: true });
      doc.addEventListener('pointercancel', onUp, { capture: true });
      offs.push(() => {
        doc.removeEventListener('pointerdown', onDown, { capture: true });
        doc.removeEventListener('pointerup', onUp, { capture: true });
        doc.removeEventListener('pointercancel', onUp, { capture: true });
        held.clear();
      });
      sel = NO_SELECTION;
      ended = false;
      winHold = 0;
      onward = null;
      applySelection(NO_SELECTION, false);
      showForecast(startState);
      lastWeather = startState.battle?.almanac.current?.kind ?? null;
      weatherRibbonIn = 0;
      weatherRibbonKind = null;
      if (!opts.bot && !situation) {
        const bk = createBarks({ doc, host: ctx.ui.layers.panels });
        barks = bk;
        offs.push(() => {
          bk.dispose();
          if (barks === bk) barks = null;
        });
        const it = createIntros({ doc, host: ctx.ui.layers.panels });
        intros = it;
        offs.push(() => {
          it.dispose();
          if (intros === it) intros = null;
        });
        // onboard13: the first battle's Drowned are taught on the board (the red-badge line points
        // at one), so their cards are spent here, never shown a battle late.
        if (taught) {
          const defs = (startState.battle?.units ?? [])
            .filter((u) => u.side === 'drowned' && u.hp > 0)
            .map((u) => u.def);
          it.taughtHere([...new Set(defs)]);
        }
        // intro9 (critic8 P1: on Continue the card came 1-4 s after the board, as the player
        // tapped): a battle's cards open now, before the board's first frame takes a tap.
        // intro10: later turns' cards open on the Drowned turn's settle the same way.
        checkIntros(startState);
      }
    },
    exit() {
      for (const off of offs.splice(0)) off();
      dailyCard?.dispose();
      dailyCard = null;
      doc.querySelector('.sw-daily--alone')?.remove();
      queue.clear();
      for (const l of [render, fx, ui, audio]) l.dispose();
      save?.flush();
    },
    update(dt) {
      gestures.tick(now());
      if (ctx.input.pressed('back')) onBack();
      else if (
        ctx.input.pressed('confirm') &&
        !gameInputLocked() &&
        sel.armed &&
        !wouldDoNothing(sel.armed)
      ) {
        audio.cue('confirm');
        const a = sel.armed;
        sel = NO_SELECTION;
        dispatch(a);
      }
      if (!paused) {
        liveSeconds += dt;
        const step = dt * (fastPlayback ? drownedPace(drownedSpeed, held.size > 0) : 1);
        if (queue.busy) playSeconds += dt;
        queue.update(step);
        for (const l of [render, fx, ui, audio]) l.update(dt);
        edgeTick();
        peekChips?.tick(peekAt, peekAvoid);
        if (hintStepTwo) stepTwo();
        if (weatherRibbonIn > 0) {
          weatherRibbonIn -= dt;
          if (weatherRibbonIn <= 0 && weatherRibbonKind) {
            // A card is up (a boss's, say): the ribbon waits for it, never sweeps under it.
            if (intros?.open()) {
              weatherRibbonIn = 0.25;
              // final5: the weather's own card (or section, intro9) names the weather already.
              if (intros.kinds().includes(`weather:${weatherRibbonKind}`)) {
                weatherRibbonKind = null;
                weatherRibbonIn = 0;
              }
            } else {
              ribbon(weatherRibbonText(weatherRibbonKind), 'gold');
              weatherRibbonKind = null;
            }
          }
        }
        if (winHold > 0 && !queue.busy) {
          winHold -= dt;
          if (winHold <= 0 && onward) exit(onward);
        }
        if (opts.bot && !queue.busy && !ended) {
          botWait -= dt;
          if (botWait <= 0) {
            botWait = 0.15;
            const b = state().battle;
            const a =
              b && (b.phase === 'player' || b.phase === 'deploy')
                ? DEPS.chooseBotAction(rules, state(), botRng)
                : null;
            if (a) dispatch(a);
          }
        }
      } else {
        render.update(0);
      }
    },
    render(frame, _camera, alpha) {
      render.render(frame, alpha);
      fx.render(frame, alpha);
      const t = now();
      if (pendingFrameMark !== null) {
        latency.frame.push(t - pendingFrameMark);
        latency.interval.push(lastRenderAt > 0 ? t - lastRenderAt : 0);
        if (latency.frame.length > 50) {
          latency.frame.shift();
          latency.interval.shift();
        }
        pendingFrameMark = null;
      }
      lastRenderAt = t;
    },
  };

  function onBack() {
    // Paused: the HUD's panel takes Escape itself (and says resume).
    if (paused || ended) return;
    if (queue.busy) return queue.skip();
    if (rewindArmed) {
      disarm();
      showHelp();
      return;
    }
    if (sel.unit) {
      audio.cue('cancel');
      return applySelection(stepBack(legal(), sel), false);
    }
    openPause();
  }
}

/**
 * For the title's Continue: the saved run's place ("The Reedwater, battle 2 of 3"), "" for a
 * save with nothing to name (a plain "Continue"), or null when nothing is saved.
 */
export function savedRunLabel(): string | null {
  const save = DEPS.openSave();
  if (!save) return null;
  // D-018: a discarded slot holds { state: null }; savedRun reads that as no run.
  const saved = savedRun(save);
  if (!saved) return null;
  const s = resume(save);
  if (!s || (!s.run && !s.battle)) return null;
  return runLabel(contentAndRules().content as ContentPack, s) ?? saved.label ?? '';
}
