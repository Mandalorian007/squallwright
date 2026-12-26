/**
 * harden5 P2.7: no "Draw with a vertex count of 0 is unusual" warning at boot on Chromium.
 *
 * The engine's `PipelineWarmer` encodes one empty `draw(0)` per pipeline into scratch passes
 * labelled `'warm'`, so WebKit (Metal) compiles each pipeline at load and not at its first real
 * draw mid-play (engine render/core/warm.js). Chromium's Dawn compiles a pipeline when it is
 * created, so there the empty draw buys nothing, and Dawn warns about it once per boot: the only
 * console noise in a whole sweep, and noise hides real warnings.
 *
 * On Chromium only, a render pass labelled `'warm'` skips its zero-vertex draws (the pipeline,
 * binds and pass itself are unchanged). Every other pass, and every other browser, is untouched.
 * The warmer is not public engine API, hence this narrow shim (an upstream ask in
 * docs/archive/workstreams/harden5.md: skip the empty draw where the backend compiles at creation).
 */

/** Chromium (Dawn) is the only WebGPU that warns about, and gains nothing from, a draw(0). */
export function isChromium(nav: Navigator): boolean {
  const brands = (nav as Navigator & { userAgentData?: { brands?: { brand: string }[] } })
    .userAgentData?.brands;
  return !!brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand));
}

const DONE = Symbol.for('squallwright.quietWarm');

/** Install once, before `createGame`. Returns whether it installed. */
export function quietWarmDraws(g: typeof globalThis = globalThis): boolean {
  const Enc = (g as { GPUCommandEncoder?: typeof GPUCommandEncoder }).GPUCommandEncoder;
  if (!Enc || !g.navigator || !isChromium(g.navigator)) return false;
  const proto = Enc.prototype as GPUCommandEncoder & { [DONE]?: true };
  if (proto[DONE]) return true;
  const begin = proto.beginRenderPass;
  proto.beginRenderPass = function (this: GPUCommandEncoder, desc: GPURenderPassDescriptor) {
    const pass = begin.call(this, desc);
    if (desc?.label === 'warm') {
      const draw = pass.draw;
      pass.draw = function (this: GPURenderPassEncoder, vertexCount: number, ...rest: number[]) {
        if (vertexCount === 0) return;
        draw.call(this, vertexCount, ...rest);
      } as GPURenderPassEncoder['draw'];
    }
    return pass;
  };
  proto[DONE] = true;
  return true;
}
