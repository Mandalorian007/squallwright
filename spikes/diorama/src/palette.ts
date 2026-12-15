/** The design palette (docs/design.md), as hex and as linear RGB for the 3D path. */

export const HEX = {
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
  sideRight: '#1f2a2b',
  sideLeft: '#283536',
  mossHi: '#6f8c64',
  wet: '#46624f',
  ice: '#c4e6f3',
  drownedBody: '#22302f',
  drownedEye: '#86f5e8',
  gale: '#d3efe4',
  roof: '#46525c',
  outline: '#091213',
  wren: '#f2d98c',
  hesper: '#a8e1ff',
} as const;

export type PaletteKey = keyof typeof HEX;

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Linear RGBA of a palette hex (the standard material's factors and tints are linear). */
export function lin(hex: string, alpha = 1): [number, number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [toLinear(((n >> 16) & 255) / 255), toLinear(((n >> 8) & 255) / 255), toLinear((n & 255) / 255), alpha];
}

/** Linear RGB scaled (for light colours and HDR emissive). */
export function lin3(hex: string, k = 1): [number, number, number] {
  const c = lin(hex);
  return [c[0] * k, c[1] * k, c[2] * k];
}
