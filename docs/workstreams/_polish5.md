# Polish wave 5: review, harden, polish before the owner's first playtest

The owner is about to play the casual build (main, live ba4a40c) for the first time on a phone. Bar: a cold first-time phone player finds it clear, smooth, good-looking and bug-free for a whole run. Nothing broken, clipped, confusing or ugly may survive this wave.

Read first: `docs/vision-casual.md`, `docs/morning-report-casual.md` (incl. Known rough edges), `docs/research/critic3-casual.md`, `docs/workstreams/_common.md`, `_refine2.md` push rules.

## Phase A: reviews (read the build, don't fix)
Each reviewer works in its own worktree off main, runs its own dev server (`NODE_ENV=development pnpm exec vite --port <port> --strictPort`), stubs the hub (`https://opulent-cat-636.convex.site/**`), never uses `?sw=real`, and writes findings to `docs/research/<lane>.md`. Every finding gets: severity (P0 broken / P1 confusing or ugly / P2 nice), viewport, steps, screenshot path under `docs/research/shots-polish5/<lane>/`, and the likely file. Commit the doc and shots on `ws/<lane>`; don't change source. Budget about 60 min.

| Lane | Port | Lens |
|---|---|---|
| critic4 | 5531 | Cold first-time player, full 7-fight run at 390×844 portrait, touch emulation. First-minute clarity, feel, every screen. Rate /10. |
| uxa11y | 5532 | Heuristic UX and accessibility sweep at 360×780, 390×844, 430×932 and 844×390: every screen and modal, text clipping/overflow, tap targets ≥44 px, contrast, focus/keyboard, reduced motion, consistency of words, visual polish (alignment, spacing, z-order). |
| harden | 5533 | Robustness: reload/resume mid-fight and mid-upgrade, back button, orientation change mid-turn, tab hide/show, rapid double/triple taps, tapping during animations and enemy turn, audio unlock/mute, corrupt or old localStorage, offline, WebGPU missing fallback, 4× CPU throttle frame times, console errors across all 19 maps and all boss rules, the "not seen live" items in the morning report. |
| codereview | — | Code-level review of `git diff pre-casual..main -- src`: correctness bugs, preview≠result, state leaks between fights, listeners not removed, timers surviving scene changes, determinism. Unit-test any suspected bug before reporting it. |

## Phase B: fix lanes
The PM triages the four reports into fix lanes with owned files. All P0s and P1s get fixed; P2s if cheap.
