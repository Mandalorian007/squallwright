/**
 * The HUD's layout per form factor (D-012: phones first).
 *
 * - **Phone landscape** (844×390, 667×375, 932×430; the primary layout, board5): the board is a
 *   diamond, so the HUD lives in the corners its bounding box leaves empty, and there is no top
 *   band. Every widget has a fixed rect (`landscapeRects`):
 *   - top left: the readout or help line, over the sea beside the board's far corner; under it a
 *     narrow column with the Almanac, the storm-glass and, at the bottom, the picked wright's
 *     commands (left thumb). The inspect card opens over this column.
 *   - top right: turn, mute and pause; under them the three wrights, then undo, rewind and End
 *     turn at the bottom (right thumb).
 *   The camera fits the board's outline against these rects (`hudKeepouts`, src/render/frame.ts),
 *   so the board may run beside and between them but never under one.
 * - **Desktop / tablet**: rails left and right and a one-line strip over the board.
 * - **Phone portrait** (390×844): a slim top bar (glass, Almanac, turn, pause) and the help line
 *   under it; below the board one dock: the picked hero's ability card (and its cancel), then
 *   the three hero faces, Undo, Hint and the one gold button (hud13).
 *
 * Everything is in CSS px (`units: 'css'`) so text and targets keep their size on any screen.
 */
import type { FormFactor, LayoutSpec, LayoutState, Placement } from '@thunderclap-engine/engine/ui';

// copy-ok: grid area names, not words
const RAILS = ['left top right', 'left fill right'];

export const HUD_FORMS: NonNullable<LayoutSpec['forms']> = {
  desktop: {
    columns: [{ frac: 0.21, min: 236, max: 300 }, 'fill', { frac: 0.21, min: 236, max: 300 }],
    rows: [44, 'fill'],
    areas: RAILS,
    tapMin: 44,
    pad: 10,
    units: 'css',
  },
  tablet: {
    columns: [{ frac: 0.21, min: 220, max: 290 }, 'fill', { frac: 0.21, min: 220, max: 290 }],
    rows: [44, 'fill'],
    areas: RAILS,
    tapMin: 44,
    pad: 10,
    units: 'css',
  },
  'phone-landscape': {
    // No rails and no band: the widgets are placed by rect (`landscapeRects`), and the board has
    // the whole screen to be fitted into (`hudKeepouts`).
    columns: ['fill'],
    rows: ['fill'],
    areas: ['fill'],
    tapMin: 44,
    pad: 0,
    units: 'css',
  },
  'phone-portrait': {
    columns: ['fill'],
    // hud13 (wave 13, ITB mobile): the battle screen shows only what matters now. One slim top
    // bar (hearts, weather, turn, pause), one slim line under it (the help line; the goal line
    // shares the slot), the board, then one compact dock: the picked hero's ability card (with
    // its cancel), and one row of the three hero faces, Undo, Hint and the ONE gold button (End
    // turn, or Confirm while a target waits). Five stacked bands became a top line and a dock.
    // The width binds the board (its diamond is ~0.9 as tall as wide), so the card lane keeps
    // room for the ability's moving picture rather than leave it as sky.
    rows: [56, 48, 'fill', 72, 62],
    areas: ['top', 'captionLane', 'fill', 'cardLane', 'bottom'],
    tapMin: 44,
    pad: 4,
    units: 'css',
  },
};

/**
 * boardspace: the hero panel (ui/hero-panel.ts) under the board in phone portrait. The camera
 * keeps up to HERO_PANEL_ROOM px free at the free rect's foot, out of height the width-bound
 * board leaves spare (never a smaller tile), and reports what it kept in `boardRoom.below`; the
 * panel shows only when that is at least HERO_PANEL_MIN.
 */
export const HERO_PANEL_ROOM = 96;
export const HERO_PANEL_MIN = 86;
/** Written by the renderer after each portrait fit, read by the HUD when it places the panel. */
export const boardRoom = { below: 0 };

export type WidgetName =
  'almanac' | 'glass' | 'turn' | 'units' | 'abilities' | 'kit' | 'controls' | 'end' | 'readout';

export interface HudRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Margin from the screen's edge (inside the safe area) and the gap between blocks, CSS px. */
const SIDE_FRAC = 0.142;
const READ_FRAC = 0.36;
const M = 4;
const GAP = 4;
/** The top corners' floats: one 44 px tap row. */
const TOP_H = 44;
/** The Almanac takes what the commands under it can spare, between these. */
const ALMANAC_MIN = 56;
const ALMANAC_MAX = 96;
const GLASS_H = 34;
/** Room the picked wright's commands need: Move and Cancel, an armed ability's panel, the other. */
const ABIL_MIN = 240;
/**
 * Clear px under the bottom blocks when the screen has no bottom inset of its own (critic5 #4:
 * Move and ✕ sat on the screen's edge at 844×390); a home-indicator inset already gives room.
 */
const BOTTOM_M = 10;
const CARD_H = 44;
/** Room for the turn number and "no limit" on one line beside sound and pause (polish11). */
const TURN_W = 148;
const END_H = 50;
/**
 * Room over End turn for the forecast: up to four lines of 11 px type, as much as the right
 * column can spare between the wrights' cards and Undo/Rewind (hud4: it used to overflow up
 * over them).
 */
const FORECAST_MIN = 56;
const FORECAST_MAX = 56;
/**
 * Undo, Rewind and Hint in two rows (Undo and Rewind, then Hint): the side column has room for
 * only two 44 px buttons side by side (skin, D-032).
 */
const CTL_H = 2 * 44 + GAP;
/**
 * The least screen height (inside the margins) with room for that forecast: the top bar, the
 * cards, two rows of controls, End turn and a four-line forecast (350 before the Hint row). A
 * shorter screen (844×390 included) puts the forecast on the readout line: a smaller box cut
 * "If you end turn now: 3 houses hit · Hesper takes 1" short (D-032 casual e2e).
 */
const FORECAST_ROOM = 402;

/**
 * Phone landscape: every widget's rect for a `width`×`height` overlay with safe-area `safe`.
 * `left` and `right` are the two side columns whole (what the camera keeps the board out of).
 */
export function landscapeRects(
  width: number,
  height: number,
  safe: Insets,
): Record<WidgetName | 'left' | 'right', HudRect> {
  const x0 = safe.left + M;
  const x1 = width - safe.right - M;
  const y0 = safe.top + M;
  const y1 = height - safe.bottom - (safe.bottom > 0 ? M : BOTTOM_M);
  const w = x1 - x0;
  // The side columns. A phone screen in landscape is short, so on most the board's size is set
  // by the screen's height and the columns may take the width the board cannot use; on a narrow
  // one (667 px) they are as slim as two 44 px buttons side by side.
  const side = Math.max(100, Math.min(132, Math.round(w * SIDE_FRAC)));
  // The readout runs out over the sea towards the board's far corner.
  const read = Math.max(236, Math.min(310, Math.round(w * READ_FRAC)));
  const top = y0 + TOP_H + GAP;
  const almanacH = Math.max(
    ALMANAC_MIN,
    Math.min(ALMANAC_MAX, y1 - top - GLASS_H - 2 * GAP - ABIL_MIN),
  );
  const glassY = top + almanacH + GAP;
  const abilY = glassY + GLASS_H + GAP;
  const unitsH = 3 * CARD_H + 2 * GAP;
  // A short screen has no room for the forecast over End turn: the readout line carries it.
  const spare = y1 - (top + unitsH + GAP) - CTL_H - GAP - END_H - 2 * GAP;
  const fcH = Math.max(FORECAST_MIN, Math.min(FORECAST_MAX, spare));
  const endH = y1 - y0 >= FORECAST_ROOM ? END_H + GAP + fcH : END_H;
  const rx = x1 - side;
  return {
    readout: { x: x0, y: y0, width: read, height: TOP_H },
    almanac: { x: x0, y: top, width: side, height: almanacH },
    glass: { x: x0, y: glassY, width: side, height: GLASS_H },
    abilities: { x: x0, y: abilY, width: side, height: Math.max(0, y1 - abilY) },
    // clarity12: no room for the kit strip beside a short board; the ability buttons there carry
    // their sentence, and the board's marks and chips still show. Hidden (see hud.ts).
    kit: { x: x0, y: abilY, width: 0, height: 0 },
    turn: { x: x1 - TURN_W, y: y0, width: TURN_W, height: TOP_H },
    units: { x: rx, y: top, width: side, height: unitsH },
    controls: { x: rx, y: y1 - endH - GAP - CTL_H, width: side, height: CTL_H },
    end: { x: rx, y: y1 - endH, width: side, height: endH },
    left: { x: x0, y: top, width: side, height: Math.max(0, y1 - top) },
    right: { x: rx, y: top, width: side, height: Math.max(0, y1 - top) },
  };
}

/** Phone landscape: whether the forecast has room over End turn (else the readout carries it). */
export function landscapeForecastFits(height: number, safe: Insets): boolean {
  return height - safe.top - safe.bottom - 2 * M >= FORECAST_ROOM;
}

/**
 * The HUD blocks the board must stay clear of, for a form whose widgets are placed by rect
 * (phone landscape). Null for the forms that dock in rails and strips: there the layout's free
 * rect is the board's space.
 */
export function hudKeepouts(
  form: FormFactor,
  width: number,
  height: number,
  safe: Insets,
): HudRect[] | null {
  if (form !== 'phone-landscape') return null;
  const r = landscapeRects(width, height, safe);
  return [r.readout, r.turn, r.left, r.right];
}

type Place = Partial<Record<FormFactor | 'default', Placement>>;

const free = (name: WidgetName): Placement => ({
  region: 'free',
  // copy-ok: a layout debug reason, never shown
  reason: 'phone landscape places the HUD in the corners the board leaves (board5)',
  rect: (l: LayoutState) => landscapeRects(l.width, l.height, l.safeArea)[name],
});

const place = (name: WidgetName, wide: Placement, tall: Placement): Place => ({
  default: wide,
  'phone-portrait': tall,
  'phone-landscape': free(name),
});

/** Where each widget sits per form factor, and its order within the region. */
export const HUD_PLACES: Readonly<Record<WidgetName, { place: Place; order: number }>> = {
  // Hearts first, then the weather chip (D-032: the top bar reads hearts, weather, pause).
  glass: { place: place('glass', 'left', 'top'), order: 0 },
  almanac: { place: place('almanac', 'left', 'top'), order: 1 },
  // hud13: portrait docks the ability card and the commands' cancel in the card lane (Move and
  // the ability buttons are the board's own taps there, see carnival.ts).
  abilities: { place: place('abilities', 'left', 'cardLane'), order: 2 },
  kit: { place: place('kit', 'left', 'cardLane'), order: 1.5 },
  turn: { place: place('turn', 'right', 'top'), order: 3 },
  // hud13: the hero faces open the dock's bottom row, before Undo, Hint and End turn.
  units: { place: place('units', 'right', 'bottom'), order: 4 },
  controls: { place: place('controls', 'right', 'bottom'), order: 5 },
  end: { place: place('end', 'right', 'bottom'), order: 6 },
  readout: { place: place('readout', 'top', 'captionLane'), order: 7 },
};
