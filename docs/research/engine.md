# Thunderclap engine: a usage guide for Squallwright

Researched 2026-12-15 against `~/repos/thunderclap-engine` at HEAD `689b2ee release: 2.2.1`.
Reference consumer: The Last Rune (`~/repos/last-rune`), a shipped game on GitHub Pages.

Notation:
- **[V]** = VERIFIED, seen in code or docs (path given, relative to the engine repo unless stated).
- **[I]** = INFERRED, my reading or recommendation and not confirmed by running code.

Paths below are relative to `thunderclap-engine/` unless they start with `last-rune/`, `stormwatch/` or `squallwright/`.

---

## 0. TL;DR for a worker agent

1. Depend on the npm package: `"@thunderclap-engine/engine": "^2.2.1"`. It is published, and The Last Rune does exactly this. [V] `npm view` (latest 2.2.1), `last-rune/package.json`
2. Use pnpm 10, Node 22+, Vite, TypeScript (strict, `moduleResolution: Bundler`, `types: ["@webgpu/types", "vite/client"]`), Vitest and Playwright. [V] `package.json`, `last-rune/tsconfig.json`
3. Boot: `const ctx = await createGame({ root, ... }); if (ctx) { ctx.stack.push(scene); ctx.loop.start(); }`. A scene is a plain object with `name`, `update(dt)` and `render(frame, camera, alpha)`. [V] `examples/hello/main.ts`, `docs/guide/getting-started.md`
4. Iso board: `createIso` from `/geom` plus a `createTileLayer({ order: 'painter', diamond: true, iso, elevation })` from `/render`. Units are sprites sorted by `iso.depth()`. Picking uses `isoInverseProbe`. [V] `src/geom/README.md`, `src/render/README.md`
5. Weather FX on a 2D ortho board means 2D particles (`withParticles()`), sprite overlays, post (`ctx.post`) and custom WGSL materials. The engine's `Weather` and `Lightning` classes are RenderCore (depth camera) drawables. [V for where they live; I for "not usable under ortho2d"]
6. Rules: keep them pure TS in `src/rules/`. Use only `createRandom(seed)` from `@thunderclap-engine/engine/core` and test them with plain Vitest. The engine has no turn system and no ECS for 2D. [V] `templates/puzzle/CLAUDE.md`, `src/core/README.md`
7. Test rendering headlessly with `createTestGame` from `/testing`, and end-to-end with Playwright plus a `window.__probe` and WebGPU launch flags. [V] `docs/guide/testing-your-game.md`, `last-rune/playwright.config.ts`
8. Deploy: `vite build` with `base: './'`, then the GitHub Pages workflow copied from last-rune. [V] `last-rune/vite.config.ts`, `last-rune/.github/workflows/pages.yml`

---

## 1. What the engine is

| Area | What it provides | Evidence |
|---|---|---|
| Package | `@thunderclap-engine/engine` 2.2.1, ESM, `sideEffects: false`, no runtime dependencies. Sibling packages: `host-pwa` 0.1.3, `host-electron`, `host-capacitor`. | [V] `package.json`, `CHANGELOG.md` |
| Renderer | Raw **WebGPU only**. There is no WebGL fallback: without WebGPU, `createGame` returns `null` and shows an "unsupported" screen. Needs Chrome/Edge 113+ or Safari 26+. | [V] `README.md`, `docs/VISION.md` rule 3 |
| Loop | Fixed 60 Hz `update(dt)` with a variable `render(frame, camera, alpha)` for interpolation. `sim: false` gives a pure-client mode. | [V] `docs/guide/getting-started.md`, `src/core/README.md` |
| Scene model | `ctx.stack` holds plain scene objects (`push`, `pop`, `replace`; `transparent` scenes draw the scene under them, as overlays). There is no scene graph. | [V] `src/core/README.md`, `api/core.api.txt` |
| Context | `EngineCtx` holds `renderer, camera, post, particles, input, gestures, pointers, padNav, ui, audio, save, host, stack, loop, clock, hooks, surface`. Games widen it: `Object.assign(engine, { game: state })`, the `GameCtx` pattern in a template's `src/ctx.ts`. | [V] `templates/puzzle/src/ctx.ts`, `api/kit.api.txt` |
| Camera | `Camera.ortho2d` is the default, with a design size of 1920x1080, origin top-left, y down and letterboxing. It has `x`, `y`, `zoom`, `screenToWorld`, and `fitFreeRect(worldRect, ui.layout.freeRect, surface)`, which fits the board into the space the HUD leaves free. `Camera.perspective` gives 3D. | [V] `src/render/README.md`, `demos/tactics/main.ts` |
| Sprites and meshes | `frame.sprite(material \| null, DrawParams)` draws instanced sprites. Draws batch by material and mesh and sort by `order`. Colours are HDR: tint/emissive above 1 feeds bloom. `frame.mesh` and `frame.drawable(x, order)` cover the rest. Materials come from `renderer.createSpriteMaterial({ texture, sampler: 'nearest-clamp' })`, `renderer.textureFromSource(canvas, label)` (procedural canvas art), or custom WGSL through `renderer.createMaterial`. | [V] `src/render/README.md` |
| Iso | `createIso`, `isoInverseProbe`, `isoHiddenBy` in `/geom`. `createTileLayer` has an `order: 'painter'` + `diamond: true` mode. | [V] `src/geom/README.md` ("Iso"), `src/render/README.md` (~L227-253), `harness/tiles.html?iso` |
| Lighting (3D) | Sun with shadow, 16 point lights, 8 spot lights, distance fog (`lights.fog`), PBR, glTF. | [V] `README.md`, `src/render/README.md` |
| Particles | 2D `ctx.particles` (opt in with `particles: withParticles()` from `/kit`). GPU `ParticleSystem`/`ParticleEmitter`/`createEffect` in `/fx`, seeded. | [V] `docs/guide/2d-game.md`, `src/fx/README.md` |
| Weather FX | `/fx/weather`: `Weather` (presets `WEATHER_RAIN`, `WEATHER_RAIN_SPLASHES`, `WEATHER_SNOW`, `WEATHER_DUST_STORM`; shapes streak, flake, dust, splash and leaf; live `wind`, `intensity`, `density`) and `Lightning` (`strike(x, groundY, z, seed?)`, `flash`, `lightningFlash(age)`). Also `Sky`, `Water`, `Decals`, `Trail`, `Billboards`, `flicker`. | [V] `api/fx-weather.api.txt`, `src/fx/lightning.ts`, `harness/storm.ts` |
| Post | `ctx.post.set({ bloom, grade, vignette, godRays, mist, ... })`. The **default is `cinematicPostSettings()`**, which is hazy. Use `neutralPostSettings()` for a crisp board. `mist` is a screen-space haze rising from the bottom of the screen, not distance fog. | [V] `docs/guide/style-and-post.md` |
| Text and UI | DOM overlay `ctx.ui`: `ui.layout.add(el, { place: { default: 'top', 'phone-portrait': 'hidden' }, order })`. Regions are top, left, right, bottom, cardLane, captionLane and modal. Form factors are desktop, tablet, phone-landscape and phone-portrait. Also `tapMin` (`--tc-tap-min`, 44 px), `ui.anchors(() => camera)` for DOM labels pinned to world points, toasts, `button`, `h`, and widgets (meters, floating numbers). Text is DOM/CSS; I found no in-canvas text renderer. | [V] `src/ui/README.md`, `api/ui.api.txt`; [I] no canvas text |
| Input | Named actions bound to `key`, `mouse`, `wheel`, `padButton`, `gesture` (`tap`, `doubleTap`, `longPress`, `pan`, `drag`, `pinch`) or `pointer`. `ctx.gestures.tap/drag/pinch`, an `input.magnify` loupe, `snapToGrid`, and deterministic record/replay. | [V] `src/input/README.md`, `demos/tactics/main.ts` |
| Audio | WebAudio buses, a synth, sound `recipes`, `createMusic`. Procedural, so no asset files are needed. | [V] `src/audio/README.md` |
| Assets | `/assets` loader. Games are expected to make art procedurally on canvas and upload it with `textureFromSource`. | [V] `api/assets.api.txt`, `demos/tactics`; [I] procedural art is the house style (last-rune CLAUDE.md requires it) |
| Save | `createSaveStore({ game, slot, version, defaults, schema, migrations, host })` with `s` schemas, stored in localStorage through `Host.storage`. `save.persistent`. | [V] `src/save/README.md`, `examples/hello/main.ts` |
| Deterministic utilities | `createRandom(seed)`: xoshiro128**, seed is a number or a string (FNV-1a), "the same sequence in every browser and on the server". Methods: `next`, `int(min, max)` (inclusive), `float`, `bool`, `pick`, `weighted`, `shuffle`, `gaussian`, `fork(name)`, and a serialisable `state: Uint32Array`. Also `hash2/hash3`, `seedKey`, `createNoise`, `createScheduler`, `createPool`. | [V] `src/core/README.md` L258-285, `api/core.api.txt` |
| Tweens | `createTweens()`, `tweens.to(obj, { x, y }, secs, { ease }).then(...)`, `tweens.delay()`, `ease.*`, spring eases. Call `tweens.update(dt)` in `update`. | [V] `api/tween.api.txt`, `demos/tactics/main.ts` |
| Pathing | `/nav`: `createNavGrid`, `findPath`, `createFlowField`, `reachable`, crowds. | [V] `api/nav.api.txt` |
| Analytics, i18n, events | `/analytics`, `/i18n`, `/events` (an outbox for game events), `/stormwatch` (hub client). | [V] `package.json` exports |

Subpath exports [V] `package.json`: `.`, `actors`, `analytics`, `anim`, `assets`, `audio`, `core`, `events`, `fx`, `fx/weather`, `geom`, `host`, `i18n`, `input`, `kit`, `models`, `nav`, `net`, `platform`, `post`, `quality`, `render`, `save`, `stormwatch`, `tween`, `ui`, `voxel`, `xr`, `testing`. Each has a frozen API snapshot in `api/<name>.api.txt`. That snapshot is the best quick reference for exact signatures.

Note: the README "Status" section is stale (it says 1.1.0). Trust `package.json` and `CHANGELOG.md`. [V]

---

## 2. How to depend on it

### 2.1 Package and versions [V]
- `last-rune/package.json`: `"@thunderclap-engine/engine": "^2.2.1"`, from npm.
- Engine toolchain (`package.json`): Node >= 22, `packageManager: pnpm@10.27.0`, TypeScript ^7, Vite ^8, Vitest ^5, Biome. Match these major versions.
- The engine changelog says the npm package and the Rust server crates must be pinned together. That only matters for the server, so Squallwright (client only) can ignore it. [V] `CHANGELOG.md` 2.0.0; [I] not relevant to us

### 2.2 Scaffolding option [V] `README.md`, `scripts/create-game.*`
From an engine clone: `pnpm create-game ../squallwright-app --template puzzle` (templates: `puzzle | platformer | first-person | third-person | arena-2d-server`). By default this writes a `link:` dependency to the local clone. Pass `--engine "^2.2.1"` to get an npm range instead.
- **Do not run this inside the engine repo as part of Squallwright work** without checking: it runs from the engine clone. [I] It is safer to hand-copy the template's files (`templates/puzzle/{package.json,vite.config.ts,tsconfig.json,CLAUDE.md,src/ctx.ts}`) and switch the dependency to `^2.2.1`.
- The `puzzle` template is the closest fit: a 2D, turn-free, rules-pure layout with `src/rules` tested apart from `src/scenes`. [I]

### 2.3 tsconfig (copy last-rune's) [V] `last-rune/tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["@webgpu/types", "vite/client"],
    "strict": true, "noUnusedLocals": true, "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true, "isolatedModules": true,
    "resolveJsonModule": true, "skipLibCheck": true, "noEmit": true
  }
}
```
Add `@webgpu/types` as a devDependency. [V]

### 2.4 vite.config.ts [V] `last-rune/vite.config.ts`, `templates/puzzle/vite.config.ts`
```ts
import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2022' } });
```
`base: './'` makes every asset URL relative, so the same build works at `https://<user>.github.io/squallwright/`, on itch, or at a domain root. You do not need `/<repo>/`.

### 2.5 Import rules [V] `README.md` design rules, `last-rune/CLAUDE.md`
- Import only public entry points (`@thunderclap-engine/engine/<subpath>`), never `.../src/...` or `dist` internals. last-rune enforces this with a `check:boundaries` script.
- Never patch `node_modules` or vendor engine code. Report engine gaps upstream.
- The engine never imports a game, and it holds no game nouns (no "tile type", "unit", "turn"). Game concepts live in Squallwright.

---

## 3. How to boot a scene

### 3.1 Minimal boot [V] `examples/hello/main.ts`, `docs/guide/getting-started.md`
```ts
import { createGame } from '@thunderclap-engine/engine';
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Frame } from '@thunderclap-engine/engine/render';

const ctx = await createGame({
  root: document.getElementById('app')!,       // the engine creates the canvas inside root
  title: 'Squallwright',
  design: { width: 1920, height: 1080 },
  input: { bindings: { select: [{ gesture: 'tap' }, { key: 'Enter' }], back: [{ key: 'Escape' }] } },
});

if (ctx) {                                     // null = no WebGPU; the unsupported screen is already shown
  const board: Scene<typeof ctx, Frame> = {
    name: 'board',
    update(dt) { if (ctx.input.pressed('select')) { /* rules */ } /* tweens.update(dt) */ },
    render(frame) { frame.clear(0.04, 0.05, 0.08); /* draw */ },
  };
  ctx.stack.push(board);
  ctx.loop.start();
}
```

### 3.2 The tactics demo's options (closest to Squallwright) [V] `demos/tactics/main.ts`
```ts
const engine = await createGame({
  root: document.getElementById('app')!,
  design: { width: DESIGN_W, height: DESIGN_H },
  post: { mist: { enabled: false }, bloom: { enabled: false } },
  particles: withParticles(),          // from '@thunderclap-engine/engine/kit'
  input: { bindings: {
    select:  [{ gesture: 'tap' }, { padButton: 0 }, { key: 'Enter' }],
    drag:    [{ gesture: 'drag' }],
    zoomIn:  [{ wheel: -1 }],
    zoomOut: [{ wheel: 1 }],
  } },
});
```
Pan and zoom in that demo: `camera.x -= p.dx / camera.zoom; camera.y -= p.dy / camera.zoom;`, `camera.zoom` clamped to a range, pinch through `ctx.gestures.pinch`. For "zoom 1.5x on select", tween `camera.zoom` and `camera.x/y` with `createTweens`. [V for the APIs; I for the approach]

### 3.3 Game state on ctx [V] `templates/puzzle/src/ctx.ts`, `templates/puzzle/CLAUDE.md`
```ts
export type GameCtx = EngineCtx<Action> & { game: GameState; tweens: Tweens; rng: Random };
const ctx: GameCtx = Object.assign(engine, { game: initialState(seed), tweens: createTweens(), rng: createRandom(seed) });
```
House rule from the template: rendering reads `ctx.game` and never changes rules state. Device handles (`GPUDevice`, `AudioContext`) never leave `ctx.ts`.

### 3.4 HUD [V] `src/ui/README.md`, `docs/guide/ui-and-hud.md`, `api/ui.api.txt`
```ts
import { button } from '@thunderclap-engine/engine/ui';   // button(label, onClick, opts?)
const endTurn = button('End turn', () => dispatch({ type: 'endTurn' }));
ctx.ui.layout.add(endTurn, { place: { default: 'bottom', 'phone-landscape': 'right' }, order: 10 });
// labels over a tile:
const anchors = ctx.ui.anchors(() => ctx.camera);
```
`--tc-tap-min` is 44 px, which meets the design's 44 px HUD rule. Since 2.1.0 a 48 px phone bar still holds a 44 px control. [V] `CHANGELOG.md` 2.1.0. Load the fonts (Big Shoulders Display, Instrument Sans) with CSS `@font-face` from files bundled by Vite. There is no font API in the engine. [I]

---

## 4. How to draw an iso board

### 4.1 Engine-native path (recommended) [V] `src/geom/README.md` "Iso", `src/render/README.md` TileLayer painter mode
```ts
import { createIso, isoInverseProbe } from '@thunderclap-engine/engine/geom';
import { createTileLayer } from '@thunderclap-engine/engine/render';

const iso = createIso({ tileW: 64, tileH: 32, elevH: 16, originX: 960, originY: 200 });
const tiles = createTileLayer(renderer, {
  material: tileMat, tileW: 64, tileH: 64, columns: 8, rows: 8,
  atlas: { cols: 4, rows: 4 },
  order: 'painter', diamond: true, iso,
  elevation: (tx, ty) => heights[ty * 8 + tx],
});

// render():
tiles.draw(frame, { order: 100 });
iso.toScreen(unit.tx, unit.ty, elev, dp);          // dp: reusable DrawParams
dp.order = 100 + tiles.depthOf(unit.tx, unit.ty, elev);
frame.sprite(unitMat, dp);

// picking (tap -> tile), heights respected:
camera.screenToWorld(tap.x, tap.y, 0, world);
if (isoInverseProbe(iso, world.x, world.y, heightAt, maxElev, pt)) select(pt.x, pt.y);
```
- `iso.depth(tx, ty, elev) = tx + ty + elev * ISO_ELEV_DEPTH` (1/256). Units on a tile sort into the painter order through `depthOf`. [V]
- `isoHiddenBy(...)` reports which tiles cover a given tile. Use it for the design's "hold to see through": fade the covering tiles' and units' alpha (tint) while the hold lasts. [V API exists; I for the use]
- Raised tiles hide what is behind them. This is a known iso limitation that the demo calls out. [V] `demos/tactics/README.md`

### 4.2 Alternative: hand-rolled (what `demos/tactics` does) [V] `demos/tactics/{iso.ts,main.ts,README.md}`
The demo predates painter mode. Its README says `createTileLayer` "couldn't do diamonds", which is now out of date. It keeps its own `iso.ts` (toScreen/toTile) and builds one sorted sprite list each frame (about 750 sprites, one draw call). This is a good reference for selection rings, movement-range overlays and path previews drawn as tinted diamond sprites.

### 4.3 Art
Draw tiles and units procedurally on an `OffscreenCanvas` or `<canvas>`, then call `renderer.textureFromSource(canvas, 'tiles')` and `renderer.createSpriteMaterial({ texture, sampler: 'nearest-clamp' })`. Pack them into an atlas to keep one material, which means one batch. [V APIs in `src/render/README.md`; I atlas advice, though the demo does the same]

### 4.4 Fitting 8x8 on phones
`camera.fitFreeRect(boardWorldRect, ctx.ui.layout.freeRect, ctx.surface)` fits the board into the space the HUD rails leave free, and updates on resize or orientation change. [V] `demos/tactics/main.ts`. To get about 45 px tiles in portrait, choose `tileW` and the zoom clamp from that fit. [I]

---

## 5. How to do effects (Rain, Gust, Frost, Squall, Fog, Calm, lightning)

### 5.1 The constraint
- `Weather`, `Lightning`, `Sky` and `Water` are drawables for the **RenderCore**, made with `createRenderCore(renderer, { depthFormat })` and assigned to `renderer.core`. The core draws only in the frame's first **depth-tested** view. [V] `src/fx/README.md`, `src/render/README.md`, `api/fx-weather.api.txt`
- `docs/guide/style-and-post.md` says sky, water and weather need a perspective camera. [V]
- So under the default `ortho2d` sprite camera, those classes will not draw. [I, strongly implied; not tested by me]

### 5.2 Toolkit that works on a 2D iso board
| Weather | Approach | Evidence |
|---|---|---|
| Rain | `ctx.particles.emit(params, n)` with thin, fast, slanted streak particles, then `frame.drawable(ctx.particles)`. Add splash bursts on tiles. Darken with `ctx.post.set({ grade: {...} })`. | [V] `docs/guide/2d-game.md` (2D particle API); [I] recipe |
| Gust / wind | Change particle velocity x. Use `createTweens` to sway or slide units. Leaf or dust particles. | [I] |
| Frost | A tint or overlay sprite on frozen tiles (an icy diamond from the atlas with additive emissive), plus a cool grade. | [I] |
| Lightning / Squall | A jagged bolt made of stretched sprites or a custom WGSL material, a full-screen flash with a short HDR emissive pulse through bloom (`post.bloom`), and camera shake via tweens. `lightningFlash(age)` is a plain function exported from `/fx/weather` and may still work as the flash curve. | [V] `src/fx/lightning.ts` exports; [I] recipe |
| Fog | A drifting translucent noise sprite layer (`createNoise` baked to a canvas texture), or `post.mist` (haze from the bottom of the screen). `lights.fog` is distance fog for 3D only. | [V] `docs/guide/style-and-post.md`; [I] recipe |
| Calm | `neutralPostSettings()` and few or no particles. | [V] |

Seed every effect with a forked `Random` (`rng.fork('fx')`). Never let FX randomness touch the rules stream, and never use `Math.random`. [V] engine golden-snapshot rules, `templates/puzzle/CLAUDE.md`

### 5.3 If you want the engine's real weather
Render the board with `Camera.perspective` (or an ortho camera with a depth target) and a RenderCore, as in `templates/first-person/src/scenes/world.ts` (snow) and `harness/storm.ts` (rain and lightning):
```ts
const { Weather, Lightning, WEATHER_RAIN_SPLASHES } = await import('@thunderclap-engine/engine/fx/weather');
const rain = new Weather(core, WEATHER_RAIN_SPLASHES);   // rain.wind, rain.intensity are live
const bolt = new Lightning(core);
bolt.strike(x, groundY, z);
```
This is a much bigger decision: it means meshes instead of sprites, and the iso painter TileLayer no longer applies. See the open questions. [V code; I trade-off]

---

## 6. Architecture boundaries for Squallwright

- **Rules engine:** pure TS in `src/rules/`, `(state, action) => { state, events }`. Its only engine import is `createRandom` from `/core`. No time, no `Math.random`, no DOM. JSON data from `data/`. Tested with Vitest. This matches `docs/design.md` and the template house rules. [V] `templates/puzzle/CLAUDE.md`, `squallwright/docs/design.md`
- **Random:** store the `Random.state` (`Uint32Array`) in game state, or re-derive it from `(seed, turn)`, so replays and saves can be restored exactly. Use `fork('enemy-ai')`, `fork('weather')` and so on to keep streams independent. [V API; I approach]
- **No ECS, no turn helpers:** the `actors` module is for 3D crowds. The tactics demo writes its own `rules.ts` (Dijkstra move range). Squallwright owns turns, phases, the Almanac and the event log. `/nav` `reachable`/`findPath` could serve movement range, but a hand-written 8x8 BFS is simpler and keeps the rules engine free of engine imports. [V demo; I recommendation]
- **Presentation:** rules emit events, and a presenter turns them into tweens and particles (`tweens.to(...).then(next)`). Input is blocked while the event queue plays. [I]
- **Per-frame allocations:** the house rule is zero per frame. Reuse `DrawParams` objects and scratch vectors. [V] `templates/puzzle/CLAUDE.md`
- **Saves:** `createSaveStore` with a schema and version, holding the in-progress run and almanac unlocks. [V]
- **No network calls** except through `/stormwatch` and `/events`, and only if we opt in. [V] `docs/VISION.md` rule 4, `last-rune/CLAUDE.md`

---

## 7. How to test

### 7.1 Rules (most of the coverage) [V template]
Plain Vitest in Node: load a situation, apply actions, assert on state and events. No engine involved.

### 7.2 Headless engine tests [V] `api/testing.api.txt`, `docs/guide/testing-your-game.md`
`@thunderclap-engine/engine/testing` exports `createTestGame({ overlay: false, ... })` (runs in Node with a fake GPU; `g.step(n)` advances fixed steps; `g.loseDevice()`), `createFakeHost`, `createFixedClock`, `createFakeDevice`, `fakeRendererGpu`, `createFakeAudioContext`, `traceGolden` (records the draw stream) and `countAllocs` (enforces the zero-allocation rule).
```ts
const g = await createTestGame({ overlay: false, input: { bindings: { select: [{ key: 'Enter' }] } } });
// g.ctx, g.input, g.host (FakeHost), g.clock (FixedClock), g.device (FakeDevice), g.step(n), g.loseDevice()
g.ctx.stack.push(makeBoardScene(g.ctx));
g.step(60);
expect(g.ctx.game.turn).toBe(1);
```

### 7.3 Browser e2e [V] `docs/guide/testing-your-game.md`, `last-rune/playwright.config.ts`
- In the game, publish a probe in `ctx.hooks.afterRender`: `window.__probe = { scene, turn, selected, fps }`.
- In the spec, `await expect.poll(() => page.evaluate(() => window.__probe?.turn)).toBe(2)`. Fail on any `pageerror` or console error. No blanket retries.
- Chromium flags. macOS: `--enable-unsafe-webgpu --use-angle=metal`. Linux CI: `--enable-unsafe-webgpu --use-angle=swiftshader --enable-features=Vulkan --use-webgpu-adapter=swiftshader`.
- On SwiftShader, pixel/readback checks fail deterministically (blank readback, "Instance dropped"). The engine allows exactly one retry, and only when Dawn logs "A valid external Instance reference no longer exists." In CI, keep e2e to probe and DOM assertions and do screenshots locally. [V] `CHANGELOG.md` 2.1.0
- Deterministic captures: support `?still&seed=N` (fixed clock, fixed seed) the way the engine harnesses do. [V] engine golden rules

---

## 8. Deploy to GitHub Pages [V] `last-rune/.github/workflows/pages.yml`
- `vite build` writes `dist/`. With `base: './'` the repo name does not matter.
- Workflow: on push to main, `actions/checkout`, `pnpm/action-setup`, `actions/setup-node` (22, cache pnpm), `pnpm install --frozen-lockfile`, `pnpm check` (typecheck + lint + test), `pnpm build`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5` with `path: dist`, then `actions/deploy-pages@v5`. Permissions: `pages: write`, `id-token: write`, `contents: read`.
- Repo setting: Pages source = GitHub Actions. [I, standard]
- The game is served over HTTPS, which WebGPU requires (a secure context). [I]

---

## 9. Gotchas and rules

1. **No WebGPU, no game.** Firefox stable, older iOS (before Safari 26) and some Android WebViews get the engine's unsupported screen. [V] `README.md`
2. **The default post stack is cinematic** (bloom, mist, grade). A crisp tactics board needs `neutralPostSettings()` or `post: { mist: { enabled: false }, bloom: { enabled: false } }`. [V]
3. **Weather and Lightning need a depth camera.** See section 5. [V/I]
4. **The `demos/tactics` README is out of date** about diamond tile layers. [V]
5. **The README Status section is stale** (it says 1.1.0). [V]
6. **iPad/WebKit bugs fixed in 2.0.2 to 2.2.1:** an unconfigured canvas after the tab was backgrounded, blank snapshots, the crash card showing for background noise. Stay on 2.2.1 or later. [V] `CHANGELOG.md`
7. **The engine's own CLAUDE.md is about its PM/worktree workflow** (`ws/<name>` branches, never push or merge main, gates `pnpm check` + `pnpm test:e2e`, no flake retries). It is not consumer guidance. Consumer rules come from the template CLAUDE.md and last-rune: pnpm only, public imports only, no engine patches, pure rules, procedural art, localStorage only, no secrets or runtime network calls, worktree agents never merge to main. [V] `CLAUDE.md`, `templates/puzzle/CLAUDE.md`, `last-rune/CLAUDE.md`
8. **VISION rule 6, "nothing on spec":** engine features arrive with the game that needs them. If Squallwright needs, for example, 2D weather, the route is an upstream request, not a local fork. [V] `docs/VISION.md`
9. **A string seed is rehashed on every `hash2` call.** In hot loops, pass a number (`seedKey('daily-2026-12-15')`). [V] `src/core/README.md`

---

## 10. Stormwatch and other integrations

- **Stormwatch is not a weather service.** It is Thunderclap Gaming's Discord bot and game-events hub (repo `~/repos/stormwatch`, Convex backend). [V] `stormwatch/README.md`
- **Engine client** (since 2.2.0): `@thunderclap-engine/engine/stormwatch`, with `createStormwatch({ hubUrl, gameId })` giving `.transport`, `startDiscordSignIn`, `completeSignIn`, `signInMethod()`, `me()`, `pending()`. It pairs with `createEvents` from `/events` (an outbox with retry and dead letters; event envelopes have a UUIDv7 id, `game_id`, `player_id`, `seq`, `payload`). The transport must send the player key (`createStormwatch(...).transport` does this for you). A game that never imports it ships none of it. [V] `src/stormwatch/README.md`, `CHANGELOG.md` 2.1.0/2.2.0
- **Onboarding a game:** add a manifest at `stormwatch/src/features/games/<game>.ts`. Event names are `<game_id>.<event>` in the past tense. Payloads are at most 4 KiB and carry facts, not rewards. run_xp is capped at 20 grants a day. [V] `stormwatch/docs/onboarding-a-game.md`
- **No "daily storm" or daily-seed feature exists** in Stormwatch or the engine. [V] grep across repos. The **Daily Squall** must therefore be derived on the client, e.g. `createRandom('squallwright-daily-' + utcDateString)`, the same for every player because the PRNG is identical across browsers. It can be *reported* as `squallwright.daily_squall_completed { date, score, turns }`. [I]
- No Stormwatch references in thunder-forge, foundry, hearth, vision, thunderbot or thunderquest. [V] grep

---

## 11. Suggested project skeleton [I]

```
squallwright/
  index.html            <canvas>, font links
  vite.config.ts        base: './'
  src/main.ts           createGame + push title scene
  src/ctx.ts            GameCtx = EngineCtx & { game, tweens, rng }
  src/rules/            pure TS, no engine imports except createRandom
  src/data/*.json       units, almanac weather cards, maps
  src/render/iso.ts     createIso + TileLayer, unit sprites, overlays
  src/render/art.ts     procedural canvas atlases
  src/fx/weather2d.ts   rain/gust/frost/fog/lightning via particles + post
  src/scenes/{title,board,result}.ts
  src/ui/hud.ts         ctx.ui.layout widgets
  tests/rules/*.test.ts situations.md cases
  e2e/*.spec.ts         probe-based Playwright
  .github/workflows/pages.yml
```
