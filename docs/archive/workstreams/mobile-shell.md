# mobile-shell (wave 1) · Branch: ws/mobile-shell · Base: main 7fd3f39+ · Port: 5417
Owns: `index.html`, `src/game/styles.ts`, `src/game/mobile.ts` (new), `src/game/manifest.ts` (new) and `vite.config.ts` (only to add the manifest). Also `tests/e2e/mobile*.spec.ts`.
Contracts: D-012 and D-014. You must not touch `src/scenes/**`, `src/ui/**` or `src/render/**`.
**Why:** the user said "phone first means design," so mobile users and short sessions are expected. The page must behave like an app on a phone, not a web page.

**Items**
1. **Viewport:** set `viewport-fit=cover`, block page pinch-zoom and double-tap zoom, and add `touch-action: none` on the canvas. Turn off overscroll and pull-to-refresh, text selection, and the iOS long-press callout and tap highlight.
2. **Safe areas:** expose `env(safe-area-inset-*)` as CSS variables, plus a small TS helper (`src/game/mobile.ts`) that gives other lanes the current insets and orientation and an `onResize` hook.
3. **Sizing:** use dynamic viewport units (`100dvh`) so the board isn't hidden by the address bar. Cap the canvas DPR at 2.
4. **Manifest:** a web app manifest generated in code, with `display: fullscreen`, landscape preference, the theme colour from the palette, and an icon drawn procedurally (an inline SVG data URL, not a file). Include Apple standalone meta tags.
5. **Lifecycle:** on `visibilitychange` or `pagehide`, ask the engine save store to flush. Expose a `onBackground` hook for the audio and battle lanes to pause on.
6. **Title "Continue":** add a hook only (the battle lane wires it). It reports whether a save exists.
7. **e2e** under the lock, at 844×390, 667×375 and 390×844 with hasTouch and isMobile. Check that there is no page scroll, the canvas fills the viewport, and there are no console errors.

**Done when:** `pnpm check` and `pnpm build` pass, your e2e passes, and screenshots of the title screen at all three sizes are read cold. Everything is committed.

**Hand back:** the `## Log` plus a reply.

## Log

### 2026-12-15 · wave 1 hand-back

**What landed**
- `index.html`: viewport `viewport-fit=cover`, `maximum-scale=1, user-scalable=no`; `format-detection` off; `color-scheme: dark`. Page CSS: `html, body` at `100dvh`, `overflow: hidden`, `overscroll-behavior: none` (no rubber-band or pull-to-refresh), `touch-action: none`, no text selection, no `-webkit-touch-callout`, transparent tap highlight, no text-size boost; `body` fixed; `#app` at `100dvh`; `canvas { touch-action: none }`. Text fields keep selection. An inline module runs `guardPage()` before the game boots. The boot-shell name is capped by width (below).
- `src/game/mobile.ts` (new): the TS helper for other lanes (contract below), and `guardPage()`, which blocks the long-press/right-click menu, `selectstart` and `dragstart` outside text fields, and two-finger page moves (iOS ignores `user-scalable=no`). Built on the engine's own web host facets (`createWebSafeArea`, `createWebLifecycle`), lazily, so importing it does nothing.
- `src/game/manifest.ts` (new): the web app manifest and the icon, all in code. The icon is an SVG (a lamp bolt over a tide line on deep sea, palette only, inside the maskable safe zone) shipped as a `data:` URL. Also Apple's home-screen tags.
- `vite.config.ts`: one plugin, `squallwright:manifest`. It serves `./manifest.webmanifest` in dev, emits it into `dist/` on build, and injects the manifest link plus the Apple tags into `<head>` after Vite's HTML pass.
- `src/game/styles.ts`: `:root` gets `--sw-safe-top|right|bottom|left` (= `--tc-safe-*` if set, else `env(safe-area-inset-*)`). The title screen pads by `max(its padding, inset)` on each side, and the version line sits inside the insets. Button hover only under `@media (hover: hover)` (no lit button after a tap), plus an `:active` press. Title name `clamp(48px, min(17vmin, 15vw), 184px)`, so it no longer touches the edges at 390 wide.
- Tests: `src/game/mobile.test.ts` (happy-dom: orientation, resize coalescing, background/foreground, `keepSaved`, `savedRun` against the real `createRunSave`, page guards), `src/game/manifest.test.ts`, `tests/e2e/mobile.spec.ts` (10 tests).

**How to see it**
- Any route at a phone size in devtools device mode. `./manifest.webmanifest` on the dev server or in `dist/`. Screenshots: `docs/design/screens/local/mobile-shell/title-{landscape-844x390,landscape-667x375,portrait-390x844,notch-844x390}.png` (from the e2e run; the notch shot emulates a 47 px left inset through `--tc-safe-left`).

**Contracts exposed** (`src/game/mobile.ts`)
```ts
export type Insets = HostInsets;                 // { top, right, bottom, left } CSS px
export type Orientation = 'landscape' | 'portrait';
export interface Viewport { width: number; height: number; orientation: Orientation; insets: Insets }
export const RUN_SAVE: { game: 'squallwright'; slot: 'run' };
export function orientationOf(width: number, height: number): Orientation;   // square = landscape
export function safeInsets(): Readonly<Insets>;          // reused object
export function viewport(): Readonly<Viewport>;          // reused object; visualViewport size
export function orientation(): Orientation;
export function onResize(fn: (v: Readonly<Viewport>) => void): () => void;   // ≤1 call per frame
export function inBackground(): boolean;
export function onBackground(fn: () => void): () => void;  // hidden, pagehide, freeze; once per change
export function onForeground(fn: () => void): () => void;
export interface Flushable { flush(): unknown }
export function keepSaved(store: Flushable): () => void;   // flush on every background
export interface RunReader { get(): { state: unknown } | null | undefined; readonly savedAt?: number }
export interface SavedRun { label: string | null; savedAt: number }
export function savedRun(run?: RunReader | null, storage?: StorageLike | null): SavedRun | null;
export function continueLabel(run: SavedRun): string;     // "Continue · <label>" or "Continue"
export function guardPage(doc?: Document): () => void;     // index.html calls it; idempotent
export function resetMobileForTests(): void;
```
CSS: `--sw-safe-top`, `--sw-safe-right`, `--sw-safe-bottom`, `--sw-safe-left` on `:root`. Pad HUD edges with `max(<pad>, var(--sw-safe-left))`.

**Wiring for the battle lane (main.ts and title.ts are theirs)**
- `const runSave = createRunSave(); keepSaved(runSave);` once at boot. The controller saves debounced, and this makes a background write it at once. The engine only auto-flushes `ctx.save`, which is null for us.
- `onBackground(() => pause())`, so the battle pauses and the audio ducks when the phone is put down.
- Title Continue: `const run = savedRun(runSave); if (run) button(continueLabel(run))`, shown as the first button (D-014). Pass `runSave`: without it an emptied slot (`discard` writes `{ state: null }`) still looks like a run.

**Verified**
- `pnpm check`: 178 unit tests pass after merging main 7e078ee. `pnpm build` and check-dist pass. `manifest.webmanifest` is in dist, and the link and Apple tags are in dist/index.html.
- e2e under the lock: `mobile.spec.ts` 10/10 and `smoke.spec.ts` 10/10 (headless Chromium on Metal, `isMobile`, `hasTouch`, DPR 3). They show the following at 844×390, 667×375 and 390×844:
  - no scroll even after scroll attempts;
  - `visualViewport.scale` stays 1 after a double-tap;
  - the canvas is exactly the viewport, with a backbuffer of 2× or less at DPR 3;
  - `overscroll-behavior: none`, `user-select: none` and `touch-action: none` on the canvas;
  - a long-press menu is prevented, a tap on Start opens the battle, and there are no console errors.

  Also covered: the safe-area vars pad the title, the manifest is served by both preview and dev, and `mobile.ts` reports rotation and the background, flush and foreground order on pagehide and pageshow.
- Screenshots read cold at all three sizes. The title is centred, Start is 48 px tall, and nothing touches an edge. Portrait leaves a lot of empty sea above and below, which is fine for a title.

**Assumed, not verified**
- Real iOS Safari and Android Chrome were not tested (no device here). `-webkit-touch-callout` is iOS-only, so Chromium e2e cannot see it. iOS ignores SVG `apple-touch-icon`, so the home-screen icon on iPhone falls back to a page snapshot (see open issues). Installability on Android Chrome with a data-URL SVG icon was not checked.
- I did not run a dev server on 5417. The e2e's own preview and dev servers covered every screenshot, and none was left running.

**Proposed decisions**
- **Manifest `orientation: 'any'`, not `'landscape'`.** The brief asks for a landscape preference, but a manifest orientation is a hard lock in an installed app, and D-012 says "lock nothing to an orientation" and requires portrait to be fully playable. The landscape preference lives in the layout (landscape-first). The PM should confirm or overrule. Switching is one line in `manifest.ts`, plus its unit test.

**Open issues**
- iPhone home-screen icon: iOS needs a PNG `apple-touch-icon`. A small PNG encoder in the Vite plugin (node:zlib) could rasterise the same bolt at build time and still ship no image file in the repo. That needs a PM call on "no image files" (it would be a build output, not a source asset).
- Vite prints a `configLoader: 'native'` notice because vite.config.ts now imports a `.ts` module without an extension. It is harmless today. Fixing it needs `allowImportingTsExtensions` in the tsconfigs, which are not mine.
- `docs/testing.md`'s "Shell specs" table does not list `mobile.spec.ts` (not my file).

**Requests**
- **battle:** the three wiring lines above: `keepSaved(runSave)`, `onBackground` pause, and the title's Continue from `savedRun(runSave)`.
- **controller:** give `createRunSave` a `meta: (d) => ({ label })` option (for example `Reedwater, battle 2 of 3`, from `d.state.run`), so Continue can show the D-014 line. Until then `continueLabel` reads just "Continue".
- **hud / board:** read `--sw-safe-*` (CSS) or `viewport()` and `onResize` (TS) for the HUD rails and the camera fit. The engine's `ctx.ui.layout` already follows the safe area through `host.safeArea`.
- **PM:** add `mobile.spec.ts` to `docs/testing.md`, and decide the orientation question above.
