# Code review, polish wave 5 (lane codereview)

Scope: `git diff pre-casual..main -- src` (the casual redesign, waves 1-4, about 9.3k lines). I read the rules changes in full (undo, rewind, auto-deploy, grounded/range, mire and frozen-slide switches, the upgrade offer, hearts and stars), the run flow, the battle scene's hint/undo/intro wiring, the assist (hint plan), retry, the casual save migration, daily stars and the new UI modules (hint button, intro cards, floaters, weather flash).

Each finding below has a Vitest test that proves it. The tests are committed as `it.fails`, so the suite stays green. When a fix lands, its test starts passing, `it.fails` reports that, and the fix lane flips it to `it`. Nothing in `src` outside the three test files was changed.

Proving test files:
- `src/rules/__polish5__.test.ts`
- `src/game/__polish5__.test.ts`
- `src/ui/__polish5__.test.ts`

## Findings, ranked

### 1. P1: a migrated mid-battle save loses hearts on Undo or Restart turn
- **Where:** `src/game/save-migration-casual.ts:40-49` (`migrateCasualState`)
- **What:** For an old save, the migration raises `battle.glass` and `battle.glassMax` (4/7 becomes 7/10). It leaves `battle.turnStart` alone, and that snapshot still holds `glass: 4, glassMax: 7`. Both `rewind` (Restart turn) and the new step `undo` rebuild the battle from `turnStart`. So the first Undo or Restart after loading drops the player back to 4 hearts, and after a Restart, to a max of 7 as well. When the battle ends, `settleBattle` writes `b.glass` into `run.glass`, so the loss is permanent. The build was live, so the owner's own phone may hold an old mid-battle save. That raises this from P2.
- **Fix hint:** apply the same `add` to `b.turnStart.glass` and `b.turnStart.glassMax` (when `turnStart` is not null).
- **Tests:** `codereview polish5: casual save migration > Restart turn after migrating a mid-battle save keeps the migrated hearts` (gets glassMax 7, expected 10) and `> Undo after migrating a mid-battle save keeps the migrated hearts` (gets 4, expected 7).

### 2. P2: one tap on the HUD Hint button runs the hint twice
- **Where:** `src/ui/hud.ts:915-927` (the button's own click raises `{ kind: 'hint' }`, and `battle.ts:1131` handles it with `showHint()`), plus `src/ui/hint.ts:288-296` (`bindHintButton` delegates `click` on `document.body`; `battle.ts:1488` binds it to `showHint()` too).
- **What:** The click reaches both handlers, so `showHint()` runs twice per tap. That means two `hintPlan` searches, each time-boxed at `RESCUE_BUDGET_MS = 60` ms but often longer on a phone (the scene warns above 50 ms). It also plays the `select` cue twice. The result is the same hint, but the tap is slower and the cue doubles. A comment in `hint.ts` already notes "firing twice shows the same hint", but it was not dealt with.
- **Fix hint:** keep one path. Either the scene ignores `onExtra` `hint`, or `bindHintButton` skips the HUD's own button (`.sw-ctl__hint`) and only handles its fallback.
- **Test:** `codereview polish5: the Hint button > one tap on the HUD Hint button asks for one hint` (gets 2, expected 1).

### 3. P2: `bindHintButton` leaks its fallback button when disposed before the first frame
- **Where:** `src/ui/hint.ts:298-318`
- **What:** The fallback button and its `<style>` are added in a `requestAnimationFrame` callback. `dispose()` does not cancel that frame or set a disposed flag. If the battle scene exits within one frame of entering (a quick restart, Quit, an exit chained from enter), the frame then adds a "Hint" button to `ui.layers.panels`. That button is wired to the dead scene's `showHint`, and nothing ever removes it. Today the HUD has its own Hint button, so the fallback is skipped as long as the HUD is mounted when the frame fires. The leak shows up when the HUD is gone by then (scene torn down) or never mounted a Hint button.
- **Fix hint:** add a `disposed` flag that the frame callback checks, or cancel the frame on dispose.
- **Test:** `codereview polish5: the Hint button > disposing before the first frame leaves no fallback button behind`.

### 4. P2: daily stars read from an older record disagree with stars given fresh
- **Where:** `src/game/daily/record.ts:40-46` (`starsOfResult` fallback) against `:132` (`dailyResult`)
- **What:** A fresh result scores stars from `battle.stats.housesHit`, which counts every house hit, so one house hit twice counts 2 and earns 1 star. A record saved before stars has no `stars` field, and the fallback uses `houses - housesSaved` instead, which counts damaged houses: 1, so 2 stars. `isBetter` now ranks by stars, so the same game can rank differently depending on when it was saved. This only affects pre-D-032 daily records.
- **Fix hint:** accept the approximation and say so in a comment, or store hits on the record. Damaged houses is the only thing an old record can tell you.
- **Test:** `codereview polish5: daily stars > a record without \`stars\` reads the same stars it would have been given` (gets 2, expected 1).

## Checked and found sound (no finding)

- **Step undo = the exact prior state.** `src/rules/__polish5__.test.ts > undo (D-032) fuzz` makes 30 seeded random walks over real content (auto-deployed run battles, about 200 steps each, with moves, abilities, undoMoves and end turns). After every recorded player action, it checks that `undoAction` returns the same battle as before that action (ignoring only `seq`, `lastAbilitySeq` and `moveSeq` numbering) and the same legal actions. It passes and is kept as a regression test.
- **Preview = result.** `previewAction` is `applyAction` plus a summary (`src/rules/index.ts:93`), so it is equal by construction.
- **Determinism in rules.** No `Math.random` or `Date` in `src/rules`. Auto-deploy and the upgrade offer are seeded or purely ordered. `undo` replays from the snapshot, which carries the rng streams.
- **Retry starts.** These are keyed `seed/region/battleIndex` and overwritten on every battle enter. I found no case where a stale start is offered for another battle, including after the migration renumbers `battleIndex`.
- **Region star denominators.** `r.battles` in the run map is `RegionView.battles`, which is already `def.battles + 1`, so `★ n/6` is right.
- **Intro cards.** They are created and disposed per scene. `dispose` closes the open card and its capture `keydown` listener.

## Observations (not bugs, not proven)

- **The hint depends on device speed.** `assist.ts:search` stops at a wall-clock budget (`performance.now`). A slow phone can get a different (earlier) "good enough" line than a desktop for the same state. This is by design, but hint bots and tests that assume one fixed hint could flake under CPU throttle.
- **The confetti and sting play twice on the final battle.** `battle.ts:1238` celebrates the win, then `run/flow.ts:746` celebrates the run win on the next screen. This is probably intended, but it is worth a look in the critic pass.
- **The win beat's timer is not cleared on dispose.** `flow.ts` win beat uses `setTimeout(done, WIN_BEAT_MS)`. It only deletes a data attribute, so it is harmless.
