/**
 * The palette (docs/design.md, D-002), as CSS hex. Every lane draws from these; a colour not
 * here is a question for the PM, not a new constant. Three lights only: lamp, charge and signal
 * may glow; nothing else does. Signal is enemy intent only.
 */
export const PALETTE = {
  deepSea: '#0c1819',
  slate: '#283536',
  moss: '#56704f',
  tide: '#1c4e51',
  bone: '#ddd2b3',
  whitewash: '#e6e0cf',
  lamp: '#ffc56b',
  charge: '#fff1c2',
  signal: '#ff6a2b',
  rime: '#a8e1ff',
  outline: '#091213',
  // The wrights' identity colours, for HUD cards, stripes and markers. Material, never light:
  // each is darker and duller than the lamp, charge, signal and rime glows it sits beside
  // (palette.test.ts holds them apart). Wren: mustard oilskin. Osric: weathered sailcloth.
  // Hesper: her slate-blue cloak. Never use them for a glow, a bloom or emissive.
  wren: '#b99a56',
  osric: '#98b8a8',
  hesper: '#809dbe',
} as const;

/** The three wright identity colours, by wright id. */
export const WRIGHT_PALETTE = {
  wren: PALETTE.wren,
  osric: PALETTE.osric,
  hesper: PALETTE.hesper,
} as const;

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
