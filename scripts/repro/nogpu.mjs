// WebGPU missing: navigator.gpu undefined, requestAdapter() -> null, requestDevice throws; portrait and landscape.
import { btns, context, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const b = await launch();
const MODES = {
  noGpuObject: () => {
    Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true });
  },
  nullAdapter: () => {
    if (navigator.gpu) navigator.gpu.requestAdapter = async () => null;
  },
  deviceThrows: () => {
    if (navigator.gpu) {
      const orig = navigator.gpu.requestAdapter.bind(navigator.gpu);
      navigator.gpu.requestAdapter = async (o) => {
        const a = await orig(o);
        a.requestDevice = async () => {
          throw new Error('OperationError: device creation failed');
        };
        return a;
      };
    }
  },
};
for (const [name, fn] of Object.entries(MODES))
  for (const [w, h] of [
    [390, 844],
    [844, 390],
  ]) {
    const c = await context(b, { w, h });
    await c.addInitScript(fn);
    const p = await c.newPage();
    const log = watch(p);
    await p.goto(URL);
    await p.waitForTimeout(2500);
    const txt = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400));
    console.log(
      `${name} ${w}x${h}: scene=${await scene(p)} buttons=${JSON.stringify(await btns(p))}\n  text: ${txt}\n  log: ${log.join(' | ').slice(0, 400)}`,
    );
    await shot(p, `60-nogpu-${name}-${w}x${h}`);
    await c.close();
  }
await b.close();
