/**
 * The HUD (C11 `UiLayer`): Almanac card, storm-glass, wright cards, ability bar, readout, undo,
 * rewind, End turn, the turn banner, the inspect card, and the pause and result panels.
 *
 * It reads `GameState` and describes it; it never calls the rules or the controller. Every
 * button raises a `UiIntent` (or, for what C11 has no intent for yet, a `HudExtra`: see the
 * Requests in docs/archive/workstreams/hud.md).
 *
 * Touch first (D-012): nothing depends on hover. End turn takes two taps (the first raises
 * `hoverEndTurn` for the forecast and arms a confirm; the second ends), except a mouse click
 * whose hover forecast already showed no house hit. Hover only adds previews.
 *
 * DOM writes are cached (written only on change); `update(dt)` allocates nothing.
 */

import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import type { FormFactor, PanelHandle, WidgetHandle } from '@thunderclap-engine/engine/ui';
import { h } from '@thunderclap-engine/engine/ui';
import { sting } from '../audio/stings';
import { loadContent, type UiTagId } from '../content';
import { FIRST_HERO } from '../content/registry';
import { beats } from '../fx/beats';
import { groupDuration, HOUSE_BEAT } from '../fx/durations';
import type { SwCtx } from '../game/engine';
import type { RetryOffer } from '../game/retry';
import type { HudPart, Pick, ScreenInsets, UiIntent, UiLayer } from '../game/view';
import { createRules } from '../rules';
import { GROUNDED_REACH, HEADWIND_IMPACT } from '../rules/abilities';
import { battleAim, battleGoals, battleStars, starsInReach } from '../rules/goals';
import type {
  AbilityId,
  AlmanacCard,
  BattleState,
  GameEvent,
  GameState,
  Preview,
  RulesApi,
  Unit,
  UnitId,
  WrightId,
} from '../rules/types';
import { aimsFoesOnly } from '../scenes/battle-model';
import { helpsFromHere } from '../scenes/guide-truth';
import {
  abilityIcon,
  type IconName,
  iconSvg,
  setGlyph,
  setIcon,
  type WrightFace,
  weatherGlyph,
  wrightFace,
} from './glyphs';
import { createHeroPanel } from './hero-panel';
import { isDoomLine } from './hint';
import { openHowTo } from './howto';
import { createIdleNudge, type IdleLine, idleLine } from './idle';
import { createKitStrip, type KitState } from './kit-card';
import {
  boardRoom,
  HERO_PANEL_MIN,
  HUD_FORMS,
  HUD_PLACES,
  landscapeForecastFits,
  landscapeRects,
  type WidgetName,
} from './layout';
import { heroDownLine, heroDowns, outcomeChips, outcomeWords } from './outcome';
import { endSubtitle, type Readout, readPreview } from './readout';
import { openSettings as openSettingsSheet } from './settings';
import { ensureHudStyles } from './styles';
import { nextWeather } from './weather-next';
import {
  ABILITY_NAME,
  ABILITY_SHORT,
  ABILITY_TEXT,
  abilityNeed,
  almanacBand,
  armorWords,
  BAND_SIGN,
  BOSS_TURN_WORDS,
  bandLabel,
  bossFallWords,
  coldNote,
  diveWords,
  drownedNote,
  END_ARIA,
  FIRST_RISE_BANNER,
  healthWords,
  intentWords,
  isBossDef,
  isWright,
  keepNumbers,
  nextCardLine,
  phaseWords,
  resultPanel,
  resultWords,
  riseWords,
  stepBanner,
  TOWN_WORD,
  tagWords,
  tileAt,
  tileWords,
  townWords,
  turnLabel,
  UNDO_WORDS,
  UPGRADE_NAME,
  UPGRADE_TEXT,
  UPGRADE_WRIGHT,
  unitAt,
  unitName,
  unitTags,
  WEATHER_NAME,
  WEATHER_WHEN,
  WRIGHT_ABILITIES,
  WRIGHT_COLOR,
  WRIGHT_IDS,
  WRIGHT_NAME,
  WRIGHT_ROLE,
  weatherEffect,
  weatherShort,
  weatherTip,
} from './words';

/** What the HUD raises that C11's `UiIntent` has no kind for yet (Requests, hud.md). */
export type HudExtra =
  | { kind: 'continue' }
  | { kind: 'quit' }
  | { kind: 'resume' }
  | { kind: 'speed'; speed: 1 | 2 }
  /** The player tapped the help line (a tutorial note goes on tap, D-023). */
  | { kind: 'helpTap' }
  /** The Confirm button: do the action `setCommand` said is waiting (input2). */
  | { kind: 'confirm' }
  /** The Move button: back to choosing a tile to move to (input2). */
  | { kind: 'move' }
  /** D-032: the loss panel's "Try again" (only when `offerRetry` offered one). */
  | { kind: 'retry'; easy?: boolean }
  /** D-032: the Hint button (`data-action="hint"`). The help lane wires what it shows. */
  | { kind: 'hint' };

/**
 * What the selected wright can do right now, from the rules' legal list (input2). The HUD has
 * the state but not `legal()`, so the scene tells it.
 */
export interface HudCommand {
  /** The selected wright can still move. */
  canMove: boolean;
  /** Its abilities with at least one legal target. The others read "No target from here". */
  usable: readonly string[];
  /**
   * The action waiting for its second tap, as Confirm should say it: 'move' or an ability id.
   * null: nothing waits, and Confirm is hidden.
   */
  confirm: string | null;
  /**
   * While a move waits for Confirm (hud5): the abilities that will have a target from the
   * previewed tile, so their reasons speak of where the wright is going. null: no move waits.
   */
  afterMove?: readonly string[] | null;
  /**
   * rime1: of `usable`, the abilities with a target that does something to the Drowned (a hit,
   * push or freeze). One that is usable but not listed only reaches friends, houses or empty
   * tiles from here, and says so ("No Drowned in reach"). Absent or null: unknown, say nothing.
   */
  foes?: readonly string[] | null;
  /**
   * clarity12: with no ability chosen, how many Drowned the board marks as the ability's live
   * targets (the kit strip counts them). Absent or null: not counted.
   */
  peek?: number | null;
}

/**
 * The device has no mouse at all (launch1: a finger never reads "Click"): no pointer that can
 * hover. A touch laptop with a trackpad still clicks.
 */
/** The frost chip's band: the snowflake as text (U+FE0E), never a colour emoji. */
export const CHIP_FROST = 'On \u2744\ufe0e tiles';

/**
 * The weather chip's band word: the shortest true one, so name and band sit on two lines in the
 * top bar at 360 px (hud5, uxa11y #2, critic4 #9). The long label ("3 marked tiles") stays in the
 * chip's accessible name and in the sheet a tap opens.
 */
/**
 * hud17 (casual 101): a boss card's second line, its weak spot in a few words: what lightning,
 * or ice does to it. Null when nothing marks one (the "Beat it" line then says it all).
 */
function bossWeakSpot(def: string, tags: readonly UiTagId[]): string | null {
  if (tags.includes('conducts')) return 'Weak spot: lightning runs through it in water.';
  // kit17: the Anchor is the only boss Rime can freeze (its chain stops for a turn).
  if (def === 'anchor') return 'Weak spot: Rime stops its chain for a turn.';
  return null;
}

export function chipBand(card: AlmanacCard): string {
  if (card.kind === 'squall') {
    const n = card.marks.length;
    return n === 0 ? 'No marks' : `${n} ${n === 1 ? 'mark' : 'marks'}`;
  }
  if (card.kind === 'fog') return card.hide === 0 ? 'Hides none' : `Hides ${card.hide}`;
  if (card.kind === 'calm') return 'Next is wide';
  if (card.axis === null || card.bands.length === 0) return 'No tiles';
  // intro9 (critic8 P2): the board draws puddles, arrows or snowflakes now, never stripes.
  // intro10 (critic9 P2: "On snowfla…" at 390): the chip's band has ~55 px at 360, so frost says
  // its sign as the glyph ("On ❄ tiles", text presentation) and a wide card says "Wide band"
  // (the sheet a tap opens names its sign: "On tiles with puddles (wide)").
  if (card.wide) return 'Wide band';
  if (card.kind === 'frost') return CHIP_FROST;
  return `On ${BAND_SIGN[card.kind === 'gust' ? 'gust' : 'rain']}`;
}

function touchOnly(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return !matchMedia('(any-hover: hover)').matches && matchMedia('(any-pointer: coarse)').matches;
}

/**
 * "Click" or "Tap" (launch1): the most recent pointerdown decides, and touch wins on a device
 * with no mouse whatever a synthetic event says. Nothing pressed yet: "Tap".
 */
export function clickWord(lastPointer: string, noMouse: boolean = touchOnly()): 'Click' | 'Tap' {
  return lastPointer === 'mouse' && !noMouse ? 'Click' : 'Tap';
}

export type { HudPart, ScreenInsets };

/** Every part `highlight` accepts, in the order the tutorial teaches them. */
export const HUD_PARTS: readonly HudPart[] = [
  'almanac',
  'glass',
  'abilities',
  'endTurn',
  'forecast',
];

/** The mixer levers the HUD drives. Structural, so the HUD never imports src/audio (SwAudio fits). */
export type HudBus = 'master' | 'music' | 'sfx';
export interface HudAudio {
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  volume(bus: HudBus): number;
  setVolume(bus: HudBus, volume: number): void;
}

export interface HudOptions {
  /** The audio layer, for the mute toggle and the pause panel's volume sliders. */
  audio?: HudAudio;
  /**
   * Where the HUD's own settings (the Drowned-act speed) persist. Default: the engine save store
   * on the host's storage. Tests pass a `MemoryStorage`, or `null` for memory only.
   */
  storage?: StorageLike | null;
}

/** What the HUD saves under its own key (D-016, D-021), next to the audio mixer. */
export interface HudSettings {
  speed: 1 | 2;
}

/** The HUD's save slot: `thunderclap:squallwright:hud`. */
export const HUD_SAVE = { game: 'squallwright', slot: 'hud' } as const;

const isHudSettings = (v: unknown): v is HudSettings =>
  typeof v === 'object' &&
  v !== null &&
  ((v as HudSettings).speed === 1 || (v as HudSettings).speed === 2);

function openSettings(storage: StorageLike | null | undefined): SaveStore<HudSettings> {
  return createSaveStore<HudSettings>({
    ...HUD_SAVE,
    version: 1,
    defaults: () => ({ speed: 1 }),
    schema: isHudSettings,
    debounceMs: 0,
    ...(storage !== undefined ? { storage, autoFlush: false } : {}),
  });
}

/** `UiLayer` plus the HUD's optional extras. Callers that only know C11 use `UiLayer`. */
export interface HudLayer extends UiLayer {
  /** Continue / quit from the result and pause panels, resume, and the Drowned-act speed. */
  onExtra(fn: (extra: HudExtra) => void): () => void;
  /** The end-turn forecast, shown under End turn without waiting for a tap. null hides it. */
  setForecast(preview: Preview | null): void;
  /** One line of help in the readout strip (D-014: at most one on screen). null hides it. */
  /**
   * `more`: the line is a note that the next tap on it moves past (a tutorial note), so it
   * carries a small "Next" chip that says so.
   */
  setHelp(text: string | null, more?: boolean): void;
  /**
   * What the selected wright can do and what waits for a confirm (input2). null: unknown, and
   * the HUD falls back to what the state alone says (every ability of a ready wright is on).
   */
  setCommand(command: HudCommand | null): void;
  /**
   * The wrights that can still act (polish7): those with a legal move or a legal ability target
   * left this turn, from the scene's `canStillAct`. The headline, the wrights' cards and End
   * turn's confirm all read this one list. null: unknown, and the HUD falls back to the state
   * (not acted, not frozen).
   */
  setActive?(ids: readonly string[] | null): void;
  /**
   * The last tap changed nothing the player can see (the same line twice, a tile out of reach):
   * the help line moves once, so every tap is answered (input3).
   */
  nudgeHelp(): void;
  /**
   * Why the last tap did nothing, over a waiting action's readout too (hud5): with a move or a
   * target waiting for Confirm, the readout shows the preview, so a refusal would go unheard.
   * The note stays until the selection or the preview changes, or the line is tapped.
   */
  sayNote?(text: string): void;
  /**
   * The Drowned-act speed (1 or 2), as saved. Read it once at battle start; the pause panel
   * raises `{ kind: 'speed' }` when the player changes it (already saved by then).
   */
  readonly speed: 1 | 2;
  /** Set the Drowned-act speed the pause panel shows, and save it. */
  setSpeed(speed: 1 | 2): void;
  /**
   * Open the pause panel exactly as the Pause button does: it raises `{ kind: 'pause' }`, and
   * the panel says `resume` when it closes. For Escape, Back and the phone going to the background.
   */
  openPause(): void;
  /**
   * D-023: a pulsing charge outline on one named part for a tutorial cue; null clears it. One at
   * a time. `forecast` marks wherever the forecast shows now (under End turn, in the readout
   * line, or in the End turn button in portrait).
   */
  highlight(part: HudPart | null): void;
  /**
   * D-030a: what a loss of this battle offers. Set at battle start, before any loss can play:
   * `tutorial` and `always` put "Try again" on the loss panel (raising `retry`), and `always`
   * adds "Give up the run" (raising `continue`); null (the default) is the plain loss panel.
   */
  offerRetry?(offer: RetryOffer): void;
  /**
   * D-030b: every dispatch's events, as the rules gave them (before playback, which a skip
   * drops), so the loss panel can count the houses hit in the losing turn.
   */
  heard?(events: readonly GameEvent[]): void;
  /** What the HUD covers from each viewport edge, in CSS px (see `UiLayer.safeInsets`). */
  safeInsets(): ScreenInsets;
}

/**
 * How long a step banner stays, in seconds at 1× (hud3). It was 1.1 s plus the fade for every
 * step, about 1.5 s a turn on a phone. Now: "Your move" 0.9 s, the Drowned's steps 0.75 s, both
 * halved at 2× (never under 0.45 s), and "Your move" goes as soon as the player taps a wright.
 * Nothing is lost: the turn count stays in the rail, End turn lights when it's your move, and
 * the step's own marks (orange intents, the Almanac tiles) stay on the board.
 */
const BANNER_S = { player: 0.9, other: 0.75 } as const;
const BANNER_MIN_S = 0.45;
export function bannerSeconds(step: string, speed: 1 | 2): number {
  const base = step === 'player' ? BANNER_S.player : BANNER_S.other;
  return Math.max(BANNER_MIN_S, base / speed);
}
const STEP_S = 0.4;
/**
 * pace7 (feel7 E1): the Drowned's turn has one banner, a strip that stays up from End turn to
 * "Your turn" and changes its words in place ("Weather" → "The Drowned move" → "More Drowned" →
 * "Heads up"), with a short crossfade, instead of six banners that each faded in, held and went.
 * A step's words cost no time of their own when the beat after them shows the step (the storm,
 * the ribbon, the attacks); the two that only set up what follows wait one crossfade, so the
 * words are in before the board moves. Steps with nothing to show this turn (Calm weather, no
 * surfacing, the Almanac's quiet draw) keep the strip's last words and cost nothing.
 */
export const STRIP_STEP_S: Readonly<Record<string, number>> = {
  weather: 0,
  drowned: 0,
  surface: 0.1,
  telegraph: 0.1,
};
/** Steps the turn ribbon (render/playback, juice) announces; the HUD banner skips them (D-032). */
const RIBBON_STEPS: ReadonlySet<string> = new Set(['player', 'drowned']);

/** The Engine's waking holds longer than a step banner: it is the fight's turning point. */
const PHASE_BANNER_S = 2.6;
/** A house hit's beat: the board's and fx's (pace7, fx/durations HOUSE_BEAT). */
const HOUSE_S = HOUSE_BEAT;
/** bossfeel15: the boss set-piece banner waits this long into the killing beat (the blow lands). */
const FALL_BANNER_AT = 0.3;

// Cached DOM writes.
/**
 * The rules, for one thing only: the end-turn forecast after a previewed action
 * (`forecastTurn` on the preview's own state), so the action readout can say what it changes.
 * The same code the controller runs on a copy; made on first use.
 */
let forecastRules: RulesApi | null = null;
/**
 * D-032 (lane help): does the rules' own step undo apply here? Core adds an `undo` action that
 * takes back the last action of the turn, abilities included. Until it lands this is false and
 * Undo stays a move undo. SWAP POINT: once core's `canUndo(state)` exists, it can replace this.
 */
function stepUndoLegal(g: GameState | null): boolean {
  return actionLegal(g, 'undo');
}

/**
 * Whether every target the aimed ability can take is a Drowned (Rime): the board marks those with
 * a chip, not a lit tile, so the ability card's line says "a marked Drowned" (onboard13 #10).
 */
function aimsFoesOnlyNow(g: GameState | null, unit: UnitId, ability: AbilityId): boolean {
  if (g?.battle?.phase !== 'player') return false;
  try {
    forecastRules ??= createRules(loadContent());
    return aimsFoesOnly(g, forecastRules.legalActions(g), unit, ability);
  } catch {
    return false;
  }
}

/** Is an action of this type legal now (player phase only)? Undo and Restart turn read this. */
function actionLegal(g: GameState | null, type: string): boolean {
  if (!g?.battle || g.battle.phase !== 'player') return false;
  try {
    forecastRules ??= createRules(loadContent());
    return forecastRules.legalActions(g).some((a) => (a.type as string) === type);
  } catch {
    return false;
  }
}

function forecastAfter(p: Preview): Preview | null {
  try {
    forecastRules ??= createRules(loadContent());
    return forecastRules.forecastTurn(p.state);
  } catch {
    return null; // a stand-in state the real rules can't read: the line just leaves it out
  }
}

/**
 * truth15 (ITB critic: "the move silently used up Osric's action"): a hero may always act after
 * moving (R-0.2), but a move can leave them where no ability reaches anything. The move's line
 * says so before it is made: "Osric can't act from there". Null when the hero acts from the new
 * tile, already acted, or the state can't be read.
 */
export function noActAfter(p: Preview, unit: string | null): string | null {
  if (!unit) return null;
  const w = p.state.battle?.units.find((u) => u.id === unit);
  if (w?.side !== 'wright' || w.acted || w.frozen || p.state.battle?.phase !== 'player') {
    return null;
  }
  try {
    forecastRules ??= createRules(loadContent());
    const name = WRIGHT_NAME[w.def as keyof typeof WRIGHT_NAME] ?? w.def;
    const acts = forecastRules
      .legalActions(p.state)
      .some((a) => a.type === 'ability' && a.unit === unit);
    if (!acts) return `${name} can’t act from there`;
    // guide17 (casual 090: a move left Hesper nothing to hit, silently): Wren can always zap
    // empty grass, so "can act" alone never warned. With Drowned on the board, the line also
    // shows when nothing the hero can do from the new tile hits one (or saves a house).
    const foes = p.state.battle?.units.some((u) => u.side === 'drowned' && u.hp > 0);
    if (foes && !helpsFromHere(forecastRules, p.state, unit)) {
      return `${name} can’t hit a Drowned from there`;
    }
    return null;
  } catch {
    return null;
  }
}

/** The loss panel's second offer (battles13): the same battle with fewer Drowned coming. */
const EASY_RETRY_WORDS = 'Try again on Easy';

/** "Turn 3 of 5" → "3 of 5" (refine1: calmer than "3/5"; the word "Turn" sits above it). */
const turnNumber = (label: string): string => label.slice(5);

function text(el: Element, s: string): void {
  if (el.textContent !== s) el.textContent = s;
}
/** The least height the inspect card takes under the storm-glass before it moves right (hud5). */
const INSPECT_MIN = 96;

function flag(el: HTMLElement | SVGElement, name: string, on: boolean): void {
  if (on !== el.hasAttribute(`data-${name}`)) el.toggleAttribute(`data-${name}`, on);
}
function attr(el: Element, name: string, v: string | null): void {
  if (v === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== v) el.setAttribute(name, v);
}
function show(el: HTMLElement, on: boolean): void {
  if (el.hidden === on) el.hidden = !on;
}
function disable(el: HTMLButtonElement, off: boolean): void {
  if (el.disabled !== off) el.disabled = off;
}

interface WrightCard {
  el: HTMLButtonElement;
  role: HTMLElement;
  /** The hero's HP as a number, on the portrait's badge (D-032). */
  hpNum: HTMLElement;
  pips: HTMLElement[];
  state: HTMLElement;
  kit: HTMLElement;
}

interface AbilityButton {
  el: HTMLButtonElement;
  name: HTMLElement;
  text: HTMLElement;
  /** Damage and range, shown while the ability is armed (input3). */
  stat: HTMLElement;
  /** What the next tap does, shown while the ability is armed (input3). */
  tip: HTMLElement;
  /** The ability's icon and its damage number, the chip's face (D-032: icon + number). */
  ico: SVGSVGElement;
  num: HTMLElement;
  /**
   * Portrait's second line (refine3 #2, #8): one short status, or icon-and-number chips. Line 1
   * is the icon and the name; nothing else, so the card never runs past two lines.
   */
  line: HTMLElement;
  lineKey: string;
  ability: AbilityId | null;
}

const ABILITY_DEFS = loadContent().abilities;

/**
 * The armed panel's short line for an ability that takes the first thing in its line (polish11,
 * critic10: "range 1–4" promised a beetle past the water). The stat line keeps its numbers.
 */
const FIRST_IN_LINE: Readonly<Partial<Record<AbilityId, string>>> = {
  gust: 'Hurls the first unit until it slams',
  rime: 'Freezes the first unit in line',
  draft: 'Pulls the first unit 2 tiles',
};

/** The part of a battle an ability's live numbers read: its upgrades. */
type Ups = { upgrades: BattleState['upgrades'] };

/**
 * An ability's reach as the rules play it now, upgrades included (refine3 #8, critic2: Bolt
 * still said "range 1–4" with Long reach lighting 6 tiles). The same sum as `boltTargets`.
 */
export function liveRange(a: AbilityId, b: Ups | null): { min: number; max: number } | null {
  const d = ABILITY_DEFS[a];
  if (!d) return null;
  const reach = a === 'bolt' && b?.upgrades.includes('grounded') ? GROUNDED_REACH : 0;
  return { min: d.minRange, max: d.maxRange + reach };
}

/**
 * The hit an ability deals as the rules play it now (kit17: the lance hits 2 and freezes, no
 * shatter); Headwind makes Gust's slam 4. The number on the button and in the stat line.
 */
export function liveHit(a: AbilityId, b: Ups | null): number {
  const d = ABILITY_DEFS[a];
  if (!d) return 0;
  if (d.style === 'hurl' && b?.upgrades.includes('headwind')) return d.damage + HEADWIND_IMPACT;
  return d.damage;
}

/** "1–6", "1": a reach in numbers. */
const rangeText = (r: { min: number; max: number }): string =>
  r.min === r.max ? String(r.max) : `${r.min}–${r.max}`;

/**
 * "Hits 2 · range 1–4", "Range 2–3": the numbers of an ability, from its definition and the
 * run's upgrades. Short enough for one line of the narrowest landscape column (88 px of 11 px).
 */
export function abilityStat(a: AbilityId, b: Ups | null = null): string {
  const d = ABILITY_DEFS[a];
  const r = liveRange(a, b);
  if (!d || !r) return '';
  // Both ends, always (ux10, critic9: Rime's "range 4" read as exactly 4).
  const range = `range ${rangeText(r)}`;
  const hit = liveHit(a, b);
  const out = hit > 0 ? `hits ${hit} · ${range}` : range;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/**
 * An ability's words with its reach as played now: content says "1 to 4 away" and "within 4";
 * Long reach makes both 6 (refine3 #8).
 */
export function liveAbilityWords(a: AbilityId, words: string, b: Ups | null): string {
  const d = ABILITY_DEFS[a];
  const r = liveRange(a, b);
  if (!d || !r || r.max === d.maxRange) return words;
  return words
    .replace(`${d.minRange} to ${d.maxRange}`, `${r.min} to ${r.max}`)
    .replace(`within ${d.maxRange}`, `within ${r.max}`);
}

/** One chip of the portrait card's second line: an icon and a number, or a short word. */
interface LineChip {
  icon: IconName | null;
  text: string;
  tone: 'good' | 'bad' | 'plain';
}

/** The card's numbers as chips: damage, then reach ("⚔3 ◎1–6"). */
function statChips(a: AbilityId, b: Ups | null): LineChip[] {
  const d = ABILITY_DEFS[a];
  const r = liveRange(a, b);
  const out: LineChip[] = [];
  const hit = d ? liveHit(a, b) : 0;
  if (hit > 0) out.push({ icon: 'sword', text: String(hit), tone: 'plain' });
  if (r) out.push({ icon: 'target', text: rangeText(r), tone: 'plain' });
  return out;
}

/**
 * The short line under an armed ability's numbers, less what the numbers already say (ux10,
 * critic9: Draft read "Hits 1 · range 2–4 / Hits 1, pulls 2 tiles"). "Pulls 2 tiles".
 */
export function aimedShort(a: AbilityId): string {
  const first = FIRST_IN_LINE[a];
  if (first) return first;
  const s = ABILITY_SHORT[a];
  const rest = s.replace(/^hits (for )?\d+(,| and)\s*/i, '');
  return rest === s ? s : rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** Stars for a won battle (battles13): the rules' `battleStars`, so the panel and the run agree. */
export function starsShown(b: BattleState): 0 | 1 | 2 | 3 {
  return battleStars(b);
}

/**
 * Why an ability's button can do nothing useful, in its own short words (rime1), or null.
 * `empty`: no legal target at all; `noFoe`: targets, but no Drowned among them.
 */
export function whyNothing(empty: boolean, noFoe: boolean, canMove: boolean): string | null {
  // critic3 #8: never "walk first" for an ability that works here; say which it is.
  if (empty) return canMove ? 'Nothing in line — use it after a move' : null;
  if (noFoe) return canMove ? 'No Drowned in reach — move, or use it here' : 'No Drowned in reach';
  return null;
}

export function createHud(ctx: SwCtx, opts: HudOptions = {}): HudLayer {
  const audio = opts.audio ?? null;
  const settings = openSettings(opts.storage);
  ensureHudStyles();
  const ui = ctx.ui;
  const layout = ui.layout;
  layout.setForms(HUD_FORMS);

  const intentSubs = new Set<(i: UiIntent) => void>();
  const extraSubs = new Set<(e: HudExtra) => void>();
  const emit = (i: UiIntent) => {
    for (const fn of intentSubs) fn(i);
  };
  const emitExtra = (e: HudExtra) => {
    for (const fn of extraSubs) fn(e);
  };

  // ---- State the HUD keeps (everything else is read from the last GameState) ----
  let game: GameState | null = null;
  /** The tutorial cue's highlighted part (D-023); null when none. */
  let hlPart: HudPart | null = null;
  let sel: { unit: UnitId | null; ability: string | null } = { unit: null, ability: null };
  let busy = false;
  let action: Readout | null = null;
  /** The action preview itself: the armed ability's panel names who it touches (input3). */
  let actionPreview: Preview | null = null;
  let forecast: Readout | null = null;
  /** Why a switched-off Undo or Rewind did nothing, on the help line until the next thing. */
  let ctlNote: string | null = null;
  /** The end-turn forecast as handed to setForecast (what action readouts are read against). */
  let forecastNow: Preview | null = null;
  /** The forecast came from our own hoverEndTurn (true) rather than setForecast. */
  let hoverForecast = false;
  /** We raised hoverEndTurn{on:true} and have not lowered it. */
  let endHover = false;
  let armed = false;
  let lastPointer = '';
  let help: string | null = null;
  /**
   * The idle nudge (screens2, ui/idle.ts): one plain line, once a battle, when it is the
   * player's move and nothing has happened for a while. It borrows the help line and the
   * tutorial's charge outline, and any tap, key or move sends it away.
   */
  const idle = createIdleNudge();
  let idleNudge: IdleLine | null = null;
  let mouseSeen = false;
  let command: HudCommand | null = null;
  /** `setActive`'s list: who can still act. null: read it from the state. */
  let active: readonly string[] | null = null;
  let speed: 1 | 2 = settings.get().speed;
  const saveSpeed = (s: 1 | 2) => {
    speed = s;
    if (settings.get().speed !== s) settings.set({ speed: s });
  };
  /** Glass as the HUD shows it: moves with houseHit during play, snaps to the state on sync. */
  let glassShown = -1;
  /** D-030a: what this battle's loss panel offers (`offerRetry`). */
  let retryOffer: RetryOffer = null;
  /** D-030b: houses hit in the turn last dispatched (`heard`), for the loss panel's cause line. */
  let turnHits = 0;
  let hitsTurn = -1;
  let cardKey = '';
  let bannerLeft = 0;
  /** bosses14: a dive or rise banner waiting for its blow to land (s left), or null. */
  let turnedIn: { words: { title: string; note: string }; left: number } | null = null;
  /** bossfeel15: the boss set-piece banner, waiting for the killing blow to land (s). */
  let fallIn: { reason: string; b: BattleState; left: number } | null = null;
  let disposed = false;

  const pointer = (e: PointerEvent) => {
    lastPointer = e.pointerType;
  };

  // ---- Almanac ----
  const almGlyph = weatherGlyph(null);
  const almName = h('span', { class: 'sw-alm__name' });
  const almBand = h('span', { class: 'sw-alm__band' });
  const almFx = h('div', { class: 'sw-alm__fx' });
  const almShort = h('div', { class: 'sw-alm__short' });
  const almWhen = h('div', { class: 'sw-alm__when' }, WEATHER_WHEN);
  const almNext = h('div', { class: 'sw-alm__next' });
  // hud17 (casual 025, itb #10): portrait's one weather widget says now and next together,
  // "RAIN on puddles / → Next: Wind", where a badge and a separate "Next turn" chip disagreed.
  const almThenName = h('b', { class: 'sw-alm__then-name' });
  const almThen = h(
    'span',
    { class: 'sw-alm__then', 'data-testid': 'weather-next', hidden: true },
    'Next: ',
    almThenName,
  );
  const almMore = h('div', { class: 'sw-alm__more' }, 'Tap for more.');
  const almanac = h(
    'button',
    {
      class: 'sw-hud sw-card sw-alm',
      type: 'button',
      'aria-label': 'Weather card',
      on: { click: () => openAlmanac() },
    },
    h('span', { class: 'sw-label' }, 'Weather'),
    h(
      'div',
      { class: 'sw-alm__head' },
      almGlyph,
      h(
        'div',
        { class: 'sw-alm__titles' },
        h('span', { class: 'sw-alm__now' }, almName, almBand),
        almThen,
      ),
    ),
    almFx,
    almShort,
    almWhen,
    almNext,
    almMore,
  );

  // ---- Storm-glass ----
  const glassNum = h('span', { class: 'sw-glass__num' });
  const glassMarks = h('div', { class: 'sw-glass__marks', 'aria-hidden': 'true' });
  const marks: HTMLElement[] = [];
  const glass = h(
    'div',
    { class: 'sw-hud sw-card sw-glass', role: 'meter', 'aria-label': TOWN_WORD },
    // hearts18: the run's health is the town's (each house hit costs it 1), so it wears the
    // house icon and says "Town"; hearts are the heroes' alone (their portraits and plates).
    h('div', { class: 'sw-glass__row' }, iconSvg('house', 'sw-glass__house'), glassNum),
    h('span', { class: 'sw-label sw-glass__label' }, TOWN_WORD),
    glassMarks,
  );

  // ---- Turn and pause ----
  const turnCount = h('span', { class: 'sw-turn__count' });
  // Its own span so landscape's narrow box can stack it under the number (refine3 #10).
  const turnKind = h('span', { class: 'sw-turn__kind' }, BOSS_TURN_WORDS);
  const turnBoss = h(
    'span',
    { class: 'sw-turn__boss' },
    h('span', { class: 'sw-turn__dot' }, ' · '),
    turnKind,
  );
  const turnNum = h('span', { class: 'sw-turn__num' }, turnCount, turnBoss);
  // A boss battle has no turn limit (rules: turnLimit 0), so its count is a bare number with the
  // fight's name beside it: "Turn 3 · Boss" (refine3 #10; "no rush" read as odd copy).
  // battles13: the one goal badge, in portrait: the stars still in reach (drawn by CSS, so the
  // slot's text stays "Turn 2/4"), over "Turn 2/4", over what to do now ("Hold the shore").
  const turnStars = [0, 1, 2].map(() => h('span', { class: 'sw-turn__star' }));
  const turnStarRow = h('span', { class: 'sw-turn__stars', 'aria-hidden': 'true' }, ...turnStars);
  const turnAim = h('span', { class: 'sw-turn__aim' });
  const turnText = h(
    'span',
    { class: 'sw-turn__text' },
    turnStarRow,
    h('span', { class: 'sw-turn__head' }, h('span', { class: 'sw-turn__word' }, 'Turn '), turnNum),
    turnAim,
  );
  const pauseBtn = h(
    'button',
    {
      class: 'sw-hb sw-hb--ghost',
      type: 'button',
      'aria-label': 'Pause',
      on: { click: () => openPause() },
    },
    iconSvg('pause'),
  );
  // Always reachable (beside pause): one tap mutes everything. Hidden with no audio handle.
  const muteBtn = h('button', {
    class: 'sw-hb sw-hb--ghost',
    type: 'button',
    on: {
      click: () => {
        if (!audio) return;
        audio.setMuted(!audio.muted);
        renderMute();
      },
    },
  });
  let muteShown: boolean | null = null;
  function renderMute(): void {
    if (!audio) {
      muteBtn.hidden = true;
      return;
    }
    if (audio.muted === muteShown) return;
    muteShown = audio.muted;
    muteBtn.replaceChildren(iconSvg(muteShown ? 'muted' : 'sound'));
    muteBtn.setAttribute(
      'aria-label',
      muteShown ? 'Sound off. Tap to turn on' : 'Sound on. Tap to mute',
    );
    muteBtn.setAttribute('aria-pressed', String(muteShown));
  }
  renderMute();
  const turn = h(
    'div',
    { class: 'sw-hud sw-turn' },
    turnText,
    h('div', { class: 'sw-turn__btns' }, muteBtn, pauseBtn),
  );

  // ---- Wright cards ----
  const units = h('div', { class: 'sw-hud sw-units' });
  const cards = new Map<WrightId, WrightCard>();
  for (const id of WRIGHT_IDS) {
    const role = h('span', { class: 'sw-wcard__role' }, WRIGHT_ROLE[id]);
    const pips: HTMLElement[] = [];
    const hp = h('span', { class: 'sw-wcard__hp', 'aria-hidden': 'true' });
    for (let i = 0; i < 3; i++) {
      const p = h('span', { class: 'sw-pip' });
      pips.push(p);
      hp.append(p);
    }
    const state = h('span', { class: 'sw-wcard__state' });
    const kit = h('span', { class: 'sw-wcard__kit' });
    // flow15 (panel: an unlabelled green "3"): a heart and the number, so it reads as health.
    const hpVal = h('span', { class: 'sw-wcard__hpval' });
    const hpNum = h(
      'span',
      { class: 'sw-wcard__hpnum', 'aria-hidden': 'true' },
      h('span', { class: 'sw-wcard__heart' }, '\u2665'),
      hpVal,
    );
    // The round portrait (D-032): the hero's face, an HP badge, and a tick once it is done.
    const face = h(
      'span',
      { class: 'sw-wcard__face', 'aria-hidden': 'true' },
      wrightFace(id as WrightFace),
      hpNum,
      iconSvg('check', 'sw-wcard__tick'),
    );
    const el = h(
      'button',
      {
        class: 'sw-card sw-wcard',
        type: 'button',
        'data-wright': id,
        style: { '--sw-wright': WRIGHT_COLOR[id] },
        'aria-pressed': 'false',
        on: {
          pointerdown: pointer,
          click: () => {
            if (!game?.battle?.units.some((u) => u.id === id)) return;
            const pick = (): void => {
              disarm();
              emit({ kind: 'selectUnit', unit: id });
            };
            // camera17 (itb #6): a pick while the player's own action plays out runs once it
            // settles, never lost; during the Drowned's turn it waits for the player again.
            if (busy) {
              if (ownBusy) pressAfter = pick;
              return;
            }
            pick();
          },
        },
      },
      face,
      h('span', { class: 'sw-wcard__name' }, WRIGHT_NAME[id], role),
      hp,
      state,
      h('span', {}),
      kit,
    );
    cards.set(id, { el, role, hpNum: hpVal, pips, state, kit });
    units.append(el);
  }

  // ---- Abilities ----
  const abilWho = h('div', { class: 'sw-abil__who' });
  const abilHint = h('div', { class: 'sw-abil__hint' }, 'Tap a hero to act');
  const abilRow = h('div', { class: 'sw-abil__row' });
  const abilButtons: AbilityButton[] = [];
  for (let i = 0; i < 2; i++) {
    const name = h('span', { class: 'sw-abtn__name' });
    const txt = h('span', { class: 'sw-abtn__text' });
    const stat = h('span', { class: 'sw-abtn__stat' });
    const tip = h('span', { class: 'sw-abtn__tip' });
    const ico = iconSvg('target', 'sw-abtn__ico');
    const num = h('span', { class: 'sw-abtn__num', 'aria-hidden': 'true' });
    const line = h('span', { class: 'sw-abtn__line', 'aria-hidden': 'true' });
    stat.hidden = true;
    tip.hidden = true;
    const b: AbilityButton = {
      el: h(
        'button',
        { class: 'sw-hb sw-abtn', type: 'button', 'aria-pressed': 'false' },
        ico,
        num,
        h('span', { class: 'sw-abtn__head' }, name, stat),
        txt,
        tip,
        line,
      ),
      name,
      text: txt,
      stat,
      tip,
      ico,
      num,
      line,
      lineKey: '',
      ability: null,
    };
    b.el.addEventListener('pointerdown', pointer);
    b.el.addEventListener('click', () => {
      const u = sel.unit;
      if (!u || !b.ability) return;
      disarm();
      emit({ kind: 'chooseAbility', unit: u, ability: b.ability });
    });
    // Hover previews are an extra for a mouse; a tap's preview comes from chooseAbility.
    b.el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && sel.unit && b.ability && !b.el.disabled) {
        emit({ kind: 'hoverAbility', unit: sel.unit, ability: b.ability });
      }
    });
    b.el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && sel.unit) {
        emit({ kind: 'hoverAbility', unit: sel.unit, ability: null });
      }
    });
    abilButtons.push(b);
    abilRow.append(b.el);
  }
  const cancelBtn = h(
    'button',
    {
      class: 'sw-hb sw-hb--ghost sw-abil__cancel',
      type: 'button',
      'aria-label': 'Cancel',
      on: { click: () => emit({ kind: 'cancel' }) },
    },
    iconSvg('close'),
  );
  const cancelWord = h('span', { class: 'sw-abil__cancel-word' }, 'Cancel');
  cancelBtn.append(cancelWord);
  // Cancel sits in the head row beside the wright's name, so arming an ability never makes the
  // rail taller and the ability buttons stay under the thumb (critic P1-6).
  // Confirm does what the second tap on the tile does, for players who look for a button. It
  // takes the name's place in the head row, so it never pushes the ability buttons down.
  /** Under Confirm for an ability. D-032: abilities undo too now, so it no longer warns. */
  const confirmSub = h('span', { class: 'sw-abil__confirm-sub' }, 'Can take back');
  const confirmBtn = h(
    'button',
    {
      class: 'sw-hb sw-hb--primary sw-abil__confirm',
      type: 'button',
      on: { click: () => emitExtra({ kind: 'confirm' }) },
    },
    h('span', { class: 'sw-abil__confirm-word' }, 'Confirm'),
    confirmSub,
  );
  confirmBtn.hidden = true;
  // hud13: Confirm lives in End turn's slot (see `end`), so the screen has ONE gold button: End
  // turn, or Confirm while a target waits. Never two side by side.
  // Move is a choice like the abilities, so "what can I do" is one list of labelled buttons.
  const moveText = h('span', { class: 'sw-abtn__text' });
  const moveBtn = h(
    'button',
    {
      class: 'sw-hb sw-abil__move',
      type: 'button',
      'aria-pressed': 'false',
      on: { click: () => emitExtra({ kind: 'move' }) },
    },
    iconSvg('move', 'sw-abtn__ico'),
    h('span', { class: 'sw-abtn__name' }, 'Move'),
    moveText,
  );
  const abilHead = h('div', { class: 'sw-abil__head' }, abilWho);
  // One row for Move with Cancel always beside it. taps2 (critic-casual #7): Confirm never takes
  // Move's slot (the button under the thumb never changes meaning); it sits after the aimed
  // ability's panel, in the place the other ability steps out of while a target waits.
  const abilAct = h('div', { class: 'sw-abil__act' }, moveBtn, cancelBtn);
  const abilities = h('div', { class: 'sw-hud sw-abil' }, abilHead, abilHint, abilAct, abilRow);
  // A switched-off button swallows its tap, so the rail hears it instead (the buttons let it
  // through, see styles) and asks the scene, which says why nothing can happen (input3).
  abilities.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    const on = (el: HTMLElement): boolean => {
      if (el.hidden) return false;
      const r = el.getBoundingClientRect();
      return (
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      );
    };
    if (moveBtn.hasAttribute('data-spent') && on(moveBtn)) {
      emitExtra({ kind: 'move' });
      return;
    }
    for (const b of abilButtons) {
      if (sel.unit && b.ability && b.el.hasAttribute('data-empty') && on(b.el)) {
        emit({ kind: 'chooseAbility', unit: sel.unit, ability: b.ability });
        return;
      }
    }
    // Any other switched-off command (the wright has acted): the line above says who is next.
    if (on(moveBtn) || abilButtons.some((b) => on(b.el))) nudge();
  });

  // clarity12: the kit strip over the ability button: what it does, a tiny card of it, and where
  // it works now. A tap on it aims the ability, as the button does.
  const kitStrip = createKitStrip(document, () => {
    const a = abilButtons[0]?.ability;
    if (!sel.unit || !a) return;
    disarm();
    emit({ kind: 'chooseAbility', unit: sel.unit, ability: a });
  });

  // boardspace: the hero panel under the board (portrait): a chip tap picks, as the face does.
  const heroPanel = createHeroPanel(document, (id) => cards.get(id)?.el.click(), HERO_PANEL_MIN);
  let heroRoom = -1;

  function nudge(): void {
    readout.removeAttribute('data-nudge');
    // Reading the box restarts the animation when the attribute comes back.
    void readout.offsetWidth;
    readout.setAttribute('data-nudge', '');
  }

  // ---- Undo and rewind ----
  const undoSub = h('span', { class: 'sw-ctl__sub' }, 'Move');
  const rewindSub = h('span', { class: 'sw-ctl__sub' });
  const undoBtn = h(
    'button',
    {
      class: 'sw-hb',
      type: 'button',
      'aria-label': 'Undo move',
      on: {
        click: () => {
          // D-032: the scene takes back the last action (assist.undoStep); the unit is a
          // preference for today's move undo.
          const u = undoTarget() ?? (canStepUndo() ? (sel.unit ?? FIRST_HERO) : null);
          if (u) {
            disarm();
            emit({ kind: 'undoMove', unit: u });
          }
        },
      },
    },
    iconSvg('undo'),
    h('span', { class: 'sw-ctl__lines' }, UNDO_WORDS.label, undoSub),
  );
  const rewindBtn = h(
    'button',
    {
      class: 'sw-hb',
      type: 'button',
      'aria-label': `${UNDO_WORDS.restart}: ${UNDO_WORDS.restartTip}`,
      on: {
        click: () => {
          disarm();
          emit({ kind: 'rewind' });
        },
      },
    },
    iconSvg('restart'),
    // "Restart turn" in both orientations (hud5, uxa11y #15). D-032: unlimited, so no "1 left" counter.
    h(
      'span',
      { class: 'sw-ctl__lines' },
      h('span', {}, 'Restart', h('span', { class: 'sw-ctl__long' }, ' turn')),
      rewindSub,
    ),
  );
  // D-032: the Hint slot. The help lane wires what a tap shows (the strong bot's next action);
  // the HUD only raises `{ kind: 'hint' }`.
  const hintBtn = h(
    'button',
    {
      class: 'sw-hb sw-ctl__hint',
      type: 'button',
      'data-action': 'hint',
      'aria-label': 'Hint: show a good next move',
      on: {
        click: () => {
          if (playing()) emitExtra({ kind: 'hint' });
        },
      },
    },
    iconSvg('hint'),
    h('span', { class: 'sw-ctl__lines' }, 'Hint'),
  );
  const controls = h('div', { class: 'sw-hud sw-ctl' }, undoBtn, rewindBtn, hintBtn);
  // A switched-off button swallows its tap, so the row hears it instead (the buttons let it
  // through, see styles) and the help line says why nothing can be taken back.
  controls.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    const on = (el: HTMLElement): boolean => {
      const r = el.getBoundingClientRect();
      return (
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      );
    };
    const why = on(undoBtn) ? whyNoUndo() : on(rewindBtn) ? whyNoRewind() : null;
    if (why === null) return;
    ctlNote = why;
    action = null;
    actionPreview = null;
    render();
    nudge();
  });

  // ---- End turn ----
  /** How long SKIP ignores presses after End turn is committed or playback starts. */
  const SKIP_GUARD_MS = 600;
  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let busySince = Number.NEGATIVE_INFINITY;
  let committedAt = Number.NEGATIVE_INFINITY;
  let endDownAt = Number.NEGATIVE_INFINITY;
  /** End turn was just committed: the playback that follows is the Drowned's turn. */
  let endPending = false;
  /** The playback now running is the enemy's turn (it has a step in it), not a wright's move. */
  let enemyPlay = false;
  /**
   * camera17 (panel16 itb #6: "taps get eaten"): a press on a hero's portrait or End turn made
   * while the player's own action (a move, a cast) still plays. The buttons used to be dead for
   * that half second, so the first tap after a move did nothing. It now runs once the playback
   * settles (after the battle has read the new state), like the tap had come a moment later.
   */
  let pressAfter: (() => void) | null = null;
  /** The playback running is one the battle named as the player's own (`setBusy(on, own)`). */
  let ownBusy = false;
  /**
   * An End press that begins this soon after a press on Confirm is the second half of a double
   * tap on Confirm (End takes its slot once it hides), not a request to end the turn
   * (harden-polish5): dropped. Any other End press during the player's own playback is held.
   */
  const PRESS_GUARD_MS = 250;
  let confirmDownAt = Number.NEGATIVE_INFINITY;
  /** pace7: the Drowned turn's strip is up (the banner, held until "Your turn" or the settle). */
  let strip = false;
  /** What the dispatch being played will show (from `heard`): the strip skips empty steps. */
  let turnHas = { weather: true, surface: true };
  const endWord = h('span', {}, 'End turn');
  const endSub = h('span', { class: 'sw-end__sub' });
  // Read aloud, the word and the line under it are two phrases ("End turn, 1 house hit"), never
  // one run-on ("End turn1 house hit", uxa11y #13). The comma is for the ear only.
  const endSep = h('span', { class: 'sw-sr' }, ', ');
  const endBtn = h(
    'button',
    { class: 'sw-hb sw-hb--primary sw-end__btn', type: 'button', 'aria-describedby': 'sw-end-fc' },
    endWord,
    endSep,
    endSub,
  );
  const endFc = h('div', { class: 'sw-end__fc', id: 'sw-end-fc' });
  const end = h('div', { class: 'sw-hud sw-end' }, endFc, endBtn, confirmBtn);
  endBtn.addEventListener('pointerdown', pointer);
  endBtn.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse' && playing()) raiseEndHover(true);
  });
  endBtn.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !armed) raiseEndHover(false);
  });
  // A SKIP press counts only from a tap that began on SKIP, well after the turn was committed
  // (harden-polish5 P1: a double tap on Confirm landed on SKIP and cut the Drowned's turn from 4 s
  // to 1 s, hearts lost unseen). A keyboard press (no pointer) needs only the wait.
  endBtn.addEventListener('pointerdown', () => {
    endDownAt = now();
  });
  confirmBtn.addEventListener('pointerdown', () => {
    confirmDownAt = now();
  });
  endBtn.addEventListener('click', (e) => onEnd(e.detail === 0));

  // ---- Readout / help line ----
  const readLead = h('span', { class: 'sw-read__lead' });
  const readBody = h('span', { class: 'sw-read__body' });
  // One line box (lead and body inline), so a long line wraps to two inside the band (D-025).
  const readout = h(
    'div',
    { class: 'sw-hud sw-read', 'aria-live': 'polite' },
    h('span', { class: 'sw-read__line' }, readLead, readBody),
  );
  let readKey = '';
  let helpMore = false;
  // The help line is tappable (D-023: a tutorial note goes on tap). Only while it shows help.
  const helpTap = () => {
    if (ctlNote) {
      ctlNote = null;
      render();
    } else if (readMode() === 'help') emitExtra({ kind: 'helpTap' });
  };
  readout.addEventListener('click', helpTap);
  readout.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      helpTap();
    }
  });

  // ---- Floating: banner and inspect card, over the board's edges ----
  const floatHost = ui.layers.layout;
  const bannerTitle = h('div', { class: 'sw-banner__title' });
  const bannerNote = h('div', { class: 'sw-banner__note' });
  // bossfeel15: the boss set-piece's hero line, under the banner's note (else hidden).
  const bannerBark = h('div', { class: 'sw-banner__bark', hidden: true });
  const banner = h(
    'div',
    { class: 'sw-float sw-card sw-banner', 'aria-live': 'polite' },
    bannerTitle,
    bannerNote,
    bannerBark,
  );
  function setBark(who: WrightId | null, line: string | null): void {
    bannerBark.hidden = !who || !line;
    if (!who || !line) {
      bannerBark.replaceChildren();
      bannerBark.removeAttribute('data-who');
      return;
    }
    const name = h('span', { class: 'sw-banner__who' });
    name.textContent = WRIGHT_NAME[who];
    const said = h('span', { class: 'sw-banner__line' });
    said.textContent = `\u201c${line}\u201d`;
    bannerBark.replaceChildren(name, said);
    bannerBark.setAttribute('data-who', who);
  }
  const inspName = h('div', { class: 'sw-insp__name' });
  const inspMeta = h('div', { class: 'sw-insp__meta' });
  // A boss's health: one pip per point, the wounded line marked (R-12.x.0). A meter for readers.
  const inspHp = h('div', {
    class: 'sw-insp__hp',
    role: 'meter',
    'aria-valuemin': '0',
    hidden: true,
  });
  const inspTags = h('div', { class: 'sw-insp__tags', hidden: true });
  const inspLines = h('div', { class: 'sw-insp__lines' });
  // hud17 (casual 101): a boss card reads three short lines (what it does, its weak spot, how to
  // beat it); its other rules wait behind "More", the one live control on the card.
  const inspMore = h('div', { class: 'sw-insp__lines sw-insp__more', hidden: true });
  const inspMoreBtn = h(
    'button',
    {
      class: 'sw-insp__morebtn',
      type: 'button',
      hidden: true,
      'aria-expanded': 'false',
      on: {
        click: (e: Event) => {
          e.stopPropagation();
          const open = inspMore.hidden === true;
          show(inspMore, open);
          text(inspMoreBtn, open ? 'Less' : 'More');
          attr(inspMoreBtn, 'aria-expanded', String(open));
          placeInspect();
        },
      },
    },
    'More',
  );
  const insp = h(
    'div',
    { class: 'sw-float sw-card sw-insp', hidden: true },
    inspName,
    inspMeta,
    inspHp,
    inspTags,
    inspLines,
    inspMore,
    inspMoreBtn,
  );
  floatHost.append(banner, insp, heroPanel.el);

  // ---- Place the widgets ----
  const els: Record<WidgetName, HTMLElement> = {
    almanac,
    glass,
    turn,
    units,
    abilities,
    kit: kitStrip.el,
    controls,
    end,
    readout,
  };
  const handles: WidgetHandle[] = [];
  layout.batch(() => {
    for (const name of Object.keys(els) as WidgetName[]) {
      const p = HUD_PLACES[name];
      handles.push(layout.add(els[name], { place: p.place, order: p.order, id: `hud-${name}` }));
    }
  });
  // One-shot animations drop their trigger once played (polish1). The layout re-parents a widget
  // when the form factor changes (a phone rotated), and a re-inserted node restarts any CSS
  // animation its attributes still ask for: the Almanac flipped again on every rotation, and the
  // layout measured it mid-flip (its rotateY box) and reported it overflowing its region.
  const ONE_SHOT: Readonly<Record<string, string>> = {
    'sw-flip': 'data-flip',
    'sw-crack': 'data-lost',
    'sw-gain': 'data-gain',
  };
  const endOneShot = (e: AnimationEvent) => {
    const a = ONE_SHOT[e.animationName];
    if (a && e.target instanceof Element) e.target.removeAttribute(a);
  };
  almanac.addEventListener('animationend', endOneShot);
  glass.addEventListener('animationend', endOneShot);
  // Tab order follows the screen, top to bottom (uxa11y #32): the engine lays its regions out as
  // top, left, right, bottom, then the card and caption lanes, so in portrait Undo and End turn
  // came before the heroes above them. The regions are placed by grid area, not by order, so the
  // lanes can step in front of the bottom bar without moving on screen. Once, while nothing in
  // them has focus.
  const readingOrder = () => {
    const root = floatHost.matches('.tc-layout')
      ? floatHost
      : floatHost.querySelector<HTMLElement>('.tc-layout');
    const region = (n: string) =>
      root?.querySelector<HTMLElement>(`:scope > .tc-region[data-region="${n}"]`) ?? null;
    const bottom = region('bottom');
    const lanes = [region('captionLane'), region('cardLane')].filter(
      (e): e is HTMLElement => e !== null,
    );
    if (!bottom || lanes.length === 0) return;
    const after = lanes.some(
      (e) => bottom.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    if (after) bottom.before(...lanes);
  };
  readingOrder();
  const offLayout = layout.onChange(() => {
    readingOrder();
    placeFloats();
    render(); // the form factor decides where the forecast shows
  });

  // ---- Panels ----
  let panel: PanelHandle | null = null;
  const closePanel = () => {
    const p = panel;
    panel = null;
    if (p?.open) p.close();
  };

  function openAlmanac(): void {
    const b = game?.battle;
    const card = b?.almanac.current ?? null;
    closePanel();
    const soon = b && card ? nextWeather(b) : null;
    const wideLine = nextCardLine(card, b?.almanac.wideNext ?? false, b);
    const nextLine = soon
      ? `Next turn: ${WEATHER_NAME[soon]}${wideLine?.includes('wide') ? ', twice as wide' : ''}.`
      : wideLine;
    const content = h(
      'div',
      { class: 'sw-panel' },
      h(
        'div',
        { class: 'sw-alm__head' },
        weatherGlyph(card?.kind ?? null),
        h(
          'div',
          { class: 'sw-alm__titles' },
          h('span', { class: 'sw-alm__name' }, card ? cardName(card) : 'No card'),
          h('span', { class: 'sw-alm__band' }, card ? bandLabel(card) : ''),
        ),
      ),
      h(
        'p',
        { class: 'sw-alm__fx' },
        card ? weatherEffect(card, b, forecastNow?.events) : 'New weather comes each turn.',
      ),
      h('p', { class: 'sw-panel__note' }, WEATHER_WHEN),
      card && weatherTip(card.kind)
        ? h('p', { class: 'sw-panel__note' }, `Tip: ${weatherTip(card.kind)}`)
        : '',
      nextLine ? h('p', { class: 'sw-panel__note' }, nextLine) : '',
      h(
        'div',
        { class: 'sw-panel__row' },
        h('button', { class: 'sw-hb', type: 'button', on: { click: closePanel } }, 'Close'),
      ),
    );
    panel = ui.stack.push({
      content,
      label: 'Weather card',
      modal: true,
      dismissible: true,
      closeOnBackdrop: true,
      className: 'sw-panel-host',
      onClose: () => {
        panel = null;
      },
    });
  }

  function openPause(): void {
    disarm();
    emit({ kind: 'pause' });
    closePanel();
    const one = h(
      'button',
      { class: 'sw-hb', type: 'button', 'aria-pressed': String(speed === 1) },
      '1×',
    );
    const two = h(
      'button',
      { class: 'sw-hb', type: 'button', 'aria-pressed': String(speed === 2) },
      '2×',
    );
    const pick = (s: 1 | 2) => {
      saveSpeed(s);
      one.setAttribute('aria-pressed', String(s === 1));
      two.setAttribute('aria-pressed', String(s === 2));
      emitExtra({ kind: 'speed', speed: s });
    };
    one.addEventListener('click', () => pick(1));
    two.addEventListener('click', () => pick(2));
    const resume = () => {
      closePanel();
    };
    const sound: HTMLElement[] = [];
    if (audio) {
      // A switch, and it reads as one (uxa11y #17): "Sound" beside "On" or "Off", the state.
      const mute = h('button', {
        class: 'sw-hb sw-switch',
        type: 'button',
        role: 'switch',
        'aria-label': 'Sound',
      });
      const showMute = () => {
        mute.textContent = audio.muted ? 'Off' : 'On';
        mute.setAttribute('aria-checked', String(!audio.muted));
        renderMute();
      };
      mute.addEventListener('click', () => {
        audio.setMuted(!audio.muted);
        showMute();
      });
      showMute();
      sound.push(
        h('div', { class: 'sw-seg' }, h('span', { class: 'sw-seg__label' }, 'Sound'), mute),
      );
      const buses: [HudBus, string][] = [
        ['master', 'Volume'],
        ['music', 'Music'],
        ['sfx', 'Effects'],
      ];
      for (const [bus, label] of buses) {
        const input = h('input', {
          class: 'sw-vol',
          type: 'range',
          min: '0',
          max: '100',
          step: '5',
          value: String(Math.round(audio.volume(bus) * 100)),
          'aria-label': label,
        }) as HTMLInputElement;
        input.addEventListener('input', () => audio.setVolume(bus, Number(input.value) / 100));
        sound.push(
          h('label', { class: 'sw-seg' }, h('span', { class: 'sw-seg__label' }, label), input),
        );
      }
    }
    // hud13: upright phones keep the dock to Undo, Hint and End turn; Restart turn waits here,
    // one tap behind pause, where a rare big step back belongs.
    let restart: HTMLElement | string = '';
    if (portrait() && playing()) {
      const btn = h(
        'button',
        {
          class: 'sw-hb',
          type: 'button',
          'data-testid': 'pause-restart',
          'aria-label': `${UNDO_WORDS.restart}: ${UNDO_WORDS.restartTip}`,
          on: {
            click: () => {
              closePanel();
              disarm();
              emit({ kind: 'rewind' });
            },
          },
        },
        UNDO_WORDS.restart,
      ) as HTMLButtonElement;
      btn.disabled = rewindBtn.disabled;
      restart = btn;
    }
    const content = h(
      'div',
      { class: 'sw-panel' },
      h('h2', { class: 'sw-panel__title' }, 'Paused'),
      h(
        'div',
        { class: 'sw-pause' },
        h(
          'div',
          { class: 'sw-pause__col' },
          h(
            'div',
            { class: 'sw-seg' },
            h('span', { class: 'sw-seg__label' }, 'Enemy speed'),
            one,
            two,
          ),
          ...sound.slice(0, 1),
        ),
        sound.length > 1 ? h('div', { class: 'sw-pause__col' }, ...sound.slice(1)) : '',
      ),
      h(
        'div',
        { class: 'sw-panel__row' },
        h(
          'button',
          { class: 'sw-hb sw-hb--primary', type: 'button', on: { click: resume } },
          'Resume',
        ),
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            on: {
              click: () => {
                closePanel();
                emitExtra({ kind: 'quit' });
              },
            },
          },
          'Back to title',
        ),
        restart,
        // clarity: the how-to cards open over the pause panel and close back to it.
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            'data-testid': 'pause-howto',
            on: {
              click: () => openHowTo(ui.stack, floatHost.ownerDocument, loadContent().text.howto),
            },
          },
          'How to play',
        ),
        // settings20: the Settings sheet opens over the pause sheet and closes back to it.
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            'data-testid': 'pause-settings',
            on: {
              click: () =>
                openSettingsSheet({ stack: ui.stack, doc: floatHost.ownerDocument, from: 'pause' }),
            },
          },
          'Settings',
        ),
      ),
      h('p', { class: 'sw-panel__note' }, 'The run saves after every move.'),
    );
    panel = ui.stack.push({
      content,
      label: 'Paused',
      modal: true,
      dismissible: true,
      className: 'sw-panel-host',
      onClose: (reason) => {
        panel = null;
        if (reason !== undefined) emitExtra({ kind: 'resume' });
      },
    });
  }

  /**
   * The result panel, for a win and a loss: what the glass lost, what is left (after any mending
   * the run did, from `glassRestored`), houses saved, Drowned sunk, wrights hurt, and Continue.
   * Continue raises `{ kind: 'continue' }`: on a win the run goes on, on a loss it is over.
   */
  function openResult(
    outcome: 'won' | 'lost',
    reason: string,
    b: BattleState,
    state: GameState,
    mended: number,
    lastHits: number,
  ): void {
    closePanel();
    const words = resultPanel(outcome, reason, b, state.run, mended, {
      lastHits,
      retry: retryOffer,
    });
    const button = (label: string, extra: HudExtra, primary: boolean, testid: string) =>
      h(
        'button',
        {
          class: primary ? 'sw-hb sw-hb--primary' : 'sw-hb',
          type: 'button',
          'data-testid': testid,
          on: {
            click: () => {
              closePanel();
              emitExtra(extra);
            },
          },
        },
        label,
      );
    // D-030a: a loss that can be played again leads with the retry; the run's end (if this loss
    // can end it) comes second, then the title.
    const row = words.retry
      ? [
          button(words.retry, { kind: 'retry' }, true, 'result-retry'),
          // battles13: after a loss, the same battle with every wave halved (once is enough; the
          // tutorial's battle has no waves to halve).
          b.easy || retryOffer !== 'always'
            ? null
            : button(EASY_RETRY_WORDS, { kind: 'retry', easy: true }, false, 'result-easy'),
          words.end ? button(words.end, { kind: 'continue' }, false, 'result-end-run') : null,
          button('Back to title', { kind: 'quit' }, false, 'result-quit'),
        ]
      : [
          button(words.go, { kind: 'continue' }, true, 'result-continue'),
          button('Back to title', { kind: 'quit' }, false, 'result-quit'),
        ];
    // D-032: a win shows its stars (1–3: battles13's `battleStars`, the run's own count), a
    // loss a warm "so close" face. Both lead the panel, big, over the words.
    const stars = outcome === 'won' ? starsShown(b) : 0;
    const crest =
      outcome === 'won'
        ? h(
            'div',
            {
              class: 'sw-result__stars',
              role: 'img',
              'aria-label': `${stars} of 3 stars`,
              'data-stars': String(stars),
            },
            ...[0, 1, 2].map((i) =>
              h(
                'span',
                { class: 'sw-result__star', ...(i < stars ? { 'data-on': '' } : {}) },
                iconSvg('star'),
              ),
            ),
          )
        : h(
            'div',
            {
              class: 'sw-result__crest',
              'aria-hidden': 'true',
              // The town spent: an empty house, never a full one over "0 / 10" (uxa11y #7).
              ...(b.glass <= 0 ? { 'data-empty': '' } : {}),
            },
            iconSvg('house'),
          );
    const content = h(
      'div',
      { class: 'sw-panel sw-result', 'data-outcome': outcome },
      crest,
      h('h2', { class: 'sw-panel__title' }, words.title),
      h('p', { class: 'sw-panel__note' }, words.note),
      h(
        'dl',
        { class: 'sw-panel__stats' },
        ...words.stats.flatMap((x) => [
          h('dt', {}, x.label),
          h('dd', x.tone ? { 'data-tone': x.tone } : {}, x.value),
        ]),
      ),
      words.good ? h('p', { class: 'sw-panel__good' }, words.good) : null,
      h(
        'p',
        {
          class: 'sw-panel__heroes',
          'data-testid': 'result-heroes',
          ...(words.heroes.hurt ? { 'data-hurt': '' } : {}),
        },
        h('span', { class: 'sw-panel__heart', 'aria-hidden': 'true' }, '\u2665'),
        words.heroes.text,
      ),
      words.foot ? h('p', { class: 'sw-panel__note' }, words.foot) : null,
      h('div', { class: 'sw-panel__row' }, ...row),
    );
    panel = ui.stack.push({
      content,
      label: words.title,
      // An alert dialog, so a screen reader speaks the result when it opens.
      role: 'alertdialog',
      modal: true,
      dismissible: false,
      className: 'sw-panel-host',
      onClose: () => {
        panel = null;
      },
    });
    render(); // the help line and the rail's hint step aside under the panel
  }

  // ---- Rules reads (never rules calls) ----
  const battle = (): BattleState | null => game?.battle ?? null;
  const wright = (id: UnitId | null): Unit | null => {
    if (!id) return null;
    const b = battle();
    const u = b?.units.find((x) => x.id === id);
    return u && u.side === 'wright' ? u : null;
  };
  const playing = (): boolean => !busy && battle()?.phase === 'player';
  /** Deploy (R-3): End turn reads Begin and confirms the deploy in one tap; it has no risk. */
  const deploying = (): boolean => !busy && battle()?.phase === 'deploy';
  const canEnd = (): boolean => playing() || deploying();
  /** calm16 (R-10.1b): the calm opening turn: End turn reads Ready, one tap, and is the CTA. */
  const calmTurn = (): boolean => playing() && battle()?.calm === true;

  /** UndoMove's legality (R-13.1) read from the state: selected wright first, then the latest. */
  function undoTarget(): UnitId | null {
    const b = battle();
    if (!b || !playing()) return null;
    const ok = (u: Unit) =>
      u.side === 'wright' &&
      u.moved &&
      !u.acted &&
      u.moveSeq > b.lastAbilitySeq &&
      u.moveFrom !== null &&
      unitAt(b, u.moveFrom.x, u.moveFrom.y) === null;
    const s = wright(sel.unit);
    if (s && ok(s)) return s.id;
    let best: Unit | null = null;
    for (const u of b.units) if (ok(u) && (!best || u.moveSeq > best.moveSeq)) best = u;
    return best?.id ?? null;
  }

  /** D-032: core's step undo can take back the turn's last action (abilities too). */
  function canStepUndo(): boolean {
    return playing() && stepUndoLegal(game);
  }

  /** D-032: Restart turn is unlimited; it is on whenever the rules allow `{ type: 'rewind' }`. */
  function canRewind(): boolean {
    return playing() && actionLegal(game, 'rewind');
  }

  /** Why Undo is switched off, in the player's words (null: it is on). */
  function whyNoUndo(): string | null {
    if (undoTarget() !== null || canStepUndo()) return null;
    const b = battle();
    if (!b) return null;
    if (busy) return 'Wait for the turn to play out.';
    if (b.phase !== 'player') return UNDO_WORDS.none;
    let moved = false;
    let blocked: Unit | null = null;
    for (const u of b.units) {
      if (u.side !== 'wright' || !u.moved || u.moveFrom === null) continue;
      moved = true;
      if (!u.acted && u.moveSeq > b.lastAbilitySeq) blocked = u;
    }
    if (blocked)
      return `${isWright(blocked.def) ? WRIGHT_NAME[blocked.def] : 'Their'}'s old tile is taken. Undo can't put them back.`;
    if (!moved) return `${UNDO_WORDS.none} ${UNDO_WORDS.tip}`;
    const tail = canRewind() ? ' Restart turn runs the whole turn back.' : '';
    return `Undo takes back a move.${tail}`;
  }

  /** Why Rewind turn is switched off (null: it is on). */
  function whyNoRewind(): string | null {
    if (canRewind()) return null;
    const b = battle();
    if (!b) return null;
    if (busy) return 'Wait for the turn to play out.';
    return 'Nothing to restart yet this turn.';
  }

  /**
   * Can this wright still act (polish7: one definition for the headline, its card and End
   * turn): a legal move or ability target left, as `setActive` said; else not acted, not frozen.
   */
  function canStill(u: Unit): boolean {
    if (active) return active.includes(u.id);
    return !u.acted && !u.frozen;
  }

  /** Wrights that can still act (what End turn would waste). */
  function idleWrights(): number {
    const b = battle();
    if (!b || !playing()) return 0;
    let n = 0;
    for (const u of b.units) if (u.side === 'wright' && canStill(u)) n++;
    return n;
  }

  /**
   * intro10 (critic9 P2: "3 can still act" right after Osric moved read as a miscount): the
   * confirm names who can still act: "Osric can still act", "Osric, Hesper to act" (two names
   * fit the button at 360 only that short); all three read "All 3 can still act" (a hero who
   * has only moved still has their ability).
   */
  function idleWho(): string {
    const b = battle();
    if (!b || !playing()) return '';
    const names: string[] = [];
    for (const u of b.units) {
      if (u.side === 'wright' && canStill(u)) {
        names.push(isWright(u.def) ? WRIGHT_NAME[u.def] : u.def);
      }
    }
    if (names.length === 1) return `${names[0]} can still act`;
    if (names.length === 2) return `${names[0]}, ${names[1]} to act`;
    return names.length > 2 ? `All ${names.length} can still act` : '';
  }
  /** hud13: the dock's End turn is narrow upright: "Osric can act", "2 can act". */
  function idleShort(): string {
    const b = battle();
    if (!b || !playing()) return '';
    const left = b.units.filter((u) => u.side === 'wright' && canStill(u));
    if (left.length === 1) {
      const d = left[0]!.def;
      return `${isWright(d) ? WRIGHT_NAME[d] : d} can act`;
    }
    return left.length > 1 ? `${left.length} can act` : '';
  }

  /**
   * No Drowned stands on the board and no shown mark is pending: nothing is left for a wright to
   * kill or block (a mark hidden in Fog may still surface). With a shown mark, the confirm stays:
   * a wright can still stand on it (situation 1).
   */
  function noDrowned(): boolean {
    const b = battle();
    if (!b) return false;
    for (const u of b.units) if (u.side === 'drowned') return false;
    for (const m of b.spawns) if (!m.hidden) return false;
    return true;
  }

  // ---- End turn: two taps ----
  function raiseEndHover(on: boolean): void {
    if (endHover === on) return;
    endHover = on;
    if (!on && hoverForecast) {
      forecast = null;
      hoverForecast = false;
    }
    emit({ kind: 'hoverEndTurn', on });
    render();
  }

  function disarm(): void {
    if (!armed) return;
    armed = false;
    raiseEndHover(false);
    render();
  }

  function commitEnd(): void {
    committedAt = now();
    endPending = true;
    emit({ kind: 'endTurn' });
  }

  function onEnd(keyboard = false): void {
    if (busy && ownBusy) {
      if (keyboard || endDownAt - confirmDownAt >= PRESS_GUARD_MS) {
        pressAfter = () => onEnd(keyboard);
      }
      return;
    }
    if (busy) {
      const t = now();
      const fresh = keyboard || endDownAt >= busySince;
      if (fresh && t - Math.max(busySince, committedAt) >= SKIP_GUARD_MS) emit({ kind: 'skip' });
      return;
    }
    if (!canEnd()) return;
    if (deploying()) {
      commitEnd();
      return;
    }
    if (armed) {
      armed = false;
      raiseEndHover(false);
      commitEnd();
      render();
      return;
    }
    // hint9 (critic8 P0): ending now loses a hero. Never one tap: the first arms End turn, which
    // shows the forecast (the hero's red FALLS!/DOWN! chip, "Wren will fall!"), the second ends.
    if (!forecast?.alert && oneTapEnd()) {
      raiseEndHover(false);
      commitEnd();
      return;
    }
    armed = true;
    raiseEndHover(true);
    // audiopass: the first tap asks out loud; a hero about to fall warns instead.
    sting(forecast?.alert ? 'ui.warn' : 'ui.ask');
    render();
  }

  /**
   * End turn may end at once, with no Confirm (only asked when no hero would be lost).
   *
   * truth18 (panel 17: Ready on the boss's calm turn ended at once with three heroes free, while
   * End turn asked elsewhere): one rule everywhere. While a hero can still act and a Drowned
   * stands, the first tap asks ("Osric can still act"); the Hint pointing at End turn, a mouse
   * hover's forecast and the calm turn no longer skip it.
   */
  function oneTapEnd(): boolean {
    // No Drowned on the board and no shown mark: nothing a wright does now can be wasted, so End
    // turn needs no "can still act" confirm (squad8).
    if (noDrowned()) return true;
    // Every wright is done (rime1): there is nothing left to waste, and the forecast already
    // sits on or under the button, so a Confirm would only be an extra tap every turn.
    if (idleWrights() === 0) return true;
    // calm16: the calm opening turn with only marks on the board: no one can be hit yet. A boss
    // or a practice target standing on it can be (truth18), so that turn asks like any other.
    if (calmTurn() && !battle()?.units.some((u) => u.side === 'drowned' && u.hp > 0)) return true;
    return false;
  }

  // ---- Rendering ----
  function cardName(c: AlmanacCard): string {
    return c.wide ? `${WEATHER_NAME[c.kind]} · wide` : WEATHER_NAME[c.kind];
  }

  function renderAlmanac(b: BattleState): void {
    const c = b.almanac.current;
    const key = c
      ? `${c.kind}|${c.wide}|${c.bands.join(',')}|${c.dir}|${c.marks.length}|${c.hide}`
      : 'none';
    if (key !== cardKey) {
      if (cardKey !== '') {
        almanac.removeAttribute('data-flip');
        void almanac.offsetWidth;
        almanac.setAttribute('data-flip', '');
      }
      cardKey = key;
      setGlyph(almGlyph, c?.kind ?? null);
    }
    // Before turn 1 (deploy) there is no card yet: one line says when the first comes.
    text(almName, c ? WEATHER_NAME[c.kind] : 'None yet');
    flag(almanac, 'none', !c);
    // A wide card says so first, in one phrase (polish7: "The striped lines / · wide" broke
    // across lines in the narrow rail).
    text(almBand, c ? chipBand(c) : 'Starts turn 1');
    // The gust's words name who it moves this turn, from the end-turn forecast (qa 7).
    const fc = forecastNow?.events;
    text(almFx, c ? weatherEffect(c, b, fc) : 'New weather comes each turn.');
    text(almShort, c ? weatherShort(c, b, fc) : '');
    show(almShort, !!c);
    // No "Next" on the last turn of a timed battle (qa 14): no card follows it.
    // Only a wide next card is news; "New weather next turn" is every turn (uxa11y #18).
    const soon = c ? nextWeather(b) : null;
    const wide = c && b.almanac.wideNext ? nextCardLine(c, true, b) : null;
    const next = soon ? `Next: ${WEATHER_NAME[soon]}${wide ? ', twice as wide' : ''}.` : wide;
    text(almNext, next ?? '');
    show(almNext, !!next);
    text(almThenName, soon ? WEATHER_NAME[soon] : '');
    show(almThen, !!soon);
    attr(
      almanac,
      'aria-label',
      c
        ? `Weather: ${WEATHER_NAME[c.kind]}, ${almanacBand(c).toLowerCase()}.${soon ? ` Next: ${WEATHER_NAME[soon]}.` : ''} Tap for more.`
        : 'Weather',
    );
  }

  function renderGlass(b: BattleState): void {
    while (marks.length < b.glassMax) {
      const m = h('span', { class: 'sw-glass__mark' });
      marks.push(m);
      glassMarks.append(m);
    }
    // A won battle's glass is the run's, mended (critic C16: the panel said 3/7, this said 2/7).
    // A run's win that goes on to the reward screen holds the battle's glass through the banner:
    // the mend is the reward screen's to show ("Glass mended +1"; ux10, critic9: 7/7 early).
    const held =
      b.phase === 'won' && game?.run && game.run.stage !== 'reward' ? game.run.glass : b.glass;
    const n = glassShown < 0 ? held : glassShown;
    // A previewed action that cracks the glass on Confirm (truth6): the marks it will take blink
    // hollow while the preview is up, from the same preview run as the readout's "Costs 1 glass".
    const cost =
      glassShown < 0 && b.phase === 'player' && action && readMode() === 'action'
        ? Math.min(n, action.glassCost)
        : 0;
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i] as HTMLElement;
      show(m, i < b.glassMax);
      flag(m, 'on', i < n);
      flag(m, 'pending', i < n && i >= n - cost);
    }
    flag(glass, 'pending', cost > 0);
    flag(glass, 'empty', n <= 0);
    text(glassNum, cost > 0 ? `${n - cost}/${b.glassMax}` : `${n}/${b.glassMax}`);
    attr(glass, 'aria-valuenow', String(n));
    attr(glass, 'aria-valuemax', String(b.glassMax));
    attr(
      glass,
      'aria-label',
      cost > 0
        ? `${TOWN_WORD}: this costs ${cost} now, ${n - cost} left`
        : townWords(n, b.glassMax),
    );
  }

  function renderUnits(b: BattleState): void {
    // The next wright to point at (input3): the first that can still act, while the player holds
    // none, or one with nothing left.
    const held = wright(sel.unit);
    let next: WrightId | null = null;
    if (playing() && !busy && (!held || held.acted || held.frozen)) {
      for (const id of WRIGHT_IDS) {
        const u = b.units.find((x) => x.id === id);
        if (u && canStill(u)) {
          next = id;
          break;
        }
      }
    }
    for (const id of WRIGHT_IDS) {
      const c = cards.get(id) as WrightCard;
      // roster16: a hero who hasn't joined yet (the tutorial's first battles) has no card at all.
      const joined = !b.roster || b.roster.includes(id);
      // (Inline display: the card's own CSS sets display, which would beat a `hidden` attribute.)
      if (c.el.hidden === joined) {
        c.el.hidden = !joined;
        c.el.style.display = joined ? '' : 'none';
      }
      const u = b.units.find((x) => x.id === id) ?? null;
      const hp = u?.hp ?? 0;
      for (let i = 0; i < 3; i++) flag(c.pips[i] as HTMLElement, 'on', i < hp);
      text(c.hpNum, String(hp));
      let st: string;
      let state: string;
      if (!u) {
        st = 'Down';
        state = 'down';
      } else if (u.frozen) {
        st = 'Frozen';
        state = 'frozen';
      } else if (u.acted || (playing() && !canStill(u))) {
        // Nothing legal left (moved, and no ability has a target): done, as the headline says.
        st = 'Done';
        state = 'done';
      } else if (u.moved) {
        st = 'Can act';
        state = 'moved';
      } else {
        st = 'Ready';
        state = 'ready';
      }
      text(c.state, st);
      // A hero back on the board (a rewind, the next battle) drops the going-down look.
      if (u) flag(c.el, 'downing', false);
      flag(c.state, 'ready', state === 'ready' || state === 'moved');
      attr(c.el, 'data-state', state);
      flag(c.el, 'next', id === next);
      attr(c.el, 'aria-pressed', String(sel.unit === id));
      attr(
        c.el,
        'aria-label',
        `${WRIGHT_NAME[id]}, ${hp} of ${u?.maxHp ?? 3} health, ${st.toLowerCase()}`,
      );
      // camera17: live during the player's own playback (a press waits for the settle).
      disable(c.el, !u || (busy && !ownBusy));
      const ups = b.upgrades.filter((x) => UPGRADE_WRIGHT[x] === id).map((x) => UPGRADE_NAME[x]);
      const kit = WRIGHT_ABILITIES[id].map((a) => ABILITY_NAME[a]).join(' · ');
      text(c.kit, ups.length ? `${kit} · ${ups.join(', ')}` : kit);
    }
  }

  /** Fill a card's portrait line with chips, rebuilt only when they change. */
  function setLine(btn: AbilityButton, chips: readonly LineChip[]): void {
    const key = chips.map((c) => `${c.icon}:${c.tone}:${c.text}`).join('|');
    if (key === btn.lineKey) return;
    btn.lineKey = key;
    btn.line.replaceChildren(
      ...chips.map((c) =>
        h(
          'span',
          { class: c.icon ? 'sw-chip' : 'sw-chip sw-chip--word', 'data-tone': c.tone },
          ...(c.icon ? [iconSvg(c.icon, 'sw-chip__ico')] : []),
          c.text,
        ),
      ),
    );
  }

  function renderAbilities(b: BattleState): void {
    const u = wright(sel.unit);
    const id = u && isWright(u.def) ? u.def : null;
    const list = id ? WRIGHT_ABILITIES[id] : [];
    const canAct = !!u && playing() && !u.acted && !u.frozen;
    // The rail's own hint is a second help line: it steps aside while setHelp has one up.
    // Portrait: the commands have a row of their own, and the hint says what the row is for.
    const tall = layout.formFactor === 'phone-portrait';
    // Deploy (hud4): a picked wright has no Move or abilities yet, only where to stand.
    const placing = deploying() && !!id;
    const tapWord = clickWord(lastPointer);
    text(
      abilHint,
      placing && id
        ? `${tapWord} a lit tile to place ${WRIGHT_NAME[id]}`
        : tall
          ? 'Pick a hero to see what they can do.'
          : 'Tap a hero to act',
    );
    // One help line at a time (refine3 #10, critic2: "Pick a hero…" stood under the cards while
    // the coach bar said something else). In portrait it shows only while the coach bar is empty.
    show(
      abilHint,
      placing ||
        (!id &&
          !busy &&
          bannerLeft <= 0 &&
          panel === null &&
          (tall ? playing() && readMode() === 'none' : readMode() !== 'help')),
    );
    const waiting = canAct && !busy ? (command?.confirm ?? null) : null;
    const canMove = canAct && (command ? command.canMove : !u?.moved);
    const moving = canMove && sel.ability === null;
    // The commands wear the picked wright's colour band, as its card does (hud4).
    attr(abilities, 'data-wright', id);
    if (id) abilities.style.setProperty('--sw-wright', WRIGHT_COLOR[id]);
    show(abilWho, !!id && !placing);
    show(abilAct, !!id && !placing);
    show(confirmBtn, waiting !== null);
    show(moveBtn, true);
    // hud13 (onboard13): while a cue points at the ability ("Tap Gust"), Move does not wear the
    // pressed look: the one lit control must be the one the cue names. A lit tile still moves.
    const moveLit = moving && hlPart !== 'abilities';
    attr(moveBtn, 'aria-pressed', String(moveLit));
    flag(moveBtn, 'aiming', moveLit);
    disable(moveBtn, !canMove);
    // A wright that could act but has no step left: a tap on Move still gets an answer from the
    // scene, through the rail (input3: no tap does nothing without a word).
    flag(moveBtn, 'spent', canAct && !canMove);
    // Two short words (polish7): "Tap a lit tile" wrapped and clipped at 844×390; the help line
    // over the board says the whole of it ("Hesper: tap a lit tile to move.").
    // While an ability is aimed, Move is just the way back to walking: no sub-line (refine2; it
    // read "Walk first", as if the aimed ability needed a walk).
    text(moveText, moving ? 'Tap a tile' : canMove ? '' : u?.moved ? 'Moved' : '');
    // Polish5 (critic4 #18): an ability that would do nothing is not a choice to confirm. The
    // button stays (the slot does not jump) but greys out and says why; the scene refuses a
    // second tap on the tile with a note, so no input path fires a no-effect ability.
    const noEffect =
      waiting !== null &&
      waiting !== 'move' &&
      actionPreview !== null &&
      outcomeChips(b, actionPreview.events, 1)[0]?.kind === 'none';
    // ally8: an aimed ability that would drop one of your own heroes says so in red, on the
    // panel and under Confirm, before the tap that does it (the board marks the hero too).
    const danger =
      waiting !== null && waiting !== 'move' && actionPreview !== null && !busy
        ? heroDownLine(
            heroDowns(b.units, actionPreview.events),
            (u) => WRIGHT_NAME[u as WrightId] ?? u,
          )
        : null;
    disable(confirmBtn, noEffect);
    flag(confirmBtn, 'none', noEffect);
    flag(confirmBtn, 'danger', danger !== null);
    text(confirmSub, noEffect ? 'No effect' : (danger ?? 'Can take back'));
    if (waiting !== null) {
      attr(
        confirmBtn,
        'aria-label',
        waiting === 'move'
          ? 'Confirm move'
          : `Confirm ${ABILITY_NAME[waiting as AbilityId] ?? 'ability'}. ${danger ? `Warning: ${danger} ` : ''}You can undo it.`,
      );
    }

    show(confirmSub, waiting !== null && waiting !== 'move');
    heroPanel.update({
      on: tall && playing() && panel === null,
      battle: b,
      hero: placing ? null : id,
      unit: placing ? null : u,
      aiming: (sel.ability as AbilityId | null) ?? null,
      waiting,
      events: waiting !== null && !busy ? (actionPreview?.events ?? null) : null,
      danger,
      canAct,
      canMove,
      ready: WRIGHT_IDS.filter((w) =>
        b.units.some((x) => x.id === w && !x.acted && !x.frozen && x.hp > 0),
      ),
    });
    if (id)
      text(
        abilWho,
        u?.acted
          ? `${WRIGHT_NAME[id]} has acted`
          : u?.frozen
            ? `${WRIGHT_NAME[id]} is frozen`
            : u && canAct && !canStill(u)
              ? `${WRIGHT_NAME[id]} is done`
              : !canAct
                ? WRIGHT_NAME[id]
                : sel.ability !== null
                  ? `${WRIGHT_NAME[id]}: aiming ${ABILITY_NAME[sel.ability as AbilityId] ?? ''}`
                  : canMove
                    ? `${WRIGHT_NAME[id]}: move or act`
                    : `${WRIGHT_NAME[id]}: can act`,
      );
    const armedNow = canAct && sel.ability !== null;
    const mouse = clickWord(lastPointer) === 'Click';
    for (let i = 0; i < abilButtons.length; i++) {
      const btn = abilButtons[i] as AbilityButton;
      const a = list[i] ?? null;
      btn.ability = a;
      show(btn.el, a !== null && !placing);
      if (!a || placing) continue;
      // Aiming: the chosen ability says so, and stays chosen when tapped again (critic2 C2).
      // Armed, the button is the ability's panel (input3): its numbers, what it does and what
      // to tap; once a target waits, who it touches, in the rules' own preview.
      const aiming = canAct && sel.ability === a;
      const after = waiting === 'move' ? (command?.afterMove ?? null) : null;
      const readyAfter = after !== null && after.includes(a);
      const empty = canAct && !aiming && !!command && !(after ?? command.usable).includes(a);
      const pending = aiming && !busy && actionPreview !== null;
      // rime1: it has targets, but none of them is a Drowned (Rime on your own Wren, Bolt on
      // empty sand). Say why before the player stalls, and point at the way out: walk first.
      const noFoe =
        canAct &&
        !empty &&
        after === null &&
        !!command?.foes &&
        command.usable.includes(a) &&
        !command.foes.includes(a);
      const why = whyNothing(empty, noFoe, canMove);
      const outcome = pending
        ? outcomeWords(b, actionPreview?.events ?? [], a === 'draft' ? 'pulls' : 'pushes')
        : '';
      // The other ability steps aside while one is armed, and goes while a target waits.
      show(btn.el, !(armedNow && !aiming && waiting !== null));
      flag(btn.el, 'aside', armedNow && !aiming);
      text(btn.name, ABILITY_NAME[a]);
      setIcon(btn.ico, abilityIcon(a));
      btn.el.dataset.ability = a;
      const dmg = liveHit(a, b);
      text(btn.num, dmg > 0 ? String(dmg) : '');
      show(btn.num, dmg > 0);
      text(btn.stat, abilityStat(a, b));
      show(btn.stat, aiming);
      // Portrait's line 2 (refine3 #2, #8): what a waiting target does as chips, else one short
      // status, else the numbers as chips. Never a sentence, so never "…".
      // Each status is at most ~75 px of 14 px type: it fits the narrowest card (360 wide).
      // critic3 #8: "Walk first" read as if the ability needed a walk, but it works from here
      // when it has any target. No target here: "After move". Targets but no Drowned: "Use here".
      const status = pending
        ? null
        : empty
          ? canMove && !armedNow
            ? 'After move'
            : 'No target'
          : readyAfter
            ? 'After move'
            : why !== null && !aiming && !armedNow
              ? 'Use here'
              : null;
      const chips: LineChip[] = pending
        ? outcomeChips(b, actionPreview?.events ?? [], 2).map((c) => ({
            icon: c.icon,
            text: c.text,
            tone: c.tone,
          }))
        : status !== null
          ? [{ icon: null, text: status, tone: 'plain' }]
          : statChips(a, b);
      setLine(btn, chips);
      const warn = pending ? danger : null;
      flag(btn.el, 'danger', warn !== null);
      text(
        btn.text,
        pending
          ? (warn ?? outcome)
          : empty
            ? // Aside (one line, polish7): the short word; the full need is in its label.
              armedNow
              ? 'No target here'
              : (why ?? liveAbilityWords(a, abilityNeed(a), b))
            : readyAfter
              ? 'Ready after this move'
              : why !== null && (aiming || !armedNow)
                ? why
                : aiming
                  ? aimedShort(a)
                  : layout.formFactor === 'desktop' || layout.formFactor === 'tablet'
                    ? liveAbilityWords(a, ABILITY_TEXT[a], b)
                    : ABILITY_SHORT[a],
      );
      text(
        btn.tip,
        !pending
          ? `${mouse ? 'Click' : 'Tap'} a marked tile`
          : waiting !== null
            ? 'Tap again or Confirm'
            : mouse
              ? 'Click to cast'
              : 'Tap again to cast',
      );
      show(btn.tip, aiming);
      attr(btn.el, 'aria-pressed', String(sel.ability === a));
      flag(btn.el, 'aiming', aiming);
      flag(btn.el, 'pending', pending);
      flag(btn.el, 'empty', empty);
      attr(
        btn.el,
        'aria-label',
        `${ABILITY_NAME[a]}: ${
          pending
            ? `${warn ? `Warning: ${warn} ` : ''}${outcome}. `
            : aiming
              ? 'aiming. '
              : empty
                ? `no target from here. ${liveAbilityWords(a, abilityNeed(a), b)}. ${canMove ? 'Use it after a move. ' : ''}`
                : noFoe
                  ? `no Drowned in reach${canMove ? ', move or use it here' : ''}. `
                  : ''
        }${liveAbilityWords(a, ABILITY_TEXT[a], b)}`,
      );
      // No target from here: off, but a tap still gets an answer through the rail (input3).
      disable(btn.el, !canAct || empty);
    }
    show(cancelBtn, !!id && !busy);
    renderKit(b, u, id, list, canAct, canMove, waiting);
    void b;
  }

  /** clarity12: the kit strip for the picked hero (hidden with no hero, deploy and landscape). */
  function renderKit(
    b: BattleState,
    u: Unit | null,
    id: WrightId | null,
    list: readonly AbilityId[],
    canAct: boolean,
    canMove: boolean,
    waiting: string | null,
  ): void {
    const a = list[0] ?? null;
    // Phone landscape has no room for it (layout gives it none): gone, not just hidden.
    flag(kitStrip.el, 'gone', layout.formFactor === 'phone-landscape');
    const on =
      !!u && !!id && !!a && playing() && !deploying() && layout.formFactor !== 'phone-landscape';
    if (!on || !a || !id || !u) {
      kitStrip.update({
        hero: null,
        ability: null,
        live: { hit: 0, min: 0, max: 0 },
        state: { kind: 'none' },
        battle: b,
        tap: 'Tap',
      });
      return;
    }
    const r = liveRange(a, b) ?? { min: 0, max: 0 };
    const usable = command ? command.usable.includes(a) : true;
    const foe = command?.foes ? command.foes.includes(a) : true;
    const state: KitState = !canAct
      ? {
          kind: 'done',
          why: u.acted
            ? `${WRIGHT_NAME[id]} has acted this turn`
            : u.frozen
              ? `${WRIGHT_NAME[id]} is frozen this turn`
              : '',
        }
      : waiting !== null && waiting !== 'move'
        ? { kind: 'waiting' }
        : sel.ability === a
          ? { kind: 'aiming', foesOnly: aimsFoesOnlyNow(game, id, a) }
          : !command
            ? { kind: 'none' }
            : !usable
              ? { kind: 'empty', canMove }
              : !foe
                ? { kind: 'noFoe', canMove }
                : command.peek != null && command.peek > 0
                  ? { kind: 'targets', n: command.peek }
                  : { kind: 'none' };
    kitStrip.update({
      hero: id,
      ability: a,
      live: { hit: liveHit(a, b), min: r.min, max: r.max },
      state,
      battle: b,
      tap: clickWord(lastPointer),
    });
  }

  /** The battle is won or lost: every battle control is off and looks it (polish11). */
  const over = (b: BattleState | null): boolean => !!b && (b.phase === 'won' || b.phase === 'lost');

  function renderControls(b: BattleState): void {
    // Rewind read "1 left" under the win banner as if it could still be used (critic10).
    flag(controls, 'over', over(b));
    const step = canStepUndo();
    disable(undoBtn, undoTarget() === null && !step);
    const r = canRewind();
    disable(rewindBtn, !r);
    // D-032: unlimited, no "1 left" counter (the sub stays for layout, empty).
    text(rewindSub, '');
    const ut = undoTarget();
    text(undoSub, step ? 'Last step' : ut && isWright(ut) ? WRIGHT_NAME[ut] : 'Move');
    disable(hintBtn, !playing());
  }

  function renderEnd(): void {
    // While an action preview is armed, the readout line carries the forecast after it, said
    // once; the line under End turn would be the one from before it (qa 15), so it steps aside.
    const fcNow = action ? null : forecast;
    const showFc = fcNow !== null;
    const ended = over(battle());
    flag(endBtn, 'over', ended && !busy);
    // hint9: the e2e hook for "End turn warns that a hero will be lost".
    flag(endBtn, 'doom', !ended && !busy && !!forecast?.alert);
    if (ended && !busy) {
      // Won or lost: End turn is off and plain, never the loud bone button (critic10).
      text(endWord, 'End turn');
      text(endSub, '');
      attr(endBtn, 'aria-label', null);
      attr(endBtn, 'class', 'sw-hb sw-end__btn');
      flag(endBtn, 'idle', false);
      disable(endBtn, true);
    } else if (busy) {
      // Skip says what it skips (uxa11y #12): the enemy's turn, or the playback of your own move.
      const enemy = enemyPlay || (battle()?.phase !== undefined && battle()?.phase !== 'player');
      // hud13: Skip is a quiet ghost button, never the gold one: the slot does not turn into
      // a second loud call to action while the board plays.
      text(endWord, 'Skip');
      text(endSub, enemy ? 'Enemy turn' : '');
      attr(endBtn, 'aria-label', enemy ? 'Skip the enemy turn' : END_ARIA.skip);
      attr(endBtn, 'class', 'sw-hb sw-hb--ghost sw-end__btn');
      flag(endBtn, 'idle', false);
      disable(endBtn, false);
    } else if (armed) {
      // One confirm, and it says what ending now would waste: wrights that can still act first
      // (the forecast line above the button already carries the houses).
      // hud13: it stays End turn (gold, same place), asked as a question: "End turn?" with who
      // would be wasted under it. Only a hero the turn would take turns it red (hint9).
      const idle = idleWrights();
      text(endWord, 'End turn?');
      attr(endBtn, 'aria-label', END_ARIA.confirm);
      text(
        endSub,
        forecast?.alert
          ? forecast.alert
          : idle > 0
            ? portrait()
              ? idleShort()
              : idleWho()
            : forecast
              ? endSubtitle(forecast)
              : 'Tap again',
      );
      flag(endBtn, 'idle', idle > 0);
      attr(
        endBtn,
        'class',
        `sw-hb sw-end__btn ${forecast?.alert ? 'sw-hb--warn' : 'sw-hb--primary'}`,
      );
      disable(endBtn, false);
    } else {
      const calm = calmTurn();
      text(endWord, deploying() ? 'Begin' : calm ? 'Ready' : 'End turn');
      attr(endBtn, 'aria-label', calm ? 'Ready: the Drowned rise' : null);
      // Portrait (and a short landscape, 844×390: critic5 #4) has no line under End turn: when
      // the readout line is busy with something else, the forecast rides in the button itself.
      text(
        endSub,
        fcInLine() && fcNow && playing() && (!calm || !!fcNow.alert) && readMode() !== 'forecast'
          ? endSubtitle(fcNow)
          : '',
      );
      // End turn is the loud button only once every wright has acted (or in deploy, as Begin):
      // until then the wrights' cards are where the eye should go.
      // calm16: on the calm turn Ready is the call to action from the start.
      const idle = calm ? 0 : idleWrights();
      // hint9 (critic8 P0): a hero the turn would take turns End turn threat red, so the warning
      // is never only words in a corner.
      const doom = !!fcNow?.alert && playing();
      attr(
        endBtn,
        'class',
        doom
          ? 'sw-hb sw-hb--warn sw-end__btn'
          : idle > 0
            ? 'sw-hb sw-end__btn'
            : 'sw-hb sw-hb--primary sw-end__btn',
      );

      flag(endBtn, 'idle', idle > 0);
      disable(endBtn, !canEnd());
    }
    show(endSep, (endSub.textContent ?? '') !== '');
    flag(endBtn, 'armed', armed && !busy && !ended);
    // hud13: one gold button. While a target waits, Confirm takes End turn's place.
    show(endBtn, confirmBtn.hidden === true);
    text(endFc, fcNow ? keepNumbers(fcNow.text) : '');
    flag(endFc, 'warn', !!fcNow?.warn);
    show(endFc, showFc && !ended && !(landscape() && fcInLine()));
  }

  const portrait = (): boolean => layout.formFactor === 'phone-portrait';
  const landscape = (): boolean => layout.formFactor === 'phone-landscape';
  /** Phone landscape: every widget's rect (layout.ts), for the floats that sit among them. */
  const rects = () => {
    const st = layout.state;
    return landscapeRects(st.width, st.height, st.safeArea);
  };
  /** No room for the forecast by End turn (portrait, a very short landscape): the line has it. */
  const fcInLine = (): boolean =>
    portrait() ||
    (landscape() && !landscapeForecastFits(layout.state.height, layout.state.safeArea));

  /**
   * What the one readout line carries (D-014: at most one message on screen). A turn banner or
   * busy playback hides the help line; in portrait, where End turn has no room for the forecast
   * under it, the line falls back to the forecast.
   */
  function readMode(): 'action' | 'forecast' | 'help' | 'none' {
    // A refusal (a switched-off control, a tap that did nothing) is the answer to the last tap.
    if (ctlNote && !busy) return 'help';
    if (action) return 'action';
    if (forecast && (armed || endHover)) return 'forecast';
    const quiet = !busy && bannerLeft <= 0;
    // A result panel is the one message while it is up (truth6: "Tap a wright to act" showed
    // under the end-of-battle panel).
    if ((help || idleNudge) && quiet && panel === null) return 'help';
    if (forecast && quiet && fcInLine()) return 'forecast';
    return 'none';
  }

  function renderReadout(): void {
    // hud13 (audit #5): one message at a time. While the banner is up the help line under it
    // goes blank, so no two sets of words ever stack.
    flag(readout, 'under', banner.hasAttribute('data-on'));
    let lead = '';
    let parts: Readout['parts'] = [];
    let isHelp = false;
    const mode = readMode();
    if (mode === 'action' && action) {
      lead = action.lead ?? '';
      parts = action.parts;
    } else if (mode === 'forecast' && forecast) {
      lead = forecast.lead ?? '';
      parts = forecast.parts;
    } else if (mode === 'help') {
      const line = ctlNote ?? help ?? idleNudge?.text;
      if (line) {
        // hint9: a help line warning of a hero lost reads threat red.
        parts = [{ text: line, tone: isDoomLine(line) ? 'bad' : 'plain' }];
        isHelp = true;
      }
    }
    flag(readout, 'more', isHelp && helpMore && !ctlNote);
    const key = `${lead}|${isHelp}|${parts.map((p) => `${p.tone}:${p.text}`).join('|')}`;
    if (key === readKey) return;
    readKey = key;
    text(readLead, lead);
    show(readLead, lead !== '');
    readBody.replaceChildren();
    parts.forEach((p, i) => {
      if (i > 0) readBody.append(h('span', { class: 'sw-read__sep' }, ' · '));
      readBody.append(
        h('span', { class: 'sw-read__part', 'data-tone': p.tone }, keepNumbers(p.text)),
      );
    });
    flag(readout, 'empty', parts.length === 0);
    // hud13: the portrait caption lane holds two lines; a long tutorial line sets a size smaller
    // rather than clip (truth6 at 390: "Red badges show where…" ran to a third line). The lane is 48 px: two lines and the Next badge fit at 14.5px.
    const chars =
      lead.length +
      parts.reduce((n, p) => n + p.text.length + 3, 0) +
      (isHelp && helpMore && !ctlNote ? 8 : 0);
    attr(readout, 'data-long', chars > 100 ? '2' : chars > 84 ? '1' : null);
    flag(readout, 'help', isHelp);
    attr(readout, 'role', isHelp ? 'button' : null);
    attr(readout, 'tabindex', isHelp ? '0' : null);
  }

  function render(): void {
    if (disposed) return;
    const b = battle();
    if (!b) return;
    // flow15: one format everywhere, "1 of 4" (the banner and log say "Turn 1 of 4").
    text(turnCount, b.turnLimit > 0 ? `${b.turn} of ${b.turnLimit}` : String(b.turn));
    // A boss fight's slot already names the fight ("Turn 3 · Boss"): no aim line under it.
    const boss = b.turnLimit <= 0 && (b.kind === 'boss' || b.kind === 'final');
    const aim = boss ? '' : battleAim(b);
    text(turnAim, aim);
    show(turnAim, aim !== '');
    const reach = starsInReach(b);
    turnStars.forEach((el, i) => {
      flag(el, 'lit', i < reach);
    });
    const goals = battleGoals(b).map((g) => g.text.toLowerCase());
    // critic5 #13: the final reads "Turn 1 · Final", as a boss fight reads "Turn 1 · Boss".
    show(turnBoss, b.turnLimit <= 0 && (b.kind === 'boss' || b.kind === 'final'));
    text(turnKind, b.kind === 'final' ? 'Final' : BOSS_TURN_WORDS);
    attr(
      turnText,
      'title',
      b.turnLimit === 0
        ? 'No turn limit: take your time, the battle lasts until the boss falls.'
        : `${aim}: hold out until turn ${b.turnLimit} ends. Stars for a win, ${goals.join(' and ')}.`,
    );
    renderAlmanac(b);
    renderGlass(b);
    renderUnits(b);
    renderAbilities(b);
    renderControls(b);
    renderEnd();
    renderReadout();
    fitRail();
    renderHighlight();
    // The commands may have grown under an open card: it moves off them (hud5).
    placeInspect();
  }

  /**
   * Keep the left rail inside the screen: when its widgets overflow (a short landscape phone with
   * two abilities up), the Almanac card sheds its extra lines, least useful first, until the rail
   * fits. Tapping the card still opens it whole. Portrait has no rail.
   */
  const FIT_STEPS = ['more', 'next', 'when', 'fx', 'short'] as const;
  function fitRail(): void {
    const rail = almanac.parentElement;
    almanac.removeAttribute('data-fit');
    if (!rail) return;
    // Phone landscape and portrait give the card a fixed rect: it sheds lines until its own
    // text fits (hud4: portrait cut the third line in half).
    const box = landscape() || portrait() ? almanac : rail;
    // A line squeezed inside the card counts as not fitting too: half a line is worse than none.
    const over = (): boolean =>
      box.scrollHeight > box.clientHeight + 1 ||
      (!almShort.hidden && almShort.scrollHeight > almShort.clientHeight + 2);
    for (let n = 1; n <= FIT_STEPS.length && over(); n++) {
      almanac.setAttribute('data-fit', FIT_STEPS.slice(0, n).join(' '));
    }
  }

  // ---- Tutorial highlight (D-023) ----
  let hlEl: HTMLElement | null = null;
  function highlightTarget(part: HudPart | null): HTMLElement | null {
    switch (part) {
      case null:
        // No tutorial highlight: the idle nudge, while it shows, points at what it names.
        if (!idleNudge || readMode() !== 'help') return null;
        return idleNudge.part === 'endTurn' ? endBtn : units;
      case 'almanac':
        return almanac;
      case 'glass':
        return glass;
      case 'abilities':
        // hud13: the portrait dock has no ability buttons; the ability card is the button.
        if (layout.formFactor === 'phone-portrait' && !kitStrip.el.hidden) return kitStrip.el;
        // Phone landscape: the commands' box fills the column from the glass down, so its
        // outline framed an empty space above them (truth6). Outline the buttons themselves.
        if (layout.formFactor === 'phone-landscape') {
          if (abilButtons.some((b) => !b.el.hidden)) return abilRow;
          if (!abilAct.hidden) return abilAct;
        }
        return abilities;
      case 'endTurn':
        return endBtn;
      case 'forecast':
        if (!endFc.hidden) return endFc;
        return readMode() === 'forecast' ? readout : endBtn;
    }
  }
  function renderHighlight(): void {
    const el = highlightTarget(hlPart);
    if (el === hlEl) return;
    if (hlEl) hlEl.removeAttribute('data-hl');
    hlEl = el;
    if (el) el.setAttribute('data-hl', '');
  }

  // ---- Floating placement ----
  /**
   * The turn banner. With rails it fills the top band, one line high, so it covers no tile: the
   * band's readout is empty while events play (the help line steps aside for the banner, and
   * previews and the armed forecast end when play starts). In portrait it floats two lines high
   * at the top of the board's space, which has room to spare there.
   */
  function placeFloats(): void {
    const r = layout.freeRect;
    const ff: FormFactor = layout.formFactor;
    // Phone landscape has no band: the banner takes the readout's place, top left over the sea.
    // integrate12: phone portrait lays it over the help line under the board (the caption lane),
    // one line high like the rails' band, so the board no longer keeps a banner's height of sky
    // over its far corner and can grow up into it.
    const top =
      ff === 'phone-portrait'
        ? (layout.state.regions.captionLane ?? null)
        : ff === 'phone-landscape'
          ? rects().readout
          : layout.state.regions.top;
    const bs = banner.style;
    // bossfeel15: the boss set-piece is a card at the top of the board's space, never the band
    // (three lines: the fall, the story beat and a hero's line).
    if (top && top.height > 0 && !banner.hasAttribute('data-boss')) {
      flag(banner, 'band', true);
      bs.transform = `translate(${Math.round(top.x + top.width / 2)}px, ${Math.round(top.y)}px) translateX(-50%)`;
      bs.height = `${Math.round(top.height)}px`;
      bs.maxWidth = `${Math.max(120, Math.round(top.width))}px`;
      // hud13 (audit #5): upright, the banner covers the whole help line, never half of it
      // with the words under it showing at the sides.
      bs.width = ff === 'phone-portrait' ? `${Math.round(top.width)}px` : '';
    } else {
      bs.width = '';
      const m = 6;
      flag(banner, 'band', false);
      bs.transform = `translate(${Math.round(r.x + r.width / 2)}px, ${Math.round(r.y + m)}px) translateX(-50%)`;
      bs.height = '';
      bs.maxWidth = `${Math.max(120, r.width - 2 * m)}px`;
    }
    placeInspect();
    placeHero();
  }

  /** boardspace: the hero panel at the board space's foot, in the room the camera kept. */
  function placeHero(): void {
    heroRoom = boardRoom.below;
    heroPanel.place(layout.freeRect, portrait() ? heroRoom : 0);
  }

  function safeInsets(): ScreenInsets {
    if (landscape()) {
      const st = layout.state;
      const k = rects();
      return {
        top: Math.round(k.readout.y + k.readout.height),
        right: Math.round(st.width - k.right.x),
        bottom: Math.round(st.safeArea.bottom),
        left: Math.round(k.left.x + k.left.width),
      };
    }
    const r = layout.freeRect;
    const w = floatHost.clientWidth || window.innerWidth;
    const ht = floatHost.clientHeight || window.innerHeight;
    return {
      top: Math.max(0, Math.round(r.y)),
      right: Math.max(0, Math.round(w - (r.x + r.width))),
      bottom: Math.max(0, Math.round(ht - (r.y + r.height))),
      left: Math.max(0, Math.round(r.x)),
    };
  }

  /**
   * The inspect card never sits on the board. With rails (landscape, desktop) it lives in a side
   * column and never covers the Almanac, the glass or a command (hud5): Move, the abilities,
   * Confirm, Cancel, Undo and Rewind. Under the storm-glass while the left column has the room
   * above the picked wright's commands; else in the right column, over the wrights' cards (they
   * are not commands: a tap passes through the card to them), above Undo and Rewind. In
   * portrait it spans the board's width at the foot of the board's space, above the wright
   * cards; the commands live in the strip below.
   */
  function placeInspect(): void {
    if (insp.hidden) return;
    if (tip) {
      placeTip();
      return;
    }
    const r = layout.freeRect;
    const wide = landscape();
    const rail = wide ? rects().left : layout.state.regions.left;
    const right = wide ? rects().right : layout.state.regions.right;
    const s = insp.style;
    if (!rail || layout.formFactor === 'phone-portrait') {
      const m = 6;
      s.width = `${Math.max(140, Math.round(r.width - 2 * m))}px`;
      s.maxHeight = '';
      s.minHeight = '';
      s.left = `${Math.round(r.x + m)}px`;
      s.top = 'auto';
      s.bottom = `${Math.round(floatHost.clientHeight - (r.y + r.height) + m)}px`;
      return;
    }
    // Phone landscape: the column rects are already inside the margins.
    const pad = wide ? 0 : 10;
    const gap = wide ? 4 : pad;
    const host = floatHost.getBoundingClientRect();
    s.bottom = 'auto';
    s.minHeight = '';
    // Under both the glass and the Almanac: the rails stack the glass first since D-032 (hearts,
    // then weather), phone landscape the Almanac first.
    const below =
      Math.max(glass.getBoundingClientRect().bottom, almanac.getBoundingClientRect().bottom) -
      host.top +
      gap;
    const cmdTop = topOfShown(abilities, rail.y + rail.height - pad + host.top) - host.top - gap;
    const put = (col: { x: number; width: number }, top: number, bottom: number): number => {
      s.width = `${Math.round(col.width - 2 * pad)}px`;
      s.left = `${Math.round(col.x + pad)}px`;
      s.top = `${Math.round(top)}px`;
      const room = Math.max(0, Math.round(bottom - top));
      s.maxHeight = `${room}px`;
      return room;
    };
    const toRight = (): void => {
      if (!right) return;
      // The right column: from under the turn row down to Undo and Rewind.
      const top = turn.getBoundingClientRect().bottom - host.top + gap;
      const bottom = topOfShown(controls, right.y + right.height - pad + host.top) - host.top - gap;
      // It covers the wrights' cards whole: a card cut off under it read as a stray word
      // ("Ready") (polish7).
      s.minHeight = `${put(right, top, bottom)}px`;
    };
    if (cmdTop - below < INSPECT_MIN && right) {
      toRight();
      return;
    }
    const room = put(rail, below, cmdTop);
    // The card's words never clip (polish7, critic6 P2-2: the beetle's card was cut mid-line at
    // 844×390): when they need more than the room under the glass, the card moves right.
    if (insp.scrollHeight > room + 1) toRight();
  }

  /** The top (client px) of the first shown button in `el`, or `fallback` when none shows. */
  function topOfShown(el: HTMLElement, fallback: number): number {
    let top = fallback;
    for (const b of el.querySelectorAll('button')) {
      const r = b.getBoundingClientRect();
      if (r.height > 0 && r.top < top) top = r.top;
    }
    return top;
  }

  // ---- Tile tip (hud8) ----
  /**
   * A tile's words are a small bubble over the tapped tile (critic8 P1: the full-width card for
   * "River" read as the action bar going away). It never covers a command, goes at the next
   * press anywhere, and on its own after TIP_MS. A unit keeps the full inspect card.
   */
  let tip: { x: number; y: number; at: { x: number; y: number } | null } | null = null;
  /** The tile the tip last went away from by itself: a settle's re-read does not bring it back. */
  let tipGone: { x: number; y: number } | null = null;
  let tipTimer: ReturnType<typeof setTimeout> | null = null;
  const TIP_MS = 4000;
  function dropTip(): void {
    if (tipTimer !== null) clearTimeout(tipTimer);
    tipTimer = null;
    if (!tip) return;
    tipGone = { x: tip.x, y: tip.y };
    tip = null;
    attr(insp, 'data-tip', null);
    show(insp, false);
  }
  /** Over the tile (under it when there is no room above), inside the board's space. */
  function placeTip(): void {
    if (!tip) return;
    const r = layout.freeRect;
    const host = floatHost.getBoundingClientRect();
    const s = insp.style;
    const m = 6;
    s.minHeight = '';
    s.maxHeight = '';
    s.bottom = 'auto';
    s.width = `${Math.round(Math.min(260, r.width - 2 * m))}px`;
    const w = insp.offsetWidth;
    const ht = insp.offsetHeight;
    // Without a point (a dev call), it sits at the foot of the board's space, centred.
    const ax = tip.at ? tip.at.x - host.left : r.x + r.width / 2;
    const ay = tip.at ? tip.at.y - host.top : r.y + r.height - m;
    const gap = 26;
    let top = tip.at ? ay - gap - ht : ay - ht;
    if (top < r.y + m) top = Math.min(ay + gap, r.y + r.height - ht - m);
    top = Math.max(r.y + m, top);
    const left = Math.max(r.x + m, Math.min(ax - w / 2, r.x + r.width - w - m));
    s.left = `${Math.round(left)}px`;
    s.top = `${Math.round(top)}px`;
    // The tail points at the tile, wherever the clamp put the bubble.
    insp.style.setProperty(
      '--sw-tip-x',
      `${Math.round(Math.max(14, Math.min(w - 14, ax - left)))}px`,
    );
    attr(insp, 'data-below', top > ay ? '' : null);
  }

  // ---- Inspect ----
  function inspect(
    target: Pick | null,
    state: GameState,
    at?: { x: number; y: number } | null,
  ): void {
    const b = state.battle;
    if (
      target?.kind === 'tile' &&
      !at &&
      !tip &&
      tipGone?.x === target.x &&
      tipGone.y === target.y
    ) {
      return;
    }
    if (tipTimer !== null) clearTimeout(tipTimer);
    tipTimer = null;
    const keepAt = tip && target?.kind === 'tile' && tip.x === target.x && tip.y === target.y;
    tip =
      target?.kind === 'tile'
        ? { x: target.x, y: target.y, at: at ?? (keepAt ? tip!.at : null) }
        : null;
    if (at || !target) tipGone = null;
    attr(insp, 'data-tip', tip ? '' : null);
    attr(insp, 'data-below', null);
    if (!target || !b) {
      show(insp, false);
      return;
    }
    // `tag`: a boss rule, in muted words. `tip`: a chip's meaning spelled out, dropped where the
    // card has no room (phone landscape), where the chip itself names it.
    const lines: {
      text: string;
      intent?: boolean;
      upgrade?: boolean;
      tag?: boolean;
      tip?: boolean;
      /** Behind "More" (a boss's rules past its three lines). */
      more?: boolean;
    }[] = [];
    let tags: readonly UiTagId[] = [];
    let bossCard = false;
    attr(insp, 'data-wright', null);
    show(inspHp, false);
    if (target.kind === 'unit') {
      const u = b.units.find((x) => x.id === target.unit);
      if (!u) {
        show(insp, false);
        return;
      }
      text(inspName, unitName(u.def));
      if (isWright(u.def)) {
        const id = u.def;
        attr(insp, 'data-wright', id);
        insp.style.setProperty('--sw-wright', WRIGHT_COLOR[id]);
        text(inspMeta, `${WRIGHT_ROLE[id]} · ${u.hp} / ${u.maxHp} health`);
        for (const a of WRIGHT_ABILITIES[id])
          lines.push({ text: `${ABILITY_NAME[a]}: ${liveAbilityWords(a, ABILITY_TEXT[a], b)}` });
        for (const up of b.upgrades)
          if (UPGRADE_WRIGHT[up] === id)
            lines.push({ text: `${UPGRADE_NAME[up]}: ${UPGRADE_TEXT[up]}`, upgrade: true });
        if (u.frozen)
          lines.push({
            text: `Frozen: can’t move or act, can’t be hurt, slides if pushed. ${
              u.iceHolds ? 'Stays frozen through your next turn.' : 'Thaws when this turn ends.'
            }`,
          });
      } else {
        const order = u.order > 0 && !u.submerged ? ` · acts ${actRank(b, u)}` : '';
        const boss = isBossDef(u.def);
        const hp = healthWords(u);
        text(inspMeta, `${boss ? 'Boss' : 'Drowned'} · ${hp.text}${order}`);
        if (boss) showHp(hp);
        tags = unitTags(u);
        lines.push({ text: intentWords(b, u, u.intent), intent: true });
        // hud17: a boss says what it does (above), its weak spot and how to beat it; the rest is
        // behind "More". A regular Drowned keeps its full card (it has only a line or two).
        const more = boss;
        bossCard = boss;
        const rest: typeof lines = [];
        if (u.mired)
          rest.push({
            text: u.def === 'dredger' ? 'Jammed: skips its dig.' : 'Jammed: skips its next attack.',
          });
        // bosses14: the dive, said once on the card (no new chip or layer).
        if (u.submerged)
          rest.push({ text: 'Under water: can’t be hurt. Sink the Drowned it called.' });
        else if (boss && b.dive?.state === 'ready')
          rest.push({
            text: `At half health: dives and calls ${b.dive.calls} Drowned.`,
            tag: true,
          });
        if (u.frozen)
          rest.push({
            text: 'Frozen: skips its attack. Any hit, a bump too, shatters it for 2 more.',
          });
        for (const t of tags) rest.push({ text: tagWords(t).tip, tag: true, tip: true });
        const armor = armorWords(u.def);
        if (armor) rest.push({ text: armor, tag: true });
        const cold = coldNote(u.def);
        if (cold) rest.push({ text: cold, tag: true });
        const note = drownedNote(u.def);
        if (!more) {
          lines.push(...rest);
          if (note) lines.push({ text: note });
        } else {
          // Under water outranks everything: it can't be hurt now.
          const weak = u.submerged
            ? 'Under water: can’t be hurt. Sink the Drowned it called.'
            : bossWeakSpot(u.def, tags);
          if (weak) lines.push({ text: weak, tag: true });
          if (note) lines.push({ text: `Beat it: ${note}` });
          for (const r of rest) if (r.text !== weak) lines.push({ ...r, more: true });
        }
      }
    } else {
      const t = tileAt(b, target.x, target.y);
      if (!t) {
        show(insp, false);
        return;
      }
      const w = tileWords(t);
      text(inspName, w.name);
      // clarity (critic C11): no "Row 4 · column 2"; nothing on the board is numbered.
      text(inspMeta, 'Ground');
      lines.push({ text: w.text });
      const c = b.almanac.current;
      if (c && hitsTile(c, target.x, target.y)) {
        lines.push({ text: `${WEATHER_NAME[c.kind]} hits this tile after your move.` });
      }
      const s = b.spawns.find((m) => m.x === target.x && m.y === target.y && !m.hidden);
      if (s)
        lines.push({
          text: `A ${unitName(s.def).toLowerCase()} rises here. Stand on it to block (you take 1).`,
          intent: true,
        });
    }
    const line = (l: (typeof lines)[number]) =>
      h(
        'div',
        {
          class: 'sw-insp__line',
          'data-intent': l.intent ? '' : null,
          'data-upgrade': l.upgrade ? '' : null,
          'data-tag': l.tag ? '' : null,
          'data-tip': l.tip ? '' : null,
        },
        l.text,
      );
    const extra = lines.filter((l) => l.more);
    inspMore.replaceChildren(...extra.map(line));
    show(inspMore, false);
    show(inspMoreBtn, extra.length > 0);
    text(inspMoreBtn, 'More');
    attr(inspMoreBtn, 'aria-expanded', 'false');
    inspLines.replaceChildren(...lines.filter((l) => !l.more).map(line));
    inspTags.replaceChildren(
      ...tags.map((t) => {
        const w = tagWords(t);
        return h('span', { class: 'sw-insp__tag', 'data-tag': t, title: w.tip }, w.label);
      }),
    );
    // hud17: a boss's tags are its weak spot line and its "More"; the chips go (casual 101).
    show(inspTags, tags.length > 0 && !bossCard);
    show(insp, true);
    placeInspect();
    if (tip) tipTimer = setTimeout(dropTip, TIP_MS);
  }

  /** Fill the boss health pips: kept, lost, and a mark after the wounded line. */
  function showHp(hp: ReturnType<typeof healthWords>): void {
    const pips: HTMLElement[] = [];
    for (let i = 0; i < hp.maxHp; i++) {
      pips.push(
        h('span', {
          class: 'sw-insp__pip',
          'data-on': i < hp.hp ? '' : null,
          'data-line': hp.woundedAt !== null && i === hp.woundedAt - 1 ? '' : null,
        }),
      );
    }
    inspHp.replaceChildren(...pips);
    attr(inspHp, 'aria-valuemax', String(hp.maxHp));
    attr(inspHp, 'aria-valuenow', String(hp.hp));
    attr(inspHp, 'aria-label', `Health: ${hp.text}`);
    attr(inspHp, 'data-wounded', hp.wounded ? '' : null);
    show(inspHp, true);
  }

  function actRank(b: BattleState, u: Unit): string {
    let n = 1;
    for (const o of b.units) if (o.side === 'drowned' && o.order > 0 && o.order < u.order) n++;
    const s =
      n % 10 === 1 && n !== 11
        ? 'st'
        : n % 10 === 2 && n !== 12
          ? 'nd'
          : n % 10 === 3 && n !== 13
            ? 'rd'
            : 'th';
    return `${n}${s}`;
  }

  function hitsTile(c: AlmanacCard, x: number, y: number): boolean {
    if (c.kind === 'squall') return c.marks.some((m) => m.x === x && m.y === y);
    if (c.axis === 'row') return c.bands.includes(y);
    if (c.axis === 'col') return c.bands.includes(x);
    return false;
  }

  /** An action preview, read against the end-turn forecast it changes. */
  function readAction(p: Preview): Readout {
    const a = sel.ability as AbilityId | null;
    const what = (a && ABILITY_NAME[a]) || 'move';
    const before = forecastNow;
    const after = before && p.state.battle?.phase === 'player' ? forecastAfter(p) : null;
    const ctx = { what: what.toLowerCase(), before, after, glassNow: game?.battle?.glass };
    const r = readPreview(p, false, ctx);
    const stuck = a ? null : noActAfter(p, sel.unit ?? null);
    if (!stuck) return r;
    return {
      ...r,
      parts: [...r.parts, { text: stuck, tone: 'bad' }],
      text: `${r.text} · ${stuck}`,
    };
  }

  // ---- Banner ----
  /**
   * pace7: the Drowned turn's strip. Returns the step's own wait, or null when the step is not
   * part of a Drowned turn (the old timed banner then shows it).
   */
  function stripStep(step: GameEvent & { type: 'step' }): number | null {
    if (!enemyPlay) return null;
    // The Engine's waking (or the win's words) outranks the strip while it holds.
    const own = banner.getAttribute('data-step');
    if (!strip && bannerLeft > 0 && (own === 'phase' || own === 'won')) return 0;
    if (step.step === 'player' || step.step === 'roundEnd' || step.step === 'deploy') {
      if (strip) hideBanner();
      return 0;
    }
    // hud13 (audit #5): fewer words. The board's red badges are the "Heads up": the strip keeps
    // what it says (the Drowned move, more Drowned) and its beat keeps its length (pace7).
    if (step.step === 'telegraph') return strip ? (STRIP_STEP_S.telegraph ?? 0) : 0;
    // calm16 (R-10.1b): the first rise, at the end of the calm opening turn, is not "more".
    const words =
      step.step === 'surface' && step.turn === 1 ? FIRST_RISE_BANNER : stepBanner(step.step);
    const wait = STRIP_STEP_S[step.step];
    // Nothing to show for this step this turn: the strip keeps its words, no time spent.
    if (
      !words ||
      wait === undefined ||
      (step.step === 'weather' && !turnHas.weather) ||
      (step.step === 'surface' && !turnHas.surface)
    ) {
      return 0;
    }
    const swap = strip && bannerTitle.textContent !== words.title;
    text(bannerTitle, words.title);
    setBark(null, null);
    text(bannerNote, words.note);
    attr(banner, 'data-step', step.step);
    if (swap) {
      // An in-place crossfade of the words (CSS `sw-banner-swap`), restarted for each change.
      banner.removeAttribute('data-swap');
      void banner.offsetWidth;
      banner.setAttribute('data-swap', '');
    }
    attr(banner, 'data-strip', '');
    flag(banner, 'on', true);
    strip = true;
    bannerLeft = Number.POSITIVE_INFINITY;
    render();
    return wait;
  }

  function showBanner(step: GameEvent & { type: 'step' }, b: BattleState | null): void {
    const words =
      step.step === 'surface' && step.turn === 1 ? FIRST_RISE_BANNER : stepBanner(step.step);
    if (!words) return;
    // D-032 (integrator): juice's turn ribbon announces "Your turn" and "The Drowned move" over
    // the board, so the HUD banner keeps to the other steps (one announcement, not two).
    // "Your move" also never covered a help line (clarity, critic C6).
    if (RIBBON_STEPS.has(step.step) || (step.step === 'player' && help)) {
      if (bannerLeft > 0) hideBanner();
      return;
    }
    text(bannerTitle, words.title);
    setBark(null, null);
    const t = b
      ? turnLabel({ turn: step.turn, turnLimit: b.turnLimit, kind: b.kind })
      : `Turn ${step.turn}`;
    // A boss battle's count has no "/ 5": say why, once a turn, in the banner.
    const open = b?.turnLimit === 0 ? ', no turn limit' : '';
    text(bannerNote, step.step === 'player' ? `${t}${open} · ${words.note}` : words.note);
    attr(banner, 'data-step', step.step);
    flag(banner, 'on', true);
    bannerLeft = bannerSeconds(step.step, speed);
    render(); // the banner is the one message now: the help line steps aside
  }

  /** bosses14: queue seconds until the beat holding a dive or rise begins. */
  function landsAt(events: readonly GameEvent[]): number {
    let t = 0;
    for (const g of beats(events)) {
      if (g.some((e) => e.type === 'bossDive' || e.type === 'bossRise')) return t;
      t += groupDuration(g);
    }
    return 0;
  }

  /** "The Engine wakes": the banner for a boss breaking into its next shape. Returns its hold. */
  function showPhaseBanner(
    def: string,
    words: { title: string; note: string } = phaseWords(def),
  ): number {
    text(bannerTitle, words.title);
    setBark(null, null);
    text(bannerNote, words.note);
    strip = false;
    banner.removeAttribute('data-strip');
    attr(banner, 'data-step', 'phase');
    flag(banner, 'on', true);
    bannerLeft = PHASE_BANNER_S;
    render();
    return STEP_S;
  }

  /** "Shore cleared": the battle's end words, held until the scene moves on to the reward. */
  /**
   * A won battle whose next screen is the run's own: the reward, or (screens5, critic4 #7) the
   * run-won celebration after the final. No in-battle result panel then: its hearts sum read
   * against the top bar's ("Hearts left 9/10" then "+1, now 10/10"). The daily keeps its panel.
   */
  function onToRunScreen(state: GameState): boolean {
    const stage = state.run?.stage;
    return stage === 'reward' || (stage === 'won' && state.run?.mode === 'standard');
  }

  function showWinBanner(reason: string, b: BattleState): void {
    const region = b.kind === 'boss' ? b.regionId : null;
    // bossfeel15: a boss's fall is a set-piece: its name, a story beat and one hero's line.
    const alive = b.units
      .filter((u) => u.side === 'wright' && u.hp > 0 && isWright(u.def))
      .map((u) => u.def as WrightId);
    const fall = bossFallWords(reason, region, alive);
    const words = fall ?? resultWords('won', reason, region);
    text(bannerTitle, words.title);
    setBark(fall?.who ?? null, fall?.line ?? null);
    const was = banner.hasAttribute('data-boss');
    flag(banner, 'boss', fall !== null);
    if (was !== (fall !== null)) placeFloats();
    text(bannerNote, words.note);
    strip = false;
    banner.removeAttribute('data-strip');
    attr(banner, 'data-step', 'won');
    flag(banner, 'on', true);
    bannerLeft = Number.POSITIVE_INFINITY;
    render();
  }

  function hideBanner(): void {
    bannerLeft = 0;
    if (banner.hasAttribute('data-boss')) {
      flag(banner, 'boss', false);
      placeFloats();
    }
    strip = false;
    banner.removeAttribute('data-strip');
    banner.removeAttribute('data-swap');
    flag(banner, 'on', false);
    render(); // the help line may come back
  }

  placeFloats();

  // ---- Idle nudge ----
  /** The player's move, a quiet board, nothing chosen and the tutorial not pointing. */
  function idleWaiting(): boolean {
    return (
      game?.battle?.phase === 'player' &&
      !busy &&
      bannerLeft <= 0 &&
      panel === null &&
      // A prompt line may be up (input2's "Tap a wright…"); a tutorial note or highlight may not.
      (help === null || !helpMore) &&
      hlPart === null &&
      action === null &&
      sel.unit === null &&
      !armed &&
      !endHover
    );
  }
  /** Something happened: the wait starts again, and a nudge that is up goes away. */
  function wake(): void {
    idle.poke();
    if (!idleNudge) return;
    idleNudge = null;
    render();
  }
  const doc = floatHost.ownerDocument;
  const onAnyInput = (e: Event): void => {
    if (e.type === 'pointerdown') {
      // The most recent press anywhere says which word the copy uses (launch1).
      lastPointer = (e as PointerEvent).pointerType;
      mouseSeen = clickWord(lastPointer) === 'Click';
      // The tile tip goes at the next press anywhere (a tap on another tile opens its own).
      if (tip) dropTip();
    }
    wake();
  };
  doc.addEventListener('pointerdown', onAnyInput, true);
  doc.addEventListener('keydown', onAnyInput, true);

  const layer: HudLayer = {
    sync(state) {
      game = state;
      wake();
      glassShown = -1;
      const b = state.battle;
      if (b && armed && b.phase !== 'player') armed = false;
      render();
    },
    play(events, state) {
      if (busy && !enemyPlay && events.some((e) => e.type === 'step')) {
        enemyPlay = true;
        ownBusy = false;
        renderEnd();
      }
      let t = 0;
      const b = state.battle;
      let result: { outcome: 'won' | 'lost'; reason: string } | null = null;
      let mended = 0;
      let woke: string | null = null;
      let turned: { title: string; note: string } | null = null;
      for (const e of events) {
        switch (e.type) {
          case 'step': {
            const own = stripStep(e);
            if (own === null) showBanner(e, b);
            text(
              turnCount,
              b ? turnNumber(turnLabel({ turn: e.turn, turnLimit: b.turnLimit })) : String(e.turn),
            );
            if (own !== null) t = Math.max(t, own);
            else if (stepBanner(e.step)) t = Math.max(t, STEP_S);
            break;
          }
          case 'houseHit': {
            glassShown = e.glassAfter;
            const m = marks[e.glassAfter];
            if (m) {
              m.removeAttribute('data-lost');
              void m.offsetWidth;
              m.setAttribute('data-lost', '');
            }
            if (b) renderGlass(b);
            t = Math.max(t, HOUSE_S);
            break;
          }
          case 'glassRestored': {
            mended += e.glassAfter - e.glassBefore;
            // Held for the reward screen's reveal (see renderGlass).
            if (result?.outcome === 'won' && onToRunScreen(state)) break;
            glassShown = e.glassAfter;
            const m = marks[e.glassAfter - 1];
            if (m) {
              m.removeAttribute('data-gain');
              void m.offsetWidth;
              m.setAttribute('data-gain', '');
            }
            if (b) renderGlass(b);
            t = Math.max(t, HOUSE_S);
            break;
          }
          case 'wrightDown': {
            // ally8: the card shakes, then greys, as the hero goes (styles: sw-downing); the
            // board's "HESPER DOWN" and hit-stop are in playback. Restarted for a second loss.
            const c = cards.get(e.unit as WrightId);
            if (c) {
              // In step with the board: after a fall's tumble, else after the blow lands.
              const fell = events.some((f) => f.type === 'fall' && f.unit === e.unit);
              c.el.style.setProperty('--sw-down-at', fell ? '0.85s' : '0.45s');
              c.el.removeAttribute('data-downing');
              void c.el.offsetWidth;
              c.el.setAttribute('data-downing', '');
            }
            break;
          }
          case 'battleWon':
          case 'battleLost':
            result = { outcome: e.type === 'battleWon' ? 'won' : 'lost', reason: e.reason };
            break;
          case 'bossPhase':
            woke = e.def;
            break;
          case 'bossDive':
            turned = diveWords(e.def);
            break;
          case 'bossRise':
            turned = riseWords(e.def);
            break;
          case 'rewind':
            // D-032: a rewind with `undone` is one Undo step: no toast, the board just resyncs.
            if (!e.undone) ui.toasts.show('Turn restarted.', { duration: 1800 });
            break;
          default:
            break;
        }
      }
      // The Engine wakes (qa 4): its banner goes up last, so no step banner in the same batch
      // covers the turning point.
      if (woke && !result) t = Math.max(t, showPhaseBanner(woke));
      // bosses14: the dive and the rise take the same calm banner, last in the batch.
      // On the player's own action it waits for the hit to land (the cast's wind-up first), so the
      // words don't spoil the blow.
      else if (turned && !result) {
        const wait = enemyPlay ? 0 : landsAt(events);
        if (wait > 0) turnedIn = { words: turned, left: wait };
        else t = Math.max(t, showPhaseBanner('', turned));
      }
      // bossfeel15: the boss set-piece goes up as the boss starts to go down (just after the
      // blow lands), not after its collapse: the battleWon beat that follows only confirms it.
      const won = b?.result?.outcome === 'won' ? b.result.reason : null;
      if (
        !result &&
        b &&
        (won === 'bossDefeated' || won === 'engineBroken') &&
        onToRunScreen(state) &&
        events.some((e) => e.type === 'death' && isBossDef(e.def))
      ) {
        fallIn = { reason: won, b, left: FALL_BANNER_AT };
      }
      // After the loop: the run's mending (glassRestored) follows the battle's end event.
      if (result && b) {
        fallIn = null;
        // One win screen (osric9, critic P3): a run's won battle goes straight on to the run's
        // reward screen, which shows the glass, the mend and the spoils. The HUD only says why it
        // was won, in the banner, while the battle scene holds a beat before it moves on.
        if (result.outcome === 'won' && onToRunScreen(state)) showWinBanner(result.reason, b);
        else openResult(result.outcome, result.reason, b, state, mended, turnHits);
      }
      return t;
    },
    update(dt) {
      // boardspace: the camera's room for the hero panel lands a frame after a layout change.
      if (boardRoom.below !== heroRoom) placeHero();
      if (fallIn) {
        fallIn.left -= dt;
        if (fallIn.left <= 0) {
          const f = fallIn;
          fallIn = null;
          showWinBanner(f.reason, f.b);
        }
      }
      if (turnedIn) {
        turnedIn.left -= dt;
        if (turnedIn.left <= 0) {
          const w = turnedIn.words;
          turnedIn = null;
          showPhaseBanner('', w);
        }
      }
      if (bannerLeft > 0) {
        bannerLeft -= dt;
        if (bannerLeft <= 0) hideBanner();
      }
      if (!idle.spent && idle.tick(dt, idleWaiting())) {
        const b = game?.battle;
        if (b) {
          idleNudge = idleLine(b, mouseSeen);
          render();
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      doc.removeEventListener('pointerdown', onAnyInput, true);
      doc.removeEventListener('keydown', onAnyInput, true);
      closePanel();
      offLayout();
      layout.batch(() => {
        for (const hd of handles) hd.remove();
      });
      layout.setForms(null);
      settings.dispose();
      banner.remove();
      if (tipTimer !== null) clearTimeout(tipTimer);
      insp.remove();
      hlEl?.removeAttribute('data-hl');
      intentSubs.clear();
      extraSubs.clear();
    },
    onIntent(fn) {
      intentSubs.add(fn);
      return () => intentSubs.delete(fn);
    },
    onExtra(fn) {
      extraSubs.add(fn);
      return () => extraSubs.delete(fn);
    },
    setSelection(s) {
      if (s.unit !== sel.unit || s.ability !== sel.ability) {
        ctlNote = null;
        wake();
      }
      sel = { unit: s.unit, ability: s.ability };
      // The player has started their move: "Your move" has done its job.
      if (s.unit && bannerLeft > 0 && banner.getAttribute('data-step') === 'player') hideBanner();
      if (s.ability === null && action) {
        action = null;
        actionPreview = null;
      }
      render();
    },
    showPreview(p) {
      // truth15 (ITB critic P0: "If you end turn now: houses safe" over a Rime that left a house
      // hit): only a forecast (its events step through the turn) reads as one. An action preview
      // that arrives while End turn is armed (the Hint arming a target, a tap on the board) is
      // the player's next move: End turn lets go and the line reads the action against the
      // forecast, never the action's own events as if they were the Drowned's turn.
      const isForecast = !!p && p.events.some((e) => e.type === 'step');
      if (endHover && (isForecast || !p)) {
        forecast = p ? readPreview(p, true) : null;
        hoverForecast = true;
      } else {
        if (p && endHover) {
          armed = false;
          raiseEndHover(false);
        }
        action = p ? readAction(p) : null;
        actionPreview = p;
        if (p) ctlNote = null;
      }
      render();
    },
    setForecast(p) {
      forecastNow = p;
      forecast = p ? readPreview(p, true) : null;
      hoverForecast = false;
      render();
    },
    setBusy(on, own = false) {
      if (on) wake();
      if (on && !busy) {
        busySince = now();
        enemyPlay = endPending;
        // camera17: only a playback the battle names as the player's own holds a press; any other
        // (End turn's, an unnamed one) keeps the old dead-button/Skip path, so a held press can
        // never land on the next turn.
        ownBusy = own && !endPending;
        endPending = false;
        pressAfter = null;
      }
      // A press held for this playback, if it was the player's own (the Drowned's clears it).
      const press = !on && busy && ownBusy ? pressAfter : null;
      if (!on) {
        pressAfter = null;
        ownBusy = false;
        enemyPlay = false;
        // The strip goes with the turn it named (a skip lands here without a "Your turn" step).
        if (strip) hideBanner();
      }
      busy = on;
      if (on) {
        ctlNote = null;
        armed = false;
        endHover = false;
        action = null;
      }
      render();
      // After the battle's own settle (it runs on from this call): the press sees the new state.
      if (press) queueMicrotask(() => !busy && press());
    },
    inspect,
    setHelp(t, more = false) {
      if (t !== help) ctlNote = null;
      if (t !== null && t !== help) wake();
      help = t;
      helpMore = more && t !== null;
      // A line that arrives under "Your move" takes its place at once (critic C6).
      if (t && bannerLeft > 0 && banner.getAttribute('data-step') === 'player') hideBanner();
      else render();
    },
    setCommand(c) {
      command = c;
      render();
    },
    setActive(ids) {
      if (ids === active || (ids && active && ids.join() === active.join())) return;
      active = ids;
      render();
    },
    nudgeHelp: nudge,
    sayNote(t) {
      ctlNote = t;
      render();
    },
    highlight(part) {
      const changed = part !== hlPart;
      hlPart = part;
      // Move's pressed look follows the cue (hud13), so the commands render again.
      if (changed) render();
      renderHighlight();
    },
    offerRetry(offer) {
      retryOffer = offer;
      turnHits = 0;
      hitsTurn = -1;
    },
    heard(events) {
      turnHas = {
        weather: events.some((e) => e.type === 'weather' && e.card.kind !== 'calm'),
        surface: events.some((e) => e.type === 'surface'),
      };
      for (const e of events) {
        if (e.type === 'step' && e.turn !== hitsTurn) {
          hitsTurn = e.turn;
          turnHits = 0;
        } else if (e.type === 'houseHit') turnHits++;
      }
    },
    safeInsets,
    get speed() {
      return speed;
    },
    openPause,
    setSpeed(s) {
      saveSpeed(s);
    },
  };
  return layer;
}
