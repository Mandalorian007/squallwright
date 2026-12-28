/**
 * The palette (docs/design.md "Look", D-032: "Storm Carnival"), as CSS hex. Every lane
 * draws from these; a colour not here is a question for the PM, not a new constant.
 *
 * The law (D-032, retiring "three lights only"): glow and saturation are for what you act on or
 * must react to: the heroes, threats, houses and the primary button. Scenery stays calmer than
 * the actors. The heroes and the Drowned never share a hue. palette.test.ts holds all of it.
 *
 * The first block is the UI's (and the old night board's) names, kept so the HUD lanes keep
 * compiling while they re-skin; the second is the bright twilight diorama.
 */
import { heroMap } from '../content/registry';
import type { WrightId } from '../rules/types';
import { THREAT_STD } from './a11y/cb';
import { withLook } from './look';

const BASE_PALETTE = {
  deepSea: '#0c1819',
  slate: '#283536',
  moss: '#56704f',
  tide: '#1c4e51',
  bone: '#ddd2b3',
  whitewash: '#e6e0cf',
  lamp: '#ffc56b',
  charge: '#fff1c2',
  signal: '#ff4a57',
  rime: '#a8e1ff',
  outline: '#091213',
  // The heroes' colours (D-032): the loudest things on screen, on the meshes, their base rings
  // and their HUD buttons. Far apart in hue and in lightness, so they survive colour blindness.
  ...heroMap((h) => h.color.base),

  // ── The bright twilight toy diorama (world lane) ─────────────────────────────────────────
  /** The backdrop: a twilight indigo at the top of the screen to a lit periwinkle below. */
  skyTop: '#2b3f7a',
  skyBottom: '#5a6fb8',
  /** The open sea round the island: a bright, shallow teal. */
  sea: '#2a8fb0',
  /** Saturated grass on the land tops, and its checker partner (a grid without lines). */
  grass: '#7fb26e',
  grassAlt: '#76aa66',
  /** Warm earth on the block sides, light face and shade face: a toy board. */
  earth: '#8a6a4a',
  earthDark: '#6e5238',
  /** Water tiles: clearly not land. */
  water: '#3fb6d8',
  ice: '#d6f3ff',
  /** The houses: cream walls under red roofs. Precious, readable, "protect me". */
  wall: '#fff4dc',
  roof: '#d9534f',
  /** Hills and rocks: a warm grey stone, calmer than everything that acts. */
  stone: '#a59a8c',
  /** The Drowned: murky teal and violet, never a hero's hue. */
  drowned: '#2f6b66',
  drownedViolet: '#6a4c93',
  /** Friendly marks, threat, reward and safe (UI and overlays). */
  friendly: '#3aa0ff',
  threat: THREAT_STD.mark,
  gold: '#ffc83d',
  heal: '#4fd18b',
  /** The navy UI panel and the dark outline on UI and units. */
  panel: '#1f2a44',
  ink: '#141a2e',
} as const;

/** The palette in force: the base with the look's overrides over it (game/look.ts). */
export const PALETTE = withLook(BASE_PALETTE, 'palette');

/** The three wright identity colours, by wright id. */
export const WRIGHT_PALETTE: Readonly<Record<WrightId, string>> = heroMap((_, id) => PALETTE[id]);

/** The scenery the actors must outshine (palette law, D-032). */
export const SCENERY = [
  PALETTE.grass,
  PALETTE.grassAlt,
  PALETTE.earth,
  PALETTE.earthDark,
  PALETTE.stone,
  PALETTE.sea,
  PALETTE.skyTop,
  PALETTE.skyBottom,
] as const;

/** The Drowned's body colours (palette law: never a hero's hue). */
export const DROWNED_PALETTE = [PALETTE.drowned, PALETTE.drownedViolet] as const;

export type PaletteName = keyof typeof PALETTE;

/** `#rrggbb` to linear-light RGB in 0..1 (what the renderer's clear colour and shaders take). */
export function linearRgb(hex: string): { r: number; g: number; b: number } {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return { r: lin((n >> 16) & 0xff), g: lin((n >> 8) & 0xff), b: lin(n & 0xff) };
}
