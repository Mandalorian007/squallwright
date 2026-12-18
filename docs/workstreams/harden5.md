# harden5 (polish wave 5): hardening fixes

Branch `ws/harden5`. Findings P2.2, P2.5, P2.6, P2.7, P2.8 and the offline font check.

## Log

### P2.2: long frame at the start of the Drowned turn

The 280–690 ms frame was not caused by the Drowned turn. In the perf harness, End turn was the
page's first user gesture, so the engine's audio unlock ran in that frame. On the-eye the max
frame was 385 ms. Of that, 319 ms was self time in `new AudioContext()` inside the engine's audio
unlock, and about 61 ms was `buildBuses`/`buildReverb`.

Real players make that first gesture on the title screen. `scripts/repro/perf-hand.mjs` now taps
once before measuring (set `NOPRETAP=1` to keep the old behaviour). `scripts/repro/prof-endturn.mjs`
CPU-profiles End turn (env: MAPS, PRETAP, VERBOSE, SAVE).

These numbers are max frame times at enemy-turn start, unthrottled. The host's load average was
15–22 (other lanes running), so they are noisy:

| map | before (End turn is the first gesture) | after (gesture made earlier) |
| --- | --- | --- |
| the-eye | 385 | 35, 68 |
| needles | 280–690 range (brief) | 49 |
| black-ice | (same) | 100, 99, 85; one noisy run hit 216 |
| still-pool | (same) | 161 once, then 83 |

In the profiles, the busy runs left after the change are GC (about 50 ms), the engine's input
update (about 50 ms) and overlays intents (about 14 ms). They move between runs, and none is a
long synchronous plan in game code. **No game code was changed for P2.2.** The cost that remains
is about 300 ms of native work for `AudioContext` creation on the first title tap. That is the
engine and browser, and it cannot move off the gesture without autoplay warnings.

Hint: only the first tap on each map is slow (cold JIT plus the search). Frames were 232/66/47 ms
on needles (warning at 150 ms) and 252/32/21 ms on black-ice (warning at 82 ms). On the-eye and
still-pool they stayed under 85 ms with no warning. This was left alone. The cost lands in the
tap's own response frame. Prewarming it in idle time would move a block of 50–150 ms that can't
be split into some random animating frame. The search also lives in `assist.ts`, which is off
limits for this lane. Tool: `scripts/repro/hint-time.mjs`.

### P2.5: run saves naming unknown content are discarded

`src/game/controller/save.ts`:
- adds `fitsContent(state, known)` and `KnownContent`;
- `resume(save, { known })` treats a misfit like a corrupt save: dev warning, discard, `onMiss('invalid')`, returns null.

It checks:
- the run region, finished regions, and region-plan keys and maps;
- the battle map, and that the battle region is known or is the map's own region;
- that every unit def exists and every hp is finite;
- that a player turn still has at least one wright.

`src/main.ts` passes `{ known: contentAndRules().content }`. The test is
`src/game/save-content.test.ts`, which uses the real content. A fresh run and a fresh battle
round-trip, and 9 mutations are discarded, including "atlantis". The test sits in `src/game/`
because `controller/` may not import `scenes/flow` (check-boundaries).

### P2.6: no-WebGPU screen

- `src/game/boot/copy.ts`:
  - `cleanDetail()` makes the details line say "Error:" at most once. It drops the prefix when a named `…Error` follows.
  - the `TRY` copy gives friendly per-platform steps: update iOS or switch on the Safari feature flag, update Chrome, or update the browser and check hardware acceleration.
- `src/game/boot/screens.ts`:
  - Storm Carnival look: sky gradient, navy card with ink border, gold heading eyebrow, gold lipped buttons;
  - compact sizes for landscape;
  - a reduced-motion rule.
- `tests/e2e/fallback.spec.ts` now expects the navy card (`rgb(31, 42, 68)`).

Checked in screenshots at 390×844, 844×390 and 360×780.

### P2.7: `Draw with a vertex count of 0` at boot

The cause is the engine's `PipelineWarmer`. It queues an empty `draw(0)` in scratch passes
labelled `warm`. WebKit/Metal needs that to warm its pipelines. Chromium (Dawn) warns about it
and gains nothing.

`src/game/boot/quiet-warm.ts` (`quietWarmDraws`, called in `main.ts` after the shell styles)
patches `GPUCommandEncoder.prototype.beginRenderPass` on Chromium only. On passes labelled `warm`,
it skips draws with a vertex count of 0. The patch installs once. Safari is untouched.

`scripts/repro/boot-warnings.mjs` shows no warnings on the title, the-eye and needles. Before the
fix, every boot warned. The tests are in `src/game/boot/quiet-warm.test.ts`.

### P2.8: ribbon slabs

Both slabs are the juice turn ribbon (`.sw-ribbon` in `src/render/floaters.ts`). The red one is
"The Drowned move" and the blue one is "Your turn". It is a full-width slab with its text centred
on it. While the slab enters or leaves, the part on screen is blank colour, which in landscape
crosses the left HUD.

Fixes, both in `floaters.ts` (no hud5 or teach5 files were touched):
- The sweep fades in over its first 12% and out over its last 14%, so a solid blank slab never shows.
- `body:has([data-testid="intro-card"]) .sw-ribbon { visibility: hidden }` hides the ribbon while an intro card is open.

Verified:
- a screencast of the sweep at 844×390 (`scripts/repro/ribbon-cast.mjs`) shows only one faint frame on entry, with the text on the slab while it is solid;
- the computed visibility of the ribbon toggles with the card.

### Offline: bold font

`dist/sw.js` already precaches `big-shoulders-display-latin-700-normal-*.woff2` (as well as 900,
and Instrument Sans 400 and 600). No change was needed.

## Upstream asks (engine)

- `PipelineWarmer` should skip `draw(0)` on Dawn/Chromium. Our shim is a workaround, and it
  depends on the `warm` pass label.
- `new AudioContext()` plus the bus and reverb build cost about 320 ms in the first-gesture frame.
  It is worth checking whether the reverb impulse can be built lazily or after the unlock.

## Gate

See the hand-back: `pnpm check` (1059 unit tests), `pnpm build`, and the e2e specs fallback,
run-flow and battle.
