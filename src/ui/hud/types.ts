/**
 * The HUD's public types (`HudLayer`, `HudOptions`, `HudExtra`, `HudCommand`, `HudAudio`, the
 * settings shape), `HUD_PARTS`, and the private shapes of the wright cards and ability buttons.
 * Re-exported from src/ui/hud.ts, so importers keep using '../ui/hud'.
 */

import type { StorageLike } from '@thunderclap-engine/engine/save';
import type { RetryOffer } from '../../game/retry';
import type { HudPart, ScreenInsets, UiLayer } from '../../game/view';
import type { AbilityId, BattleState, GameEvent, Preview } from '../../rules/types';
import type { IconName } from '../glyphs';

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

/** `UiLayer` plus the HUD's optional extras. Callers that only know C11 use `UiLayer`. */
export interface HudLayer extends UiLayer {
  /** Continue / quit from the result and pause panels, resume, and the Drowned-act speed. */
  onExtra(fn: (extra: HudExtra) => void): () => void;
  /**
   * fix29a: open a won battle's result panel held back for the win beat (the daily, a replay).
   * False when nothing was held (a loss, a stand-in HUD).
   */
  openHeldResult?(): boolean;
  /** The end-turn forecast, shown under End turn without waiting for a tap. null hides it. */
  setForecast(preview: Preview | null): void;
  /** One line of help in the readout strip (D-014: at most one on screen). null hides it. */
  /**
   * `more`: the line is a note that the next tap on it moves past (a tutorial note), so it
   * carries a small "Next" chip that says so.
   */
  setHelp(text: string | null, more?: boolean): void;
  /**
   * depth24: hold back the calm-turn "Bonus ★: …" line in the battle the tutorial teaches
   * (fix25a: its chip stays, as its result scores the bonus).
   */
  setBonusOff?(off: boolean): void;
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
   * guard35: who the Hint would point at now (`usefulHero`, read only when End turn needs it).
   * null from the reader: the Hint says nobody has anything useful left, so End turn ends at once
   * with no "can still act" confirm; a name: the confirm names that hero; undefined: no Hint here
   * (the confirm counts who can still act, as before).
   */
  setUseful?(read: (() => string | null | undefined) | null): void;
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
   * gap33b (PM: the ★ outlook should not need a Hint tap): where following the Hint leads the
   * pending bonus goal, read by the scene in idle time. `track`: it earns the ★; `risk`: it wins
   * without it; null: unknown or nothing to say. The pill shows it as a short tag ("On track",
   * "At risk") and a polite live line says each change once.
   */
  setBonusOutlook?(outlook: 'track' | 'risk' | null): void;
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

export interface WrightCard {
  el: HTMLButtonElement;
  role: HTMLElement;
  /** The hero's HP as a number, on the portrait's badge (D-032). */
  hpNum: HTMLElement;
  pips: HTMLElement[];
  state: HTMLElement;
  kit: HTMLElement;
}

export interface AbilityButton {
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

/** The part of a battle an ability's live numbers read: its upgrades. */
export type Ups = { upgrades: BattleState['upgrades'] };

/** One chip of the portrait card's second line: an icon and a number, or a short word. */
export interface LineChip {
  icon: IconName | null;
  text: string;
  tone: 'good' | 'bad' | 'plain';
}
