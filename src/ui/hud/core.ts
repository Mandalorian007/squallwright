/**
 * The one object every HUD part shares (src/ui/hud.ts builds it, each hud/*.ts mount fills its
 * section). It holds only what crosses a module line: the HUD's state, the DOM nodes another part
 * reads, and the functions one part calls in another. Anything used by one module stays local to it.
 * Sections are named for the module that sets the member; to change a member, edit that module.
 */

import type { SaveStore } from '@thunderclap-engine/engine/save';
import type { Layout, Overlay, PanelHandle, WidgetHandle } from '@thunderclap-engine/engine/ui';
import type { RetryOffer } from '../../game/retry';
import type { HudPart, Pick, ScreenInsets, UiIntent } from '../../game/view';
import type {
  AlmanacCard,
  BattleState,
  GameEvent,
  GameState,
  Preview,
  Unit,
  UnitId,
  WrightId,
} from '../../rules/types';
import type { HeroPanel } from '../hero-panel';
import type { IdleLine, IdleNudge } from '../idle';
import type { KitStrip } from '../kit-card';
import type { HudRect, WidgetName } from '../layout';
import type { Readout } from '../readout';
import type { Toll } from './toll';
import type {
  AbilityButton,
  HudAudio,
  HudCommand,
  HudExtra,
  HudSettings,
  WrightCard,
} from './types';

export interface HudCore {
  // ---- index ----
  audio: HudAudio | null;
  settings: SaveStore<HudSettings>;
  ui: Overlay;
  layout: Layout;
  intentSubs: Set<(i: UiIntent) => void>;
  extraSubs: Set<(e: HudExtra) => void>;
  emit: (i: UiIntent) => void;
  emitExtra: (e: HudExtra) => void;
  // ---- state ----
  game: GameState | null;
  /** The tutorial cue's highlighted part (D-023); null when none. */
  hlPart: HudPart | null;
  sel: { unit: UnitId | null; ability: string | null };
  busy: boolean;
  action: Readout | null;
  /** The action preview itself: the armed ability's panel names who it touches (input3). */
  actionPreview: Preview | null;
  forecast: Readout | null;
  /** Why a switched-off Undo or Rewind did nothing, on the help line until the next thing. */
  ctlNote: string | null;
  /** The end-turn forecast as handed to setForecast (what action readouts are read against). */
  forecastNow: Preview | null;
  /** The forecast came from our own hoverEndTurn (true) rather than setForecast. */
  hoverForecast: boolean;
  /** We raised hoverEndTurn{on:true} and have not lowered it. */
  endHover: boolean;
  armed: boolean;
  lastPointer: string;
  help: string | null;
  /**
   * The idle nudge (screens2, ui/idle.ts): one plain line, once a battle, when it is the
   * player's move and nothing has happened for a while. It borrows the help line and the
   * tutorial's charge outline, and any tap, key or move sends it away.
   */
  idle: IdleNudge;
  idleNudge: IdleLine | null;
  mouseSeen: boolean;
  command: HudCommand | null;
  /** `setActive`'s list: who can still act. null: read it from the state. */
  active: readonly string[] | null;
  /** guard35: `setUseful`'s reader, or null (no Hint verdict: count who can still act). */
  useful: (() => string | null | undefined) | null;
  speed: 1 | 2;
  saveSpeed: (s: 1 | 2) => void;
  /** Glass as the HUD shows it: moves with houseHit during play, snaps to the state on sync. */
  glassShown: number;
  /** D-030a: what this battle's loss panel offers (`offerRetry`). */
  retryOffer: RetryOffer;
  /** D-030b: houses hit in the turn last dispatched (`heard`), for the loss panel's cause line. */
  turnHits: number;
  hitsTurn: number;
  cardKey: string;
  bannerLeft: number;
  /** bosses14: a dive or rise banner waiting for its blow to land (s left), or null. */
  turnedIn: { words: { title: string; note: string }; left: number } | null;
  /** bossfeel15: the boss set-piece banner, waiting for the killing blow to land (s). */
  fallIn: { reason: string; b: BattleState; left: number } | null;
  /**
   * fix29a (panel23e #3): a won battle with its own result panel (the daily, a replay) holds the
   * panel back behind the win banner, the storm break and the "Town safe!" ribbon; the scene
   * opens it after the campaign's win beat (`openHeldResult`).
   */
  heldResult: (() => void) | null;
  disposed: boolean;
  pointer: (e: PointerEvent) => void;
  // ---- top-bar ----
  almShort: HTMLDivElement;
  almanac: HTMLButtonElement;
  marks: HTMLElement[];
  glass: HTMLDivElement;
  turnCount: HTMLSpanElement;
  turnKind: HTMLSpanElement;
  turnBoss: HTMLSpanElement;
  turnStars: HTMLSpanElement[];
  turnAim: HTMLSpanElement;
  /** fix26b: "Tempest", a small tag in the turn slot while the hardest level is on. */
  turnLevel: HTMLSpanElement;
  /** depth24: the bonus goal's chip (the third star): pending, done ✓ or failed ✕. */
  turnBonus: HTMLButtonElement;
  /** fix26a: the pill's card (bonus-card.ts): redrawn with the chip while open; closed on a sync. */
  bonusCard: { refresh: () => void; close: () => void; dispose: () => void } | null;
  /**
   * depth24: the battle the tutorial teaches. fix25a (panel23c #5): its chip shows like any
   * battle's (its bonus counts in the result), only the calm turn's "Bonus ★: …" line is held back.
   */
  bonusOff: boolean;
  /** fix25a: the chip's state at the last render, to stamp "Bonus ★ earned" once as it is met. */
  bonusWas: 'pending' | 'done' | 'failed' | null;
  /**
   * gap33b: where following the Hint leads the pending goal (`setBonusOutlook`): `track` earns
   * it, `risk` wins without it, null unknown (no kill goal, Tempest, not read yet).
   */
  bonusOutlook: 'track' | 'risk' | null;
  /** gap33b: the polite live line that says the outlook when it changes (once per change). */
  bonusSay: HTMLSpanElement;
  /** gap33b: the outlook last said on `bonusSay`, so a re-render never says it twice. */
  bonusSaid: 'track' | 'risk' | null;
  turnText: HTMLSpanElement;
  renderMute: () => void;
  turn: HTMLDivElement;
  cardName: (c: AlmanacCard) => string;
  renderAlmanac: (b: BattleState) => void;
  renderGlass: (b: BattleState) => void;
  // ---- dock ----
  units: HTMLDivElement;
  cards: Map<WrightId, WrightCard>;
  renderUnits: (b: BattleState) => void;
  // ---- abilities ----
  abilRow: HTMLDivElement;
  abilButtons: AbilityButton[];
  confirmBtn: HTMLButtonElement;
  abilAct: HTMLDivElement;
  abilities: HTMLDivElement;
  kitStrip: KitStrip;
  heroPanel: HeroPanel;
  heroRoom: number;
  nudge: () => void;
  renderAbilities: (b: BattleState) => void;
  // ---- controls ----
  rewindBtn: HTMLButtonElement;
  controls: HTMLDivElement;
  /** The battle is won or lost: every battle control is off and looks it (polish11). */
  over: (b: BattleState | null) => boolean;
  renderControls: (b: BattleState) => void;
  // ---- end-turn ----
  now: () => number;
  busySince: number;
  /** End turn was just committed: the playback that follows is the Drowned's turn. */
  endPending: boolean;
  /** The playback now running is the enemy's turn (it has a step in it), not a wright's move. */
  enemyPlay: boolean;
  /**
   * camera17 (panel16 itb #6: "taps get eaten"): a press on a hero's portrait or End turn made
   * while the player's own action (a move, a cast) still plays. The buttons used to be dead for
   * that half second, so the first tap after a move did nothing. It now runs once the playback
   * settles (after the battle has read the new state), like the tap had come a moment later.
   */
  pressAfter: (() => void) | null;
  /** The playback running is one the battle named as the player's own (`setBusy(on, own)`). */
  ownBusy: boolean;
  /** pace7: the Drowned turn's strip is up (the banner, held until "Your turn" or the settle). */
  strip: boolean;
  /** What the dispatch being played will show (from `heard`): the strip skips empty steps. */
  turnHas: { weather: boolean; surface: boolean };
  /** flow23: what the enemy turn being played hit (from `heard`), shown before "Your turn". */
  toll: Toll | null;
  /**
   * fix24a (panel23b N1): what the playback has shown so far, ahead of the state it settles on:
   * the turn its last step named and the houses hit. `render()` reads these while busy, so the
   * turn count and stars never step back to the pre-turn state (the toll re-renders mid-turn).
   */
  playTurn: number | null;
  playHits: number;
  endBtn: HTMLButtonElement;
  endFc: HTMLDivElement;
  end: HTMLDivElement;
  raiseEndHover: (on: boolean) => void;
  disarm: () => void;
  renderEnd: () => void;
  // ---- readout ----
  readout: HTMLDivElement;
  helpMore: boolean;
  portrait: () => boolean;
  landscape: () => boolean;
  /** Phone landscape: every widget's rect (layout.ts), for the floats that sit among them. */
  rects: () => Record<WidgetName | 'left' | 'right', HudRect>;
  /** No room for the forecast by End turn (portrait, a very short landscape): the line has it. */
  fcInLine: () => boolean;
  readMode: () => 'action' | 'forecast' | 'help' | 'none';
  renderReadout: () => void;
  // ---- banner ----
  floatHost: HTMLElement;
  banner: HTMLDivElement;
  stripStep: (step: GameEvent & { type: 'step' }) => number | null;
  /** flow23: the strip shows the enemy turn's toll (held before "Your turn"). */
  showToll: (words: { title: string; note: string }) => void;
  showBanner: (step: GameEvent & { type: 'step' }, b: BattleState | null) => void;
  landsAt: (events: readonly GameEvent[]) => number;
  showPhaseBanner: (def: string, words?: { title: string; note: string }) => number;
  onToRunScreen: (state: GameState) => boolean;
  showWinBanner: (reason: string, b: BattleState) => void;
  hideBanner: () => void;
  // ---- inspect ----
  insp: HTMLDivElement;
  inspect: (target: Pick | null, state: GameState, at?: { x: number; y: number } | null) => void;
  readAction: (p: Preview) => Readout;
  // ---- place ----
  handles: WidgetHandle[];
  offLayout: () => void;
  // ---- panels ----
  panel: PanelHandle | null;
  closePanel: () => void;
  openAlmanac: () => void;
  // ---- pause ----
  openPause: () => void;
  // ---- result ----
  openResult: (
    outcome: 'won' | 'lost',
    reason: string,
    b: BattleState,
    state: GameState,
    mended: number,
    lastHits: number,
  ) => void;
  // ---- reads ----
  battle: () => BattleState | null;
  wright: (id: UnitId | null) => Unit | null;
  playing: () => boolean;
  /** Deploy (R-3): End turn reads Begin and confirms the deploy in one tap; it has no risk. */
  deploying: () => boolean;
  canEnd: () => boolean;
  /** calm16 (R-10.1b): the calm opening turn: End turn reads Ready, one tap, and is the CTA. */
  calmTurn: () => boolean;
  undoTarget: () => UnitId | null;
  canStepUndo: () => boolean;
  canRewind: () => boolean;
  whyNoUndo: () => string | null;
  whyNoRewind: () => string | null;
  canStill: (u: Unit) => boolean;
  idleWrights: () => number;
  idleWho: () => string;
  idleShort: () => string;
  noDrowned: () => boolean;
  // ---- render ----
  render: () => void;
  hlEl: HTMLElement | null;
  renderHighlight: () => void;
  /**
   * fix26a (panel23d #4): the bonus chip from this battle, now. The win's own play calls it, so a
   * goal met only by the win (Win by T3, no hero hurt) stamps "Bonus ★ earned" as the win lands.
   */
  renderBonus: (b: BattleState) => void;
  // ---- floats ----
  placeFloats: () => void;
  placeHero: () => void;
  safeInsets: () => ScreenInsets;
  placeInspect: () => void;
  /**
   * A tile's words are a small bubble over the tapped tile (critic8 P1: the full-width card for
   * "River" read as the action bar going away). It never covers a command, goes at the next
   * press anywhere, and on its own after TIP_MS. A unit keeps the full inspect card.
   */
  tip: { x: number; y: number; at: { x: number; y: number } | null } | null;
  /** The tile the tip last went away from by itself: a settle's re-read does not bring it back. */
  tipGone: { x: number; y: number } | null;
  tipTimer: ReturnType<typeof setTimeout> | null;
  TIP_MS: 4000;
  dropTip: () => void;
  // ---- wake ----
  idleWaiting: () => boolean;
  wake: () => void;
  doc: Document;
  onAnyInput: (e: Event) => void;
}
