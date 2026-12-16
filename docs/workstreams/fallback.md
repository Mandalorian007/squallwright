# fallback · Branch: ws/fallback · Base: main a3ff7d1 · Port: 5438
Owns: a new `src/game/boot/**` module, the error-screen CSS, `tests/e2e/fallback.spec.ts`, this doc, and small hook edits in `src/main.ts` and `index.html` (another lane may also touch main.ts later, so keep those edits minimal and isolated).

**Goal.** The user is about to playtest on real phones. Every phone must get either the game or a clear, friendly, on-brand screen. A blank canvas or a stack trace is never acceptable.

1. **Detection and the screen.**
   - Cover: no `navigator.gpu`, `requestAdapter` returning null, device creation failure, and device loss mid-game.
   - Show a styled DOM screen in the game's palette and fonts. In plain words, sentence case, it says the game needs WebGPU and names the browsers that work.
   - Research current support for iOS Safari 26, Android Chrome, Firefox and Samsung Internet, as of late 2026, and cite your sources in the Log. Keep the advice short.
   - On device loss, try to recover once (rebuild), then show the screen. A run's save is never lost.
2. **Boot robustness.**
   - Font loading, AudioContext unlock on first tap, and orientation lock attempts must never throw past boot.
   - A first-load timeout shows a "still loading" hint.
   - Check the service worker path (src/game/offline) on a cold first visit and on update.
3. **Real-phone readiness checklist.** Write a short checklist in your doc for the PM's playtest message, covering: add to home screen on iOS and Android; landscape; safe areas; the mute switch on iOS (Web Audio and the ringer switch); what to look for.
4. **Tests.** Add e2e tests that stub out `navigator.gpu` (null, and an adapter that returns null) and assert the screen.

**Gate:** `pnpm check`, `pnpm build`, and the smoke, offline and fallback e2e under the lock. Commit on ws/fallback only, and never touch main. Merge main before you hand back.

## Log

### 2026-12-15 · hand-back

**What landed**
- `src/game/boot/copy.ts`: the words. `noGpuCopy(family, { inApp?, detail? })`, `lostCopy(detail?)`, `RELIGHTING`, `STILL_LOADING`, `WHERE`, `familyOf(ua, touchPoints)`, `inAppBrowser(ua)`.
- `src/game/boot/screens.ts`: the screens and their CSS (`.sw-fallback`, on top of the engine's `.engine-msg` restyle in game/styles.ts). `showNoGpu`, `showRelighting`, `showLost`, `showScreen`, `clearScreens`, `engineDetail`.
- `src/game/boot/device-lost.ts`: `deviceLossHandler`, `watchDeviceLoss`, `shouldRebuild`, `saveMemory` (the `thunderclap:squallwright:boot` slot), `REBUILD_WINDOW_MS` (5 min).
- `src/game/boot/index.ts`: the two hooks main.ts calls, `showUnsupported(root)` and `guardDevice(ctx, root, flush)`.
- `src/main.ts`: one import and two calls (`showUnsupported` in the `!ctx` branch, `guardDevice` after `keepSaved`), plus the header comment.
- `index.html`: a hidden "still loading" line in `#sw-boot`, its style, and an 8-second inline classic script that shows it.
- Unit tests: `src/game/boot/copy.test.ts`, `src/game/boot/device-lost.test.ts`. E2E: `tests/e2e/fallback.spec.ts` (7 tests).

**How it behaves**
- **No WebGPU, no adapter, or the device refused.** The engine returns null from `createGame` and shows its own screen. `showUnsupported` swaps in "Squallwright needs WebGPU": the visitor's platform first and brightest, then the other two, an in-app-browser line where it applies, and the engine's reason in small print (`no-api`, `no-adapter`, or the error text). It has two buttons: Try again (reload) and Copy link (clipboard; if that fails, it prints the URL so it can be copied by hand). The screen uses the palette and the bundled faces, the buttons are 44 px or taller, it scrolls on a short phone, and it respects safe-area padding.
- **Device lost mid-game.** The engine halts the loop and shows its screen. Our listener then:
  1. flushes the run save;
  2. if no rebuild has happened in the last 5 minutes, records the time, shows "Relighting the lamps" and reloads. A hidden page reloads when it next becomes visible. Continue then reopens the run from the title;
  3. otherwise shows "The lights went out" with Reload, saying the run is saved.

  If storage cannot be read or written, the game skips the rebuild and shows the screen, so it can never reload in a loop.
- **Slow first load.** After 8 s, the boot shell adds "Still loading. A slow connection can take a minute. If nothing happens, update your browser." It is a classic script, so it also covers a browser that cannot run the module at all.
- **Crash card.** Every fallback screen keeps the `.engine-msg` class, so the engine's crash card never stacks on one. The crash card itself shows plain words and no stack trace; I checked the engine source.

**How to see it**
- `?nogpu` on the dev server (port 5438) shows the no-WebGPU screen, with no details line.
- On the dev server, `__swBoot.loseDevice()` in the console simulates a loss. The first call relights; a second call within 5 minutes shows the screen. Clear `thunderclap:squallwright:boot` from localStorage to reset it.
- Screenshots: `docs/design/screens/local/fallback/` (no-gpu at 1280x720 and 667x375 with an iPhone UA, lost at 1280x720).

**Boot robustness: what I checked**
- **Fonts.** `@font-face` CSS only, with `font-display: swap`; there are no `FontFace.load` or `document.fonts` promises in boot. A missing file falls back to the system face and cannot throw.
- **Audio unlock.** The engine's `attach` (in createGame) wraps `new AudioContext` (it becomes `unavailable` on a throw), the silent-buffer unlock and `audioSession` in try/catch. Nothing in the game calls `resume()` itself.
- **Orientation lock.** Nothing calls `screen.orientation.lock`, and D-012 forbids it (the manifest says `orientation: any`), so there is nothing that could throw.
- **Errors after `createGame`.** The engine crash card covers them (`crash: true`). An error before `createGame` leaves the boot shell up, and the still-loading hint follows.
- **Service worker, cold first visit.** `registerOffline` waits for `load`, so it never competes with boot, and it swallows a failed register. Install precaches everything with `cache: 'reload'`; a failed precache only means the next load tries again. The first load is never controlled, so it runs entirely on the network. This is covered by offline.spec ("after one load ... no network").
- **Service worker, update.** index.html is network-first with a timeout, then the cached copy. The new index's new hashed assets fall through to the network on a cache miss, so a new deploy loads correctly even under the old worker. The new worker waits until the title's Restart (skip-waiting). Saves live in localStorage, and cache cleanup never touches them.
- **Service worker gap.** I did not run an end-to-end "deploy v2 over v1" test; the update path is covered only by sw.test.ts and register.test.ts unit tests.

**Browser support research (December 2026)**
- **iOS and iPadOS 26.** Safari has WebGPU on by default. caniuse lists Safari iOS 26.0 through 27.x as supported; it was off by default in 17.4–18.x.
- **Android Chrome.** Chrome 121+ on Android 12+ with Qualcomm, ARM (Mali) or Intel GPUs. Imagination GPUs need Chrome 139+ and Android 16+. Samsung Xclipse (Exynos Galaxy) is still "TBD" on the gpuweb status page, which is why the copy says "some Galaxy phones can't run it yet".
- **Samsung Internet.** caniuse lists 24+ as supported. It is Chromium-based, so the same GPU limits as Chrome apply.
- **Firefox.** Windows has it from 141, and Apple silicon macOS from 145 (all macOS from 147). Linux is Nightly only. Android is behind a flag, with work expected in 2026. So the copy tells Android players to use Chrome or Samsung Internet.
- **Edge and Opera desktop.** Edge has it from 113, Opera from 99.
- **Sources:**
  - https://caniuse.com/webgpu
  - https://github.com/gpuweb/gpuweb/wiki/Implementation-Status
  - https://web.dev/blog/webgpu-supported-major-browsers
  - https://groups.google.com/a/mozilla.org/g/dev-platform/c/4m_SnGAGkEU/m/PdrQftcCBAAJ (Firefox macOS intent to ship)
- **Not verified.** Chrome and Firefox on iOS are WebKit underneath; I did not confirm that they expose WebGPU in iOS 26, so the copy names only Safari for iPhone.

**Real-phone playtest checklist (for the PM's message)**
1. **Browser.** iPhone or iPad: Safari on iOS 26 or newer. Android: Chrome, up to date, on Android 12 or newer. If you get a "needs WebGPU" screen, send a screenshot with your phone model; the small "Details" line is the useful part.
2. **Add to home screen.**
   - iOS: in Safari, tap Share, then Add to Home Screen, then open it from the icon.
   - Android: in Chrome, tap ⋮, then Add to home screen (or Install app).
   - Open it once while online: after that it plays offline.
3. **Landscape.** The board is built for landscape, so turn the phone sideways and keep rotation lock off. Portrait should still be playable; tell us if anything is cut off.
4. **Safe areas.** With the notch or Dynamic Island on either side, check that no button sits under it or under the home bar, and that nothing important is cut off at the rounded corners.
5. **Sound and the iPhone silent switch.** Web Audio on iPhone follows the ring/silent switch: on silent, the game is silent. Flip the switch to ring and turn the volume up. Sound starts on your first tap, not before.
6. **What to look for.**
   - Any blank or black screen, or a screen that stays on "The storm is gathering…".
   - Anything that says "Something went wrong" or "The lights went out", and what you were doing just before.
   - Stutter, a hot phone or fast battery drain (play 10 minutes).
   - Taps that miss or land on the wrong tile.
   - Text too small to read.
   - Whether Continue brings your run back after you leave the app and come back.

**Verified vs assumed**
- **Verified in headless Chromium:**
  - all three no-WebGPU paths (stubbed `navigator.gpu` undefined, `requestAdapter` returning null, `requestDevice` rejecting);
  - the iPhone UA listing iOS first at 667x375;
  - Try again reloading;
  - device loss after starting a new run → reload → title with Continue and the run save kept → a second loss shows the screen with Reload (through the dev probe);
  - the still-loading hint (with a fake clock and the build's scripts held).
- **Assumed:**
  - that a real `GPUDevice.lost` on a phone reaches `ctx.onDeviceLost`. This is the engine's documented path, and its own tests use `g.loseDevice`;
  - that the reload rebuild succeeds on real hardware;
  - every line of the iOS silent-switch behaviour, which I have not checked on a device.

**Proposed decisions**
- **PD-F1.** Keep respecting the iPhone silent switch: don't set `navigator.audioSession.type = 'playback'`. Silent means silent, and the game never stops the player's music. If the PM wants sound on silent, the engine's `AudioEngineOptions.audioSession: 'playback'` does it, but `createGame` does not expose it (see upstream ask).
- **PD-F2.** One rebuild per 5 minutes on device loss, by a full reload rather than an in-place `restoreGpu`. The engine's `loop.halt()` is final, and the scenes' own GPU resources would all need rebuilding; a reload rebuilds everything and Continue restores the run.

**Open issues**
- The engine's own device-lost screen flashes for a frame before ours replaces it; they look identical in the palette.
- A device loss before `guardDevice` is wired (during the first scene's build) gets the engine's screen and no rebuild.
- The still-loading hint never goes away while `#sw-boot` is up; that is by design.

**Upstream ask (engine)**
- `createGame` could accept `audio: { audioSession }` (it is in `AudioEngineOptions`, but not reachable from `CreateGameOptions` in 2.2.1).
- `createGame` returning null could say why (`GpuFailureReason`). We read it back from the engine screen's "Details:" text, which is brittle.

**Requests**
- None. smoke.spec's `?nogpu` test still passes: our screen keeps the `.engine-msg__card` and `__heading` classes.

**Gate (after merging main at 1c5a51e)**
- `pnpm check`: 581 unit tests pass.
- `pnpm build`: passes, and check-dist is ok (no `__swBoot` in dist).
- e2e under the lock: smoke, offline and fallback, 20 of 20. The device-loss test needed one fix after the merge (Start now opens the run map) and passes after it.
