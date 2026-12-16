import { describe, expect, it } from 'vitest';
import { hudKeepouts } from '../ui/layout';
import { fitFrame, PITCH, PITCH_MAX } from './frame';

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

function frameAt(w: number, h: number) {
  const keep = hudKeepouts('phone-landscape', w, h, NONE);
  if (!keep) throw new Error('no keepouts');
  const f = fitFrame({ x: 0, y: 0, width: w, height: h }, keep, 8, 8);
  const tw = Math.SQRT2 * f.scale;
  return { f, keep, tw, th: tw * Math.sin(f.pitch) };
}

describe('fitFrame (board5): the board against the HUD in phone landscape', () => {
  it('fills the height of a short, wide phone at the 30° pitch', () => {
    const a = frameAt(844, 390);
    expect(a.tw).toBeGreaterThan(71);
    expect(a.f.pitch).toBeLessThan(PITCH + 0.02);
    const b = frameAt(932, 430);
    expect(b.tw).toBeGreaterThan(79);
  });

  it('raises the pitch where the width binds, for a taller tile', () => {
    const a = frameAt(667, 375);
    expect(a.tw).toBeGreaterThan(55);
    expect(a.th).toBeGreaterThan(38.5);
    expect(a.f.pitch).toBeGreaterThan(PITCH);
    expect(a.f.pitch).toBeLessThanOrEqual(PITCH_MAX + 1e-9);
  });

  it('keeps the frame on screen', () => {
    for (const [w, h] of [
      [844, 390],
      [667, 375],
      [932, 430],
      [740, 360],
      [568, 320],
    ] as const) {
      const { f } = frameAt(w, h);
      expect(f.rect.x).toBeGreaterThanOrEqual(-0.01);
      expect(f.rect.y).toBeGreaterThanOrEqual(-0.01);
      expect(f.rect.x + f.rect.width).toBeLessThanOrEqual(w + 0.01);
      expect(f.rect.y + f.rect.height).toBeLessThanOrEqual(h + 0.01);
    }
  });

  it('keeps the land’s side corners out of the side columns', () => {
    const { f, keep } = frameAt(844, 390);
    const left = keep[2]!;
    const right = keep[3]!;
    // The land spans the frame's width less the edge margins and the unit bodies.
    expect(f.rect.x).toBeGreaterThanOrEqual(left.x + left.width - 0.01);
    expect(f.rect.x + f.rect.width).toBeLessThanOrEqual(right.x + 0.01);
  });

  it('other forms dock in rails: no keepouts', () => {
    expect(hudKeepouts('desktop', 1280, 720, NONE)).toBeNull();
    expect(hudKeepouts('phone-portrait', 390, 844, NONE)).toBeNull();
  });
});
