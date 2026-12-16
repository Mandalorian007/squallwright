import { deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { iconSvg } from '../manifest';
import { PALETTE } from '../palette';
import { crc32, encodePng, flattenPath, rasterizeIcon, TOUCH_ICON_PX } from './icon-png';

const rgbAt = (rgb: Uint8Array, px: number, x: number, y: number): string => {
  const o = (y * px + x) * 3;
  return `#${[rgb[o], rgb[o + 1], rgb[o + 2]].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`;
};

describe('the iOS icon', () => {
  it('reads the path commands the icon uses', () => {
    const bolt = flattenPath('M290 92 170 284h86l-30 136 128-196h-88z');
    expect(bolt.closed).toEqual([true]);
    expect(bolt.lines[0]).toEqual([
      [290, 92],
      [170, 284],
      [256, 284],
      [226, 420],
      [354, 224],
      [266, 224],
    ]);
    const wave = flattenPath('M120 380q34-18 68 0t68 0 68 0 68 0');
    expect(wave.closed).toEqual([false]);
    const pts = wave.lines[0] ?? [];
    expect(pts[0]).toEqual([120, 380]);
    expect(pts.at(-1)).toEqual([392, 380]);
    // The first hump rises (q), the second dips (t mirrors the control point).
    const ys = pts.map(([, y]) => y);
    expect(Math.min(...ys)).toBeCloseTo(371, 0);
    expect(Math.max(...ys)).toBeCloseTo(389, 0);
  });

  it('draws the bolt in lamp gold on deep sea, at 180 px', () => {
    const rgb = rasterizeIcon(iconSvg(), TOUCH_ICON_PX);
    expect(rgb.length).toBe(TOUCH_ICON_PX * TOUCH_ICON_PX * 3);
    const s = TOUCH_ICON_PX / 512;
    const at = (x: number, y: number) =>
      rgbAt(rgb, TOUCH_ICON_PX, Math.round(x * s), Math.round(y * s));
    expect(at(20, 20)).toBe(PALETTE.deepSea);
    expect(at(240, 270)).toBe(PALETTE.lamp);
    expect(at(150, 372)).toBe(PALETTE.tide);
  });

  it('writes a valid PNG', () => {
    const rgb = new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9]);
    const png = encodePng(rgb, 2, 2, (raw) => deflateSync(raw));
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const view = new DataView(png.buffer);
    expect(view.getUint32(16)).toBe(2);
    expect(view.getUint32(20)).toBe(2);
    expect(view.getUint32(29)).toBe(crc32(png.subarray(12, 29)));
    const idatLen = view.getUint32(33);
    const raw = inflateSync(png.subarray(41, 41 + idatLen));
    expect([...raw]).toEqual([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 9, 9, 9]);
    expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
  });
});
