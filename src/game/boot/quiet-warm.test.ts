import { describe, expect, it } from 'vitest';
import { quietWarmDraws } from './quiet-warm';

function fakeGlobal(brands: string[] | null) {
  const draws: [string, number][] = [];
  class Pass {
    constructor(readonly label: string) {}
    draw(n: number) {
      draws.push([this.label, n]);
    }
  }
  class GPUCommandEncoder {
    beginRenderPass(d: { label?: string }) {
      return new Pass(d.label ?? '');
    }
  }
  const navigator = brands ? { userAgentData: { brands: brands.map((brand) => ({ brand })) } } : {};
  return {
    g: { GPUCommandEncoder, navigator } as unknown as typeof globalThis,
    draws,
    Enc: GPUCommandEncoder,
  };
}

describe('quietWarmDraws (harden5 P2.7)', () => {
  it('on Chromium, skips only the zero-vertex draws of passes labelled warm', () => {
    const { g, draws, Enc } = fakeGlobal(['Not)A;Brand', 'Chromium']);
    expect(quietWarmDraws(g)).toBe(true);
    expect(quietWarmDraws(g)).toBe(true); // idempotent
    const e = new Enc();
    const warm = e.beginRenderPass({ label: 'warm' });
    warm.draw(0);
    warm.draw(3);
    const real = e.beginRenderPass({ label: 'main' });
    real.draw(0);
    real.draw(6);
    expect(draws).toEqual([
      ['warm', 3],
      ['main', 0],
      ['main', 6],
    ]);
  });

  it('leaves WebKit and Firefox alone (the warm draw is what compiles there)', () => {
    const { g, draws, Enc } = fakeGlobal(null);
    expect(quietWarmDraws(g)).toBe(false);
    new Enc().beginRenderPass({ label: 'warm' }).draw(0);
    expect(draws).toEqual([['warm', 0]]);
  });
});
