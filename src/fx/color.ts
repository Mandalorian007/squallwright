/**
 * The colours fx draws with, as linear RGB (what tints and light colours take). The three
 * lights (lamp, charge, signal) and rime come from the game palette; the rest are the design's
 * supporting colours (docs/design.md, "Supporting colors"), which are not in `PALETTE` yet (see
 * the fx log, Requests). Nothing here glows except charge, and rime only faintly.
 */
import { heroMap } from '../content/registry';
import { linearRgb, PALETTE } from '../game/palette';

export type Rgb = readonly [number, number, number];

function lin(hex: string): Rgb {
  const c = linearRgb(hex);
  return [c.r, c.g, c.b];
}

/** The design's supporting colours that fx needs (docs/design.md). */
export const SUPPORT = {
  gale: '#d3efe4',
  ice: '#c4e6f3',
  wet: '#46624f',
  // calm15: the units14 Drowned violet (units/colors.ts); the old #22302f sank into the ground.
  drownedBody: '#ab98cf',
  roof: '#46525c',
} as const;

export const C = {
  charge: lin(PALETTE.charge),
  lamp: lin(PALETTE.lamp),
  rime: lin(PALETTE.rime),
  tide: lin(PALETTE.tide),
  bone: lin(PALETTE.bone),
  slate: lin(PALETTE.slate),
  whitewash: lin(PALETTE.whitewash),
  deepSea: lin(PALETTE.deepSea),
  outline: lin(PALETTE.outline),
  moss: lin(PALETTE.moss),
  gale: lin(SUPPORT.gale),
  ice: lin(SUPPORT.ice),
  wet: lin(SUPPORT.wet),
  drownedBody: lin(SUPPORT.drownedBody),
  roof: lin(SUPPORT.roof),
  /** The heroes' own colours (vfx7): each one's ability reads as theirs. */
  ...heroMap((_, id) => lin(PALETTE[id])),
  /** Scorch and crack decals: wet char, near black. */
  char: lin('#0b0d10'),
} as const;
