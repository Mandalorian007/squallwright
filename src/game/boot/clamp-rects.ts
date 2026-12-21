/**
 * death7: no "Scissor rect … is not contained in the render target" on a resize.
 *
 * When the page rotates (390×844 → 667×375) the engine can encode one frame whose view rect was
 * measured against the old size while the pass already draws into the new, smaller target.
 * WebGPU rejects the scissor (and viewport) rect, the frame's command buffer is invalid, and a
 * validation error reaches the console (the recurring e2e onboard1 flake). The next frame is
 * right again, so the only harm is the error itself.
 *
 * This narrow shim clamps every pass's `setScissorRect` / `setViewport` to the pass's own
 * attachment size. A texture view remembers its texture's size (at its mip) when it is made; a
 * render pass takes the size of its first attachment. Rects already inside are passed through
 * untouched, so a correct frame draws exactly as before. Allocation-free per call.
 */

const W = Symbol.for('squallwright.rectW');
const H = Symbol.for('squallwright.rectH');
const DONE = Symbol.for('squallwright.clampRects');

type Sized = { [W]?: number; [H]?: number };

/** Clamp a rect (x, y, w, h) into a `tw`×`th` target, in place on `out`. */
export function clampRect(
  x: number,
  y: number,
  w: number,
  h: number,
  tw: number,
  th: number,
  out: [number, number, number, number],
): [number, number, number, number] {
  const x0 = Math.min(Math.max(0, x), tw);
  const y0 = Math.min(Math.max(0, y), th);
  out[0] = x0;
  out[1] = y0;
  out[2] = Math.max(0, Math.min(x + w, tw) - x0);
  out[3] = Math.max(0, Math.min(y + h, th) - y0);
  return out;
}

const rect: [number, number, number, number] = [0, 0, 0, 0];

/** Install once, before `createGame`. Returns whether it installed (WebGPU present). */
export function clampPassRects(g: typeof globalThis = globalThis): boolean {
  const gg = g as unknown as {
    GPUTexture?: { prototype: GPUTexture };
    GPUCommandEncoder?: { prototype: GPUCommandEncoder };
    GPURenderPassEncoder?: { prototype: GPURenderPassEncoder };
  };
  const Tex = gg.GPUTexture?.prototype;
  const Enc = gg.GPUCommandEncoder?.prototype as
    | (GPUCommandEncoder & { [DONE]?: true })
    | undefined;
  const Pass = gg.GPURenderPassEncoder?.prototype;
  if (!Tex || !Enc || !Pass) return false;
  if (Enc[DONE]) return true;

  const createView = Tex.createView;
  Tex.createView = function (this: GPUTexture, desc?: GPUTextureViewDescriptor) {
    const v = createView.call(this, desc) as GPUTextureView & Sized;
    const mip = desc?.baseMipLevel ?? 0;
    v[W] = Math.max(1, this.width >> mip);
    v[H] = Math.max(1, this.height >> mip);
    return v;
  };

  const begin = Enc.beginRenderPass;
  Enc.beginRenderPass = function (this: GPUCommandEncoder, desc: GPURenderPassDescriptor) {
    const pass = begin.call(this, desc) as GPURenderPassEncoder & Sized;
    const att =
      (desc?.colorAttachments as Iterable<GPURenderPassColorAttachment | null> | undefined) ?? [];
    let view: (GPUTextureView & Sized) | (GPUTexture & Sized) | undefined;
    for (const a of att) {
      if (a) {
        view = a.view as GPUTextureView & Sized;
        break;
      }
    }
    if (!view && desc?.depthStencilAttachment) {
      view = desc.depthStencilAttachment.view as GPUTextureView & Sized;
    }
    // A GPUTexture given straight as the attachment has its own size.
    const tex = view as unknown as { width?: number; height?: number } | undefined;
    pass[W] = view?.[W] ?? tex?.width ?? 0;
    pass[H] = view?.[H] ?? tex?.height ?? 0;
    return pass;
  };

  const scissor = Pass.setScissorRect;
  Pass.setScissorRect = function (
    this: GPURenderPassEncoder & Sized,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    const tw = this[W] ?? 0;
    const th = this[H] ?? 0;
    if (tw > 0 && th > 0 && (x < 0 || y < 0 || x + w > tw || y + h > th)) {
      clampRect(x, y, w, h, tw, th, rect);
      scissor.call(this, rect[0], rect[1], rect[2], rect[3]);
      return;
    }
    scissor.call(this, x, y, w, h);
  };

  const viewport = Pass.setViewport;
  Pass.setViewport = function (
    this: GPURenderPassEncoder & Sized,
    x: number,
    y: number,
    w: number,
    h: number,
    minDepth: number,
    maxDepth: number,
  ) {
    const tw = this[W] ?? 0;
    const th = this[H] ?? 0;
    if (tw > 0 && th > 0 && (x < 0 || y < 0 || x + w > tw || y + h > th)) {
      clampRect(x, y, w, h, tw, th, rect);
      viewport.call(this, rect[0], rect[1], rect[2], rect[3], minDepth, maxDepth);
      return;
    }
    viewport.call(this, x, y, w, h, minDepth, maxDepth);
  };

  Enc[DONE] = true;
  return true;
}
