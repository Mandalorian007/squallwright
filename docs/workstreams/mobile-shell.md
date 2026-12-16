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
