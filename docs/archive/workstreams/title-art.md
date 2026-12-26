# title-art · Branch: ws/title-art · Base: main fef6b93 · Port: 5434

Follow `docs/workstreams/_common.md`.

**Goal:** the title screen sells the game in two seconds on a phone.

The backdrop is a procedural, animated iso diorama of the drowned coast at dusk:
- rain, and a lit house or two (lamp);
- the three wrights (Wren, Osric, Hesper) in silhouette on a rise;
- a distant storm with an occasional charge-coloured bolt. Flash limits: at most 3 a second with a smooth decay (docs/workstreams/a11y.md R2);
- a slow camera drift, cut under reduced motion.

**Constraints**
- Title buttons and text stay legible (a calm area or a scrim). Check 844×390, 667×375, 390×844 and 1280×720.
- Reuse the board's builders and units. Don't fork the models.
- 60 fps on phone viewports, with no per-frame allocations.
- Fast to first frame: draw the buttons first and fade the art in.
- No new glowing colours. The three-lights law holds.

**API:** `mountTitleBackdrop(ctx): { dispose(): void }`, in a new module under `src/scenes/title-art/`.
- A runwire lane owns `src/scenes/title.ts` and will mount it. Don't edit title.ts.
- Add a dev route `?scene=title-art` that shows the backdrop with a mock of the title buttons over it. It is DEV-only and inert in production.

**Owns:** `src/scenes/title-art/**`, the dev route registration (kept small) and this doc.

**Verify:** headed screenshots at all four viewports, read cold. Measure frame time at 4× CPU throttle.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/title-art only and never touch main.

## Log

### What landed
- `src/scenes/title-art/`
  - `index.ts`: `mountTitleBackdrop`. It owns a render core, an ortho camera and post, and restores the previous ones on dispose.
  - `diorama.ts`: a 12×12 map with the village lower-left, a river and the rise upper-right; the wright spots; the storm cell (cloud lumps and rain curtains).
  - `camera.ts`: an iso ortho camera that frames the island points, adapted to aspect. The storm moves between a portrait spot and a landscape spot.
  - `flash.ts`: `FlashGovernor` (onsets at least 0.34 s apart, so at most 3 a second; decay is peak·(1−age/0.45)²) and a seeded `StrikeClock`.
  - `scrim.ts`: a DOM scrim (a deep-sea radial ellipse behind the text plus a bottom gradient) and a deep-sea veil that fades out after the art's first drawn frame.
  - Tests: `flash.test.ts` and `diorama.test.ts` (10 tests). They cover the onset gap, 3 a second under hammering, monotone decay, the clock gaps and determinism, and a 10-minute trace through `measureFlashes` (WCAG 2.3.1 passes), plus the map, the wrights on the rise, the storm spots and framing.
- What it reuses, with no forks:
  - `BoardModel`/`BoardSpace` and `Terrain` (with lamps from houses);
  - `createAssets`, `Drawer` and `createUnitModels` (the real wright models and idle animations);
  - fx `Storm` (rain, with occlusion) and fx `Bolts`;
  - `boardPost()`.
- Lights:
  - lamp comes from the houses (Terrain);
  - charge is the bolt plus two short-lived point lights scaled by the governed flash;
  - the rest is moonlit and unlit: slate cloud lumps, ghost rain curtains, a dim ambient lift on a flash.
  - Nothing new glows.
- Reduced motion: the camera drift and cloud boil stop (`motionScale(0)`). The sky flash is halved and stays governed. The veil fades in 300 ms instead of 1100 ms.
- Fast first frame: the title DOM draws first. The GPU build waits for the 2nd update under a deep-sea veil, and the veil fades once a frame is drawn. On 844×390 at 4× CPU, the art was ready in 0.4–0.9 s.

### How to see it
- `NODE_ENV=development pnpm exec vite --port 5434 --strictPort`, then open `/?scene=title-art`.
- `&cont=1` shows the Continue layout; `&seed=N` changes the strike timing.
- The mock is the real `createTitleScene` with no-op handlers.
- `window.__swTitleArt` (dev only) exposes `debug.strike()`, `debug.paused` and `stats`.

### Contract
```ts
// src/scenes/title-art/index.ts
export function mountTitleBackdrop(ctx: SwCtx, opts?: TitleBackdropOptions): TitleBackdrop;
export interface TitleBackdropOptions { layer?: HTMLElement; seed?: number }
export interface TitleBackdrop {
  update(dt: number): void;   // call from the title scene's update
  render(frame: Frame): void; // call from the title scene's render (sets the clear colour)
  dispose(): void;            // call from exit; restores core, camera and post, removes the DOM
  readonly ready: boolean;
  readonly debug: { strike(): void; paused: boolean };
  readonly stats: { readonly onsets: number; readonly flash: number; readonly strikes: number };
}
```
This is a superset of the brief's `{ dispose }`. The engine updates only the top scene and does not render the scenes beneath an opaque one, so a separate stack scene cannot drive the art. The title scene has to forward update and render.

### Verified vs assumed
- Verified:
  - Headed screenshots (WebGPU, Metal) at 844×390@3, 667×375@2, 390×844@3 and 1280×720@1, in idle, mid-flash and the `&cont=1` layout. Read cold: the title, the lede and all buttons stay legible over the art and during a flash.
  - The flash limit, by unit test, through the a11y lane's `measureFlashes`.
  - `pnpm check` and `pnpm build` (see the hand-back).
  - The dev scene is under `src/scenes/dev/`, so it is globbed only in DEV, and check-dist guards the build.
- Frame time at 4× CPU throttle: a scratch Playwright script with the perf probe, 8 s windows after 2 s warm, headed.
  - Clean runs:

    | viewport | frame p50 | frame p95 | frames over 33 ms |
    |---|---|---|---|
    | 390×844@3 | 16.7–16.8 ms | 19.8–19.9 ms | 1–4 of about 480 |
    | 1280×720@1 | 16.7–16.8 ms | 19.5–21.2 ms | 0–3 |
    | 844×390@3 | 16.6 ms | 19.6 ms | 2 |

  - Update CPU is about 0.1 ms. Render CPU p50 is 0.2–0.7 ms.
  - Other runs of 844×390 and 667×375 at the same time read p95 22–76 ms. They were taken while the machine's load average was about 12 from other lanes' Playwright runs, and the next identical run came out clean. This needs a re-measure on a quiet machine with `pnpm perf` (see Requests).
- Allocations: about 4.3 KB per update and 18 KB per render, against title-only at about 3 KB and battle at 37 KB.
  - The sampled profile names only shared code: units `render`/`step` (the known items in perf.md Request 3), Drawer/`Math.hypot` in `setAxisAngle`, terrain houses, and the engine's post encode.
  - The backdrop's own loops are index-based and allocate nothing.
  - It is under battle's 37 KB but above the perf lane's 8 KB warn flag.
- Assumed: the reduced-motion path (camera and boil still, half flash) is read from code, not captured in a screenshot.

### Proposed decisions
- P-title-art-1: the backdrop handle is `{update, render, dispose, ...}`, not `{dispose}` (see Contract).

### Open issues
- In short landscape (667×375 with Continue), the camera's slow pan sometimes puts the wrights behind the button column. They are always visible on 390×844 and 1280×720.
- In landscape the storm cell sits mostly off the top-left edge. You see the bolt and its glow, not the cloud tower. Portrait shows the full tower.
- The console warns "Calling [RenderPassEncoder "warm"].Draw with a vertex count of 0 is unusual" once at build. It is from the shared Storm/Bolts warm-up with zero geometry. This is a candidate upstream or fx note; it is harmless.

### Requests
1. Runwire lane, `src/scenes/title.ts`:
   - in `enter`: `this.backdrop = mountTitleBackdrop(ctx)`;
   - in `update(dt)`: `backdrop.update(dt)`;
   - in `render(frame, ...)`: `backdrop.render(frame)`;
   - in `exit`: `backdrop.dispose()`.
   The DOM scrim mounts into `ctx.ui.layers.hud`, under the panels.
2. Perf lane: add `?scene=title-art` as a row in `pnpm perf` so it is measured under the lock on a quiet machine.
