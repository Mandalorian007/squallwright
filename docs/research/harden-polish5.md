# Harden pass, polish wave 5

Lane: harden, branch `ws/harden`, base `fac2ce4`. This was a black-box pass in Playwright Chromium (WebGPU on Metal) at 390x844 touch with DPR 2, plus 844x390 for rotation. It ran against the dev server on port 5533 with the hub stubbed. `?sw=real` was never used and no source was changed.

Repro scripts are in `scripts/repro/` and share `lib.mjs`. Run any one with `node scripts/repro/<name>.mjs` while the dev server is up. Shots are in `docs/research/shots-polish5/harden/`. The scripts write PNGs; these were converted to 900 px JPEGs before commit, so the shot names below end in `.jpg`.

Severity: **P0** broken, **P1** bad, **P2** minor.

## Summary

| # | Sev | Finding |
|---|-----|---------|
| 1 | P1 | A double or triple tap on End turn skips the whole Drowned turn |
| 2 | P2 | Intro timing: the beetle card comes one battle late, and there are two cards on one turn (mill-dam) |
| 3 | P2 | Perf: one long frame (280-690 ms) when the Drowned turn starts; hint solver takes 64-137 ms |
| 4 | P2 | The weather chip wraps to 3 lines ("On / stripes") once the turn label is shown |
| 5 | P2 | Browser Back leaves the game with no prompt |
| 6 | P2 | An old or wrong-shape run save is dropped silently; a save with bad meaning is not checked |
| 7 | P2 | WebGPU-missing screen: the details line says "Error:" twice and the style is off-brand |
| 8 | P2 | A WebGPU warning on every boot: `Draw with a vertex count of 0` on the "warm" pass |
| 9 | P2 | Landscape: the turn ribbon briefly sweeps a red slab across the left HUD; a blue slab shows behind the first intro card |
| 10 | P2 | Reload mid-fight goes to the title (Continue), not straight back to the fight |
| 11 | P2 | Cold run via Hint→Confirm wins the whole game with 3 hearts lost. This is a balance signal, not a bug |

Everything else passed. See "What held up" at the end.

---

## 1. P1: A double or triple tap on End turn skips the Drowned turn

While the Drowned turn plays, the End turn button turns into **SKIP**. A player who double-taps End turn, or triple-taps through the Confirm step, lands the extra tap on SKIP about 150 ms later. The whole enemy turn then snaps to its end. In the test, playback dropped from 3951 ms to 966 ms (battle history seconds 4.03 → 0.27). Houses get hit and hearts go down, but the player never sees the attacks that caused it. On a phone, an impatient double tap is the most likely input there is.

- Repro: `node scripts/repro/endturn-skip.mjs`
- Manual repro: start a run, make one move, tap End turn → Confirm, then tap the same spot again within about 200 ms.
- Evidence: `30-endturn-third-tap-skips.jpg` and `25-endturn-triple.jpg`
- Likely file: `src/ui/hud.ts` `onEnd()`, where `if (busy) emit({kind:'skip'})` runs; it is handled in `src/scenes/battle.ts` onIntent as `kind === 'skip'` → `queue.skip()`.
- Suggested fix, either one:
  - ignore skip for the first ~600 ms after the turn is committed
  - require a fresh pointerdown that started after the label changed to SKIP

## 2. P2: Intro card timing (from the "not seen live" list)

These timings come from a full cold run with intros unseen (`cold-run.mjs`; log excerpt below).

| t (s) | map, turn | card |
|------|-----------|------|
| 17.6 | millrace T2 | NEW WEATHER Rain (rain was already on during T1) |
| 34.8 | millrace T3 | NEW WEATHER Frost |
| 50.5 | mill-dam T1 | BOSS The Dredger |
| 52.0 | mill-dam T1 | NEW WEATHER Wind, 1.5 s after the Dredger card closed, **same turn** |
| 66.4 | mill-dam T2 | NEW DROWNED Brine beetle (beetles were already on the board in millrace) |
| 236.0 / 250.1 / 261.1 | the-eye T1/T2/T3 | Maelstrom → Squall → Engine |

- **The beetle card comes one battle late.** The tutorial battle holds cards until its cues finish, by design: `checkIntros` in `src/scenes/battle.ts`. As a result the beetle card lands in fight 2. The comment there says critic2's "beetle card came one battle late" was fixed. In this run it was not, because the run won millrace before the cues freed the card.
- **Two cards on one turn.** On mill-dam T1 the Dredger and Wind cards both showed. That breaks "one card per player turn" in `intros.check`. The second card appeared as soon as the first was dismissed, so the player gets two reading stops back to back before acting.
- Rain is introduced on T2 even though it was active on T1. The tutorial holds it back. That is acceptable, but the forecast chip showed rain a turn before the card explained it.
- **Step 2 waiting for an intro card.** It never sat under a card in the cold run. The Hint→Confirm loop kept working on every turn that had a card. `stepTwo()` polls `intros.open()`, so this looks correct.
- Evidence: `81-intro-1.jpg` … `81-intro-13.jpg`. `81-intro-1` also shows item 9's blue slab behind the card.

## 3. P2: Frame times

The host was under heavy load: other lanes were running, and the load average was about 21. Treat the absolute 4x numbers as noisy.

The scripts are `perf4x.mjs` (bot-played, 12 s rAF sample plus the engine perf probe) and `perf-hand.mjs` (no bot: 4 s idle, then End turn with the Drowned turn measured).

Hand mode (`perf-hand.mjs`), frame-interval ms:

| map | x1 idle p50/p95 | x1 enemy turn p95 / max | x4 idle p50/p95 | x4 enemy turn p50/p95/max |
|---|---|---|---|---|
| the-eye | 16.7 / 19.4 | 19.7 / **688** | 16.8–17.6 / 34–67 | 16.7 / 35–82 / 584 |
| still-pool | 16.7 / 46 | 28.7 / 143 | 17.8 / 66 | 50 / 282 / 1134 |
| needles | 16.7 / 20 | 18.7 / 281 | 29–102 / 96–416 (varied run to run) | 17–82 / 68–368 / 448–700 |
| black-ice | 16.7 / 34 | 28.7 / 317 | 50 / 200 | 25 / 83 / 251 |

Bot mode, engine probe p95 (ms):

| map | x1 update | x1 render | x1 GPU | x4 update | x4 render | x4 GPU |
|---|---|---|---|---|---|---|
| the-eye | 8.4 | 5.3 | 2.3 | 28 | 25 | 3.2 |
| still-pool | 8.5 | 8.5 | 2.1 | 46 | 44 | 3.1 |
| needles | 12.9 | 9.1 | 3.1 | 68 | 55 | 3.0 |

Findings:

- **CPU-bound, not GPU-bound.** GPU time stays at about 3 ms under throttle; update and render CPU time scale with the throttle.
- **There is a single long frame when End turn starts the Drowned turn, even unthrottled**: max 281–688 ms at x1, across maps. This is most likely the Drowned turn being planned or simulated synchronously on commit. On a mid-range phone it will show as a hitch at the moment the player commits.
  - Likely files: `src/scenes/battle.ts` end-turn path and the `src/rules` enemy-phase resolve.
  - Suggestion: profile with `perf-hand.mjs` and the DevTools Performance panel; consider splitting the resolve and the playback build across frames.
- The dev warning `[sw:hint] suggestion took 64–137 ms` appears on most Hint taps. That is another main-thread spike, of the same kind as the one above.
- Shots: `70-perf1x-*.jpg`, `70-perf4x-*.jpg`

## 4. P2: The weather chip wraps

Once the HUD shows "Turn N of 5", the weather chip squeezes its state line to "On / stripes" on two lines, three lines including the kind. It reads as broken text at 390 px.

- Evidence: `26-taps-during-enemy.jpg`, `30-endturn-third-tap-skips.jpg`, `97-offline-after-fight.jpg` (top bar), `47-portrait-after-rotate-armed.jpg`
- Likely file: the HUD top-bar CSS in `src/ui/hud.ts` and its stylesheet. Use `white-space: nowrap` on the state line, or let the turn label shrink first.
- Related: during the Drowned playback the HUD "Turn N of 5" lags the state by a turn.

## 5. P2: Browser Back leaves the game

History holds only the page entry (length 2 after boot), so Back on Android or a swipe-back on iOS exits to the previous site in the middle of a fight. The run is saved, so nothing is lost, but there is no `popstate` guard and no "leave?" prompt. Forward reloads to the title (Continue).

- Repro: `resume.mjs`, the back/forward section
- Likely file: `src/main.ts` / `src/game/routes.ts`. Optional fix: push one guard state on battle entry and turn Back into Pause.

## 6. P2: The save loader

- An old `version` envelope, or a run save with the wrong shape, is discarded and logged with a dev warning. The player sees a fresh title and no notice that their run is gone.
  - Repro: `corrupt.mjs`, cases `oldPayload` and `wrongShape`
  - Shots: `50-corrupt-run-*.jpg`
- A save that has the right shape but bad meaning is not checked:
  - an unknown region id shows "Continue · atlantis, battle 1"
  - `unknownMap` and `unitsGone` still open a battle; `unitsGone` shows a hero as "Down" with "Houses safe"
  - These are synthetic. They only matter after a content rename between versions, which is a realistic case after a content patch.
  - Shots: `51-semantic-*.jpg`
  - Likely file: `src/game/controller/save.ts`. Check region and map ids against the content when loading, and drop the save with a short toast if they don't match.
- All 80 junk-value cases (10 slots × 8 bad values: `null`, `"garbage"`, `{}`, numbers, huge strings, wrong `v`, and so on) booted to the title, and Start reached a battle with **no console errors**.

## 7. P2: The WebGPU-missing screen

All three modes show a friendly "Squallwright needs WebGPU" screen with Try again and Copy link at both orientations, with no console errors. The three modes are: no `navigator.gpu`, a null adapter, and `requestDevice` throwing.

Two problems:

- The details line repeats the prefix: `Details: Error: OperationError: …`
- The screen uses a different visual style from the game, and it highlights "Computer" even with a mobile UA.

Repro: `nogpu.mjs`. Shots: `60-nogpu-*.jpg`.

## 8. P2: A console warning on every boot

`Calling [RenderPassEncoder "warm"].Draw with a vertex count of 0 is unusual.` appears once per boot on every map. It is harmless, but it is the only console noise in the whole sweep, and it will hide real warnings. The likely source is the renderer warm-up pass in the Thunderclap engine renderer. Skip the draw when the count is 0.

## 9. P2: Ribbon slabs

- In landscape, the turn ribbon sweeps a solid red slab across the left HUD for a few frames. Fresh and rotated starts look the same.
  - Repro: `ribbon-burst.mjs`
  - Shots: `49-ribbon-*.jpg`, `44-landscape-resumed-mid-enemy.jpg`
- `81-intro-1.jpg` has a blue slab on the right edge behind the intro card, and the tutorial line is partly covered.
- Both are transient, but they look like glitches in a still frame.

## 10. P2: Reload goes to the title

Reloading mid-fight, mid-enemy-turn or on the reward screen restores exactly, but always through the title's "Continue · The Reedwater, battle 1 of 2". That costs one extra tap, and the player briefly wonders whether they lost progress. This is a design choice; it is noted here only.

## 11. P2: Balance signal

`cold-run.mjs` played a fresh run by tapping Hint → Confirm on every hero, then End turn.

- It won all 7 battles: 18/21 stars, 3 hearts lost, 0 heroes down, 284 s of wall time with intros shown.
- The Hint plan alone clears the game. This matters for the "too easy?" question in the morning report.
- Evidence: `80-cold-01…27-*.jpg`, `84-run-end-won.jpg`

---

## Not seen live before: now seen

- **The end-of-run celebration works.**
  - The cold run reached "THE RUN IS WON / YOU BROKE THE ENGINE!" with a stars tally, per-battle stars, stats, and confetti rising from the bottom (`84-run-end-won.jpg`, `90-celebrate-390x844-*.jpg`).
  - In landscape it fits on one screen; the hero portraits and the star row are dropped there (`90-celebrate-844x390-*.jpg`).
  - Reloading on the run-end screen returns to a clean title (Start / Daily / How to play), and the finished run is cleared (`85-after-reload-on-run-end.jpg`).
  - Minor: in portrait the confetti mostly falls in the empty lower third, under the content, so it is easy to miss.
- **Weather card timing and step 2 waiting for a card:** see item 2.

## What held up (pass)

- **Resume.**
  - Reload mid-turn restores the exact state: the move is kept and Undo is still enabled.
  - Reload mid-enemy-turn resumes deterministically, matching a control restored from the same snapshot.
  - Reload on the reward screen goes to the title, Continue, then the reward screen.
  - Script: `resume.mjs`. Shots: 10–14, 82–83.
- **visibilitychange / pagehide.** Hiding the page mid-playback pauses the battle and opens Paused; Resume finishes playback in about 3.6 s with no stall (`lifecycle.mjs`, shots 40–42).
- **Rotation** mid-enemy-turn while paused, and while an ability is armed: the layout reflows, the selection is kept, and tile taps still map correctly (shots 43–48).
- **Spam** (`spam.mjs`, shots 20–29):
  - Hint ×10 and a triple tap on a hero card are fine.
  - A triple-tapped move tile moves once.
  - Undo ×12 returns exactly to the start; Restart ×6 is idempotent.
  - Taps during the enemy turn are ignored, apart from the SKIP case in item 1.
  - No rules or view mismatches.
- **Audio.** Audio stays locked until the first gesture, and Mute persists across reload: the `audio` slot `master.muted` and the button label both survive.
- **"New run" with a saved run** asks first ("Keep my run" / "Start over") (`95`, `96`).
- **Offline after load.**
  - A whole fight played offline with no errors apart from one dev-only lazy font fetch: `big-shoulders-display-latin-700-normal.woff2`, `ERR_INTERNET_DISCONNECTED`, requested on first battle.
  - Production offline is covered by `tests/e2e/offline.spec.ts`. Worth confirming the 700 weight is in the service-worker precache.
  - Script: `newrun-offline.mjs`. Shot: `97`.
- **All 19 maps plus sandbox** were bot-played (skip mode): all won, 0 mismatches, 0 console errors apart from item 8 (`maps-sweep.mjs`, `maps-*.jpg`).
- **Boss maps and the hard maps** at full playback speed with intros unseen: the-eye (Maelstrom → Engine), mill-dam (Dredger), still-pool (Choir), blowhole (Anchor), black-ice, needles. All were clean (`maps-full.mjs`, `mapsfull-*.jpg`).

## Script index

| script | covers |
|---|---|
| `lib.mjs` | launch, context (390x844 touch, hub stub, intros seen or unseen), `endTurn`, `battle()` probe helper |
| `endturn-skip.mjs` | P1 #1 |
| `resume.mjs` | reload mid-turn and mid-enemy-turn vs control, back/forward |
| `spam.mjs` | Hint / tap / Undo / Restart / End turn spam, taps during the enemy turn, pause |
| `lifecycle.mjs` | visibilitychange and pagehide, pause plus rotate, armed plus rotate, mute persistence |
| `ribbon-burst.mjs` | landscape ribbon frames |
| `corrupt.mjs` | 80 junk cases plus semantic run-save mutations |
| `nogpu.mjs` | 3 no-WebGPU modes × 2 orientations |
| `maps-sweep.mjs`, `maps-full.mjs` | console sweep over all maps and boss rules |
| `perf4x.mjs` (`RATE=`, `MAPS=`), `perf-hand.mjs` | frame times under CPU throttle |
| `cold-run.mjs` | full fresh run, intro timing log, reload on reward and on run end |
| `celebrate.mjs` | end-of-run screen at both orientations |
| `newrun-offline.mjs` | New-run confirm, offline after load |
| `explore.mjs`, `flow.mjs` | early exploration (title → battle flow) |
