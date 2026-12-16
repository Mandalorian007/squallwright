/**
 * The HUD's grid per form factor (D-012: phones first). The board is the `fill` region; nothing
 * the HUD places ever sits on it, except the banner and the inspect card, which float at its
 * edges.
 *
 * - **Phone landscape** (844×390, 667×375; the primary layout): narrow full-height rails left
 *   and right. Left: the Almanac card and the storm-glass at the top, the ability bar at the
 *   bottom (left thumb); the inspect card opens over the top of this rail, never on the board. Right: turn and pause at the top, the wrights, then undo, rewind and End turn at the
 *   bottom (right thumb). A one-line strip over the board carries the readout or the help line.
 * - **Desktop / tablet**: the same shape with wider rails (checked last).
 * - **Phone portrait** (390×844): slim strips above and below the board. Above: Almanac, glass,
 *   turn, pause. Below: the readout line, the wrights, a row for the picked wright's commands (Move, the
 *   abilities, Confirm, Cancel), then undo, rewind, End turn.
 *
 * Everything is in CSS px (`units: 'css'`) so text and targets keep their size on any screen.
 * The layout reads the safe-area insets itself; the grid sits inside them.
 */
import type { FormFactor, LayoutSpec, Placement } from '@thunderclap-engine/engine/ui';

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
    // Narrow rails (about 140 px at 844 wide) so the board gets the width; every button in them
    // still keeps its 44 px target.
    columns: [{ frac: 0.165, min: 128, max: 150 }, 'fill', { frac: 0.165, min: 128, max: 150 }],
    // The top band is 44 px: the help line in it is a tap target (D-023), and the turn banner
    // fills it one line high. The board is width-bound here, so the board loses no size.
    rows: [44, 'fill'],
    areas: RAILS,
    tapMin: 44,
    pad: 6,
    units: 'css',
  },
  'phone-portrait': {
    columns: ['fill'],
    // The bottom strip is two 52 px rows (input3): the picked wright's commands, then the turn's.
    rows: [72, 'fill', 44, 56, 116],
    areas: ['top', 'fill', 'captionLane', 'cardLane', 'bottom'],
    tapMin: 44,
    pad: 4,
    units: 'css',
  },
};

export type WidgetName =
  'almanac' | 'glass' | 'turn' | 'units' | 'abilities' | 'controls' | 'end' | 'readout';

type Place = Partial<Record<FormFactor | 'default', Placement>>;

/** Where each widget sits per form factor, and its order within the region. */
export const HUD_PLACES: Readonly<Record<WidgetName, { place: Place; order: number }>> = {
  almanac: { place: { default: 'left', 'phone-portrait': 'top' }, order: 0 },
  glass: { place: { default: 'left', 'phone-portrait': 'top' }, order: 1 },
  abilities: { place: { default: 'left', 'phone-portrait': 'bottom' }, order: 2 },
  turn: { place: { default: 'right', 'phone-portrait': 'top' }, order: 3 },
  units: { place: { default: 'right', 'phone-portrait': 'cardLane' }, order: 4 },
  controls: { place: { default: 'right', 'phone-portrait': 'bottom' }, order: 5 },
  end: { place: { default: 'right', 'phone-portrait': 'bottom' }, order: 6 },
  readout: { place: { default: 'top', 'phone-portrait': 'captionLane' }, order: 7 },
};
