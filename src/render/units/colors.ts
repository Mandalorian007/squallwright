/**
 * The units' colours. The palette (game/palette.ts) and the design's supporting colours
 * (docs/design.md: Drowned body, eye glow, ice, gale) come first; the wrights' own colours are
 * from their model notes. The few material tones the notes need and the palette lacks (copper,
 * brass, skin, dark leather) are muted to sit in the dark wet slate (D-010) and are listed in the
 * units Log as a palette request.
 */
import { heroMap } from '../../content/registry';
import { withLook } from '../../game/look';
import { linearRgb, PALETTE } from '../../game/palette';

const BASE_UNIT_HEX = {
  // Palette.
  deepSea: PALETTE.deepSea,
  slate: PALETTE.slate,
  moss: PALETTE.moss,
  tide: PALETTE.tide,
  bone: PALETTE.bone,
  whitewash: PALETTE.whitewash,
  charge: PALETTE.charge,
  rime: PALETTE.rime,
  outline: PALETTE.outline,
  // docs/design.md supporting colours.
  // units14 (research "three value bands": units are the brightest band): the Drowned were dark
  // discs on the calm slate ground (#22302f). Their body is now a mid-light drowned violet (the
  // palette's `drownedViolet`, lifted), a step above the ground in value and never a hero's hue;
  // their eyes a pale lilac (the old cyan was the move colour).
  drownedBody: '#ab98cf',
  drownedEye: '#f4dcff',
  // legible18 (visual panel 17 #3: "small pale lavender blobs that sink into the ground"; in
  // grey a Drowned and a wright were the same light value): the small Drowned's shell is a deep
  // drowned violet, the dark band, inside their light lilac keyline. A wright is a light figure
  // in dark ink, a Drowned a dark figure in a light rim: the sides read apart in grey. Bosses
  // keep `drownedBody` (their models are another lane's).
  foeBody: '#3a2b55',
  ice: '#c4e6f3',
  gale: '#d3efe4',
  roof: '#46525c',
  // The wrights' colours (docs/design.md).
  ...heroMap((h) => h.color.pale),
  // The wrights' identity colours (palette): materials, never lights. The x-ray rim uses them.
  idWren: PALETTE.wren,
  idOsric: PALETTE.osric,
  idHesper: PALETTE.hesper,
  // Material tones. D-032: the heroes' garments carry their identity hue (Wren yellow, Osric
  // mint, Hesper ice blue) so a hero reads by colour at phone size; trims are warm and bright.
  mustard: '#f2b81f',
  mustardDark: '#b8860f',
  copper: '#b0673a',
  brass: '#d9a640',
  skin: '#e8b892',
  leather: '#5a3f2c',
  // legible18 (panel 17: Osric and Hesper looked alike as sprites, and their mint and ice blue
  // were one grey): Osric wears a light, warm emerald, Hesper a deep cobalt cloak, so in grey
  // Osric is the light figure and Hesper the dark one with a white collar and ice hem.
  cloth: '#3ed67a',
  clothDark: '#1c8a4c',
  canvas: '#e6dcc0',
  rope: '#a48c5e',
  sail: '#bcd8cb',
  cloak: '#2a64d6',
  cloakDark: '#1b3f96',
  fur: '#f0e8d4',
  wood: '#4a3b2c',
  glass: '#26393b',
  iron: '#4a5450',
  rust: '#6a4a36',
  // units14: the Spitter's sac lifted from a dark olive that sank into the grass.
  bile: '#a3bf55',
  silt: '#5d5a46',
  // boss5 (critic4 #17): the boss mark, a violet no tile, threat or hero uses. The ground ring
  // under a boss and its keyline (x-ray `boss` mode) are this colour.
  boss: '#a259ff',
} as const;

export const UNIT_HEX = withLook(BASE_UNIT_HEX, 'units');

export type UnitHex = keyof typeof UNIT_HEX;

/** Linear RGBA for a unit colour (vertex colours are linear). */
export function lin4(hex: string, a = 1): [number, number, number, number] {
  const c = linearRgb(hex);
  return [c.r, c.g, c.b, a];
}
