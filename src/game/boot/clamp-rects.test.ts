import { describe, expect, it } from 'vitest';
import { clampPassRects, clampRect } from './clamp-rects';

/** A fake WebGPU: textures with a size, views, an encoder, and a pass that logs its rects. */
function fakeGpu() {
  const log: number[][] = [];
  class GPUTexture {
    constructor(
      readonly width: number,
      readonly height: number,
    ) {}
    createView(): object {
      return {};
    }
  }
  class GPURenderPassEncoder {
    setScissorRect(x: number, y: number, w: number, h: number): void {
      log.push([x, y, w, h]);
    }
    setViewport(x: number, y: number, w: number, h: number, a: number, b: number): void {
      log.push([x, y, w, h, a, b]);
    }
  }
  class GPUCommandEncoder {
    beginRenderPass(): GPURenderPassEncoder {
      return new GPURenderPassEncoder();
    }
  }
  const g = { GPUTexture, GPUCommandEncoder, GPURenderPassEncoder } as unknown as typeof globalThis;
  return { g, log, GPUTexture, GPUCommandEncoder };
}

describe('clampRect', () => {
  it('passes a rect inside through and trims one that spills out', () => {
    const out: [number, number, number, number] = [0, 0, 0, 0];
    expect(clampRect(10, 20, 100, 50, 667, 375, out)).toEqual([10, 20, 100, 50]);
    expect(clampRect(0, 0, 390, 844, 667, 375, out)).toEqual([0, 0, 390, 375]);
    expect(clampRect(-5, 400, 20, 20, 667, 375, out)).toEqual([0, 375, 15, 0]);
  });
});

describe('clampPassRects (the onboard1 rotate flake)', () => {
  it('clamps a stale portrait rect to the landscape target it now draws into', () => {
    const { g, log, GPUTexture, GPUCommandEncoder } = fakeGpu();
    expect(clampPassRects(g)).toBe(true);
    // Installing twice is a no-op.
    expect(clampPassRects(g)).toBe(true);
    const tex = new GPUTexture(667, 375);
    const view = tex.createView();
    const enc = new GPUCommandEncoder() as unknown as GPUCommandEncoder;
    const pass = enc.beginRenderPass({
      colorAttachments: [{ view, loadOp: 'load', storeOp: 'store' }],
    } as unknown as GPURenderPassDescriptor);
    pass.setScissorRect(0, 0, 390, 844);
    pass.setViewport(0, 0, 390, 844, 0, 1);
    pass.setScissorRect(10, 10, 100, 100);
    expect(log).toEqual([
      [0, 0, 390, 375],
      [0, 0, 390, 375, 0, 1],
      [10, 10, 100, 100],
    ]);
  });

  it('leaves a pass whose attachment size is unknown alone', () => {
    const { g, log, GPUCommandEncoder } = fakeGpu();
    clampPassRects(g);
    const enc = new GPUCommandEncoder() as unknown as GPUCommandEncoder;
    const pass = enc.beginRenderPass({
      colorAttachments: [{ view: {}, loadOp: 'load', storeOp: 'store' }],
    } as unknown as GPURenderPassDescriptor);
    pass.setScissorRect(0, 0, 390, 844);
    expect(log).toEqual([[0, 0, 390, 844]]);
  });

  it('is a no-op without WebGPU', () => {
    expect(clampPassRects({} as typeof globalThis)).toBe(false);
  });
});
