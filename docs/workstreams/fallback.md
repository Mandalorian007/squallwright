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
