/**
 * C11: the view contract (PM-owned). Types only.
 *
 * The battle scene (src/scenes/) builds one of each view layer and drives them all:
 * render (the diorama), fx (weather and impacts), ui (HUD and panels) and audio.
 * Each layer draws the state it is given and plays events. None of them calls the rules
 * or the controller (C9). The scene owns the event queue:
 *
 *   for each group of events (one chain depth, one wet batch, otherwise one event):
 *     d = max(render.play(g), fx.play(g), ui.play(g), audio.play(g))   // seconds
 *     wait d (or 0 when skipping)
 *   then sync(state) on every layer.
 *
 * A layer must be able to `sync` to any state at any time with no animation (load, undo,
 * skip). `play` starts an animation and returns its length; it must not block.
 */
import type { Frame, RenderCore } from '@thunderclap-engine/engine/render';
import type { GameEvent, GameState, Preview, UnitId } from '../rules/types';
import type { SwCtx } from './engine';

/** What lies under a screen point. Units win over their tile (D-010). */
export type Pick =
  { kind: 'unit'; unit: UnitId; x: number; y: number } | { kind: 'tile'; x: number; y: number };

/** Common to every view layer. */
export interface ViewLayer {
  /** Snap to the state with no animation. */
  sync(state: GameState): void;
  /** Start animating a group of simultaneous events; return its length in seconds (0 if none). */
  play(events: readonly GameEvent[], state: GameState): number;
  /** flow23: seconds to hold before `events` play (the event queue asks once per group). */
  lead?(events: readonly GameEvent[], state: GameState): number;
  /** Fixed-step update, called from the scene's update (dt in seconds). No allocations. */
  update(dt: number): void;
  dispose(): void;
}

/** Zoom to a selected wright, pinch, drag, tap the sea to zoom out (D-012, D-021). */
export interface BoardCameraControl {
  /** The zoom the camera is at or easing to (1 = the whole board). */
  readonly zoom: number;
  /**
   * The pitch the board is shown at (radians): 30° landscape, up to 62° phone portrait. The
   * deploy stack warning judges at it (D-031). Optional for stand-ins.
   */
  readonly pitch?: number;
  /**
   * Null eases back to the whole board. A tile leaves the framing be (D-030c: no camera move on a
   * selection); the signature stays for callers.
   */
  focus(tile: { x: number; y: number } | null, zoom?: number): void;
  /** Drag: move the view by a screen delta, at once. */
  panBy(dx: number, dy: number): void;
  /** Pinch or wheel: scale by `factor` keeping (px, py) fixed, at once. */
  zoomAt(px: number, py: number, factor: number): void;
}

/** src/render: the diorama, camera, picking, telegraphs and preview drawing. */
export interface RenderLayer extends ViewLayer {
  /** The retained engine core the diorama lives in. fx attaches Weather and Lightning to it. */
  readonly core: RenderCore;
  /** Camera control for the phone rules (D-012, D-021). Points are CSS px on the canvas. */
  readonly camera: BoardCameraControl;
  /** Height of the tile top at (x, y) in world units, so effects sit on raised tiles. */
  tileTop?(x: number, y: number): number;
  /** Draw the diorama into the frame (sets frame.lights). Called first in the scene's render. */
  render(frame: Frame, alpha: number): void;
  /** Screen point (CSS px, relative to the canvas) → what is drawn there, or null (sea, sky). */
  pick(px: number, py: number): Pick | null;
  /** Highlight the selected unit and its reachable/targetable tiles, or clear with null. */
  select(
    sel: {
      unit: UnitId;
      reach: readonly { x: number; y: number }[];
      targets: readonly { x: number; y: number }[];
      /** An aimed ability's other in-reach tiles, drawn dim (rime1). Absent: none. */
      lane?: readonly { x: number; y: number }[];
      /**
       * Reach tiles where the wright would stand stacked with another wright on screen, drawn
       * dim (polish1: deploy only). Absent: none.
       */
      crowded?: readonly { x: number; y: number }[];
      /** Polish5: the armed ability's tile, marked strongly (others dim). Absent: none. */
      armed?: { x: number; y: number } | null;
      /** Clarity12: with no ability chosen, the Drowned the hero's ability can hit now. */
      peek?: readonly { x: number; y: number }[];
      /**
       * hero29: move tiles that set a signature move up (a chasm drop, a shatter), and each
       * drop's throw: the Drowned's tile and the chasm it lands in. Absent: none.
       */
      setups?: {
        readonly tiles: readonly { x: number; y: number; kind: 'drop' | 'shatter' }[];
        readonly throws: readonly {
          from: { x: number; y: number };
          into: { x: number; y: number };
        }[];
      };
    } | null,
  ): void;
  /** Hover feedback for one tile, or null. */
  hover(tile: { x: number; y: number } | null): void;
  /**
   * A brief flash on the tile a board tap landed on, so no tap is silent: 'refused' is a soft
   * unlit bone flash, 'move' a muted one, 'ability' charge. Optional: views without it skip it.
   */
  tapFlash?(tile: { x: number; y: number }, kind: 'refused' | 'move' | 'ability'): void;
  /**
   * marks15: the inspect card is open on this Drowned (or null): its attack line and target
   * tiles stay full strength while every other Drowned's telegraph dims, so "what does this one
   * hit" is answered on the board, not in compass words. Optional.
   */
  focusIntent?(unit: string | null): void;
  /** Draw a preview statically (chains, pushes, damage numbers, house hits), or clear with null. */
  showPreview(preview: Preview | null): void;
  /** Hold-to-see-through: fade houses, units and hills that hide tiles. */
  setSeeThrough(on: boolean): void;
  /** fix29b: a unit's body on screen (CSS px, the canvas's box), the area a tap picks it by. */
  bodyRect?(unit: UnitId): { x: number; y: number; w: number; h: number } | null;
  /** World tile → screen point (CSS px), for anchoring UI to the board. */
  toScreen(x: number, y: number, height?: number): { px: number; py: number };
  /**
   * Tutorial cue (D-023): a pulsing charge outline on these tiles and round this unit's
   * footprint. Either may be null; `highlight(null, null)` clears it. Survives sync and play.
   */
  highlight?(tiles: readonly { x: number; y: number }[] | null, unit: UnitId | null): void;
  /**
   * D-032 ready glow (lane help): wrights with a move or an ability left breathe a ring in their
   * colour; the others dim a little. null: none (not the player's turn).
   */
  setReady?(ready: readonly UnitId[] | null): void;
  /**
   * Refine3 #3 (overlay3): the Hint's step on the board. A see-through copy of the wright stands
   * on the tile the move ends on, a thick arrow runs there from her, and every other lit tile
   * goes dim. `move` null: an ability from where she stands. null clears it.
   */
  showHint?(
    hint: {
      unit: UnitId;
      move: { x: number; y: number } | null;
      target: { x: number; y: number } | null;
    } | null,
  ): void;
  /**
   * hint32: is (px, py), CSS px on the canvas, on the Hint's pin or inside the diamond of the
   * tile it points at? `pick` already answers such a tap with that tile; the scene asks so a
   * chip or an armed step under the finger does not take the tap instead.
   */
  hintHit?(px: number, py: number): boolean;
  /** hint32: the box around the Hint's pin and its tile (chips keep off it); null with no pin. */
  hintRect?(): { x: number; y: number; w: number; h: number } | null;
}

/**
 * src/fx: weather and impacts. Called right after render.render in the same frame; it may
 * append to frame.lights (lightning flashes) and draw its own meshes and lists.
 */
export interface FxLayer extends ViewLayer {
  render(frame: Frame, alpha: number): void;
}

/** What the player asked for, raised by the UI. The scene turns it into rule Actions. */
export type UiIntent =
  | { kind: 'selectUnit'; unit: UnitId }
  | { kind: 'chooseAbility'; unit: UnitId; ability: string }
  | { kind: 'cancel' }
  | { kind: 'endTurn' }
  | { kind: 'undoMove'; unit: UnitId }
  | { kind: 'rewind' }
  /** D-032: outline the suggested next action (the Hint button, lane help). */
  | { kind: 'hint' }
  | { kind: 'skip' }
  | { kind: 'pause' }
  | { kind: 'hoverAbility'; unit: UnitId; ability: string | null }
  | { kind: 'hoverEndTurn'; on: boolean };

/**
 * A named part of the HUD the tutorial can point at (D-023). The same names as the tutorial
 * cues' `hudPart` (src/game/tutorial/cues.ts).
 */
export type HudPart = 'almanac' | 'glass' | 'endTurn' | 'abilities' | 'forecast';

/** Distances in CSS px from each edge of the viewport to the board's free space. */
export interface ScreenInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** src/ui: HUD (Almanac card, storm-glass, unit cards, abilities, end turn, undo) and panels. */
export interface UiLayer extends ViewLayer {
  onIntent(fn: (intent: UiIntent) => void): () => void;
  /** Mirror the scene's selection so buttons and cards match the board. */
  setSelection(sel: { unit: UnitId | null; ability: string | null }): void;
  /** The plain-words summary of a preview or forecast, or null. */
  showPreview(preview: Preview | null): void;
  /**
   * True while events play: disable game input, show Skip. `own` (camera17): the playback is the
   * player's own action (a move, a cast, an undo), so a press made during it is held and runs once
   * it settles, never taken as Skip.
   */
  setBusy(busy: boolean, own?: boolean): void;
  /**
   * Tile under the cursor or finger, for the tooltip/inspect card (null to hide). `at` (hud8,
   * additive): the tile's centre in client px, where a tile's small tip points.
   */
  inspect(target: Pick | null, state: GameState, at?: { x: number; y: number } | null): void;
  /**
   * D-023 (additive): a charge outline on one HUD part for a tutorial cue, or none with null.
   * The HUD (src/ui `HudLayer`) implements it; other layers may not.
   */
  highlight?(part: HudPart | null): void;
  /**
   * What the HUD covers, from each viewport edge (CSS px): the rails, the top band (readout and
   * turn banners) and the portrait strips. The camera keeps the board inside it. Read on resize.
   */
  safeInsets?(): ScreenInsets;
}

/** src/audio: procedural sound keyed by event type. */
export interface AudioLayer extends ViewLayer {
  /** UI feedback sounds (tap, select, invalid, confirm). */
  cue(name: 'tap' | 'select' | 'invalid' | 'confirm' | 'cancel'): void;
}

/** The factories each lane exports from its folder's index.ts. */
export type CreateRender = (ctx: SwCtx) => RenderLayer;
export type CreateFx = (ctx: SwCtx, render: RenderLayer) => FxLayer;
export type CreateUi = (ctx: SwCtx) => UiLayer;
export type CreateAudio = (ctx: SwCtx) => AudioLayer;
