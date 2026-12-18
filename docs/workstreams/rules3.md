# rules3: contract-docs pass

You are the rules3 lane of Squallwright.

**Setup**
- Worktree: `.claude/worktrees/rules3`, branch ws/rules3. It was cut from ws/bosstune (main plus bosstune, about to merge).
- Read CLAUDE.md, docs/workstreams/_common.md and every doc it lists.
- Save this brief as the top of docs/workstreams/rules3.md, with your Log below it.

**Authority.** The PM delegates this contract-docs pass to you explicitly: you may edit docs/rules.md and docs/architecture.md, and you may fix only the comments in src/rules/types.ts. You may not change DECISIONS.md. Propose any decision text in your report instead.

**Goal: make the contracts tell the truth about the code as it now is.**
1. Fold the bosstune spec (R-12.20–26 in docs/workstreams/bosstune.md) into docs/rules.md:
   - the Anchor's both-ways chain, drag and bite, the wounded drag of 3, and that it can't be frozen;
   - the chasm fall;
   - `spawnCycle` and `spawnCap`.
   Number the rules consistently with what is already there.
2. Check docs/rules.md section by section against src/rules/. Cover the Dredger, Anchor and Choir; the drag cause; frost on flood; conductive; the run stages, reward, upgrade and core; the daily squall; and the save shape.
   - Wherever the doc and the code disagree, decide which one is the intended behaviour, using the DECISIONS, situations.md and the tests.
   - If the code is right, fix the doc. If the code looks wrong, don't change it: list it for the PM with a repro.
3. Make docs/architecture.md match the code:
   - the module map;
   - the scenes (title backdrop contract, region map);
   - the overlays and highlight layer;
   - the offline service worker and its boundary exemption;
   - check-dist and smoke:live.
4. Clear the open rulesdoc items:
   - fixture 101's Dredger length 3 against content 4: fix whichever is wrong, and if it's the fixture, update its test;
   - `retainedCore` still exported from src/fx: report it, don't edit fx;
   - the note about renaming BoardCamera.

**Gate**
- Run `pnpm check` and `pnpm build`.
- Commit on ws/rules3 only. Run `git merge main` before you hand back.

**Hand back:** a concise report covering what changed in the docs, code divergences with their repros, and the proposed DECISIONS text.

---

## Log

### What landed

- **`docs/rules.md`**
  - The bosstune spec is folded in. R-12.20 to R-12.25 became the rewritten **R-11.7e** (the Anchor:
    16 HP, can't be frozen, chain thrown both ways, bite 1 then drag 2, wounded drag 3, order of the
    two ends, AI value). The R-11.3 amendment became **R-11.3b** (`spawnCycle`, `spawnCap`). R-12.26
    (the blowhole map) is content; R-11.7e's last paragraph names its layout. The mapping table under
    R-11.7 carries the bosstune numbers.
  - Stale spots fixed against the code: R-3.1 and R-4.4 (the Anchor isn't freezable), R-8.1 (drag;
    `canFreeze`), R-11.1 (the Anchor's row), R-11.2 and R-11.4 (the two-way line and its two AI
    options), R-11.3 (when nothing is placed), R-14.3 (a skipped core is kept), R-14.4 (rewritten as
    the stage list: the `upgrade` stage stays while a core can be spent; the Bay is chosen with
    `chooseRegion`), R-14.6 (the Daily Squall is one battle built in `src/game/daily`, not a run).
  - Appendix J (Dredger line is 4), K (102 rewritten to the fixture: 10 of 16 HP, both ways, bite)
    and a new M (104, "Both ways at once"). §18 and the appendix intro count four boss scenarios.
- **`docs/architecture.md`**
  - Module map brought up to date (new files, `scripts/`, four boss fixtures).
  - §2: rule 6 catches `fetch` in every form; the offline worker's exemption is `NETWORK_EXEMPT`.
  - §7: optional fields need no version bump; `looksLikeState`; the daily record.
  - §8: the board overlays and the tutorial highlight; the `BoardCameraControl` name settled.
  - New §9 the scenes (title, run scene and its region map, battle, `data-scene`), §11 offline,
    §12 the build and release checks (`check`, `build`, `check:dist`, `gate`, `smoke:live`).
    The title backdrop is now §10 and Requests §13.
- **`src/rules/types.ts`**: comments only (R-12.x → R-11.7x and R-11.3b, `freezable`, `seq`,
  `pages`, `deploy`).
- **Fixture 101**: the fixture was wrong, the content (a line of 4) is right. Now `length: 4`. On
  its 6×6 board the fourth tile is off the edge, so no expected event changed. `bosses.test.ts`
  gained one test: every boss fixture's line intent matches its unit's content attack.

### How to see it

`pnpm exec vitest run src/rules/situations` (68 tests). Read rules.md R-11.3b, R-11.7e, R-14.4,
R-14.6, appendices J, K, M; architecture.md §1, §2, §8, §9, §11, §12.

### Contracts

Edited under the brief's delegation: `docs/rules.md`, `docs/architecture.md`, comments in
`src/rules/types.ts`. No type, signature or rule changed. `docs/DECISIONS.md` untouched.

### Verified and assumed

- Verified by reading the code and tests: every rules.md section named in the brief against
  `src/rules/` (Dredger, Anchor, Choir, the drag cause, frost on flood, conductive, run stages,
  reward, upgrade, core, the daily, the save shape). Appendices K and M follow the fixtures line by
  line, and the fixtures pass.
- Verified by reading only (not run): `scripts/smoke-live.mjs` (it needs the live site).
- No rule in `src/rules/` was found to be wrong.

### Proposed decisions

1. **D-021, a note:** the camera interface is `BoardCameraControl` in `src/game/view.ts`; the name
   `BoardCamera` in D-021's text is the old one. No rename.
2. **D-026 "Boss tuning", an addition:** the chain bites for 1 before the drag (R-12.22), the Anchor
   has 16 HP, a wounded Anchor drags 3, and the spec is now rules.md R-11.7e and R-11.3b
   (appendices K and M; fixture 104). Drop "to be folded into docs/rules.md at the next rules pass".
3. **D-014, a note:** the Daily Squall is one battle built by `src/game/daily/setup.ts`
   (rules.md R-14.6). `newRun({ mode: 'daily' })` is accepted by the rules but unused by the game;
   keep it or drop it in a later rules pass.
4. **D-026 "Flashes", a question:** the title backdrop keeps its own governor at a 0.34 s gap
   (`src/scenes/title-art/flash.ts`), while the battle's is 0.5 s because 0.34 s "still let local
   brightness reach 4 per second". Either the title moves to 0.5 s or the decision says why it may
   differ.

### Open issues

- The board doesn't yet tell the truth about the bosses on this branch: `src/render/overlays.ts`
  draws only `dir`'s end of a two-way chain, as all `length` tiles, and the frost song as a flood.
  board3 carries both. `src/game/tutorial/cues.ts:intentTiles` has the same one-way line. The words
  are right since hud4 merged (`src/ui/words.ts:chainOutcomes`). Repro: open the blowhole boss and
  compare the telegraph with `forecast()`.
- **PM rulings folded in after the first hand-back note** (coordinator message):
  - The song-frozen wright (R-11.7f, R-8.2) is written as the ruling. The code on this branch
    still thaws every frozen unit at round end (`battle.ts:endTurn`), so the song's freeze lasts
    no player turn. Repro: `bosses.test.ts`-style battle, singer with
    `{ kind: 'flood', x, y, frost: true }`, a wright on water in the 2×2, `endTurn`: the events
    hold `freeze` and then `thaw` (cause `roundEnd`) for that wright in the same action. The
    review lane closes it. The ruling says "thaws at the end of that turn"; rules.md repeats those
    words, and the review lane's code decides whether that is the end of the player phase or that
    round's end.
  - "The chain flies over terrain" is in R-11.7e and matches `bosses.ts:chainCatch`.
  - The `attack` event of a two-way chain lists both lanes (R-11.7e), matching
    `drowned.ts:attackUnit`.
  - "A run's save slot empties as soon as the run is won or lost" is in architecture §7. One gap
    against the words "as soon as": the battle's last action writes the finished run to the slot,
    and it is discarded only when the run scene opens on it (`src/main.ts:toRun`). Close the tab
    on the battle's result panel and the slot still holds the finished run; the next Continue
    opens the end screen and empties it then. Fixing it means the battle scene (or the controller)
    discarding on `runOver`; not a docs change.
- `retainedCore` is still exported from `src/fx/index.ts` (line 65), used there and by
  `src/fx/dev/standin.ts`. `RenderLayer.core` replaced it (D-021). Not edited.

### Requests

- **content:** `src/content/data/maps/reedwater/mill-dam.json` `teaches` says "digs a line of
  three"; the Dredger digs 4 (5 wounded).
- **PM, `docs/situations.md`:** 101 says `l:(S,3,1)` (it is 4); 102 still describes the old Anchor
  (12/12 HP, `l:(W,4,0)`, no bite, one way); the intro says "fixtures 101–103" and 104 is missing.
  Appendices J, K and M in rules.md have the current text.
- **PM, `docs/README.md`:** the architecture row says "C1–C11"; it is C1–C12.
- **tutorial:** `intentTiles` should use the rules' own tiles for a `both` line.
- **bosses or bosstune:** the fixtures' `appendix` strings still say "R-12.x"; R-11.7d/e/f now.

### Follow-up (PM-authorized)

- `docs/situations.md`: 101 (line of 4), 102 (the two-way Anchor at 10/16 HP, with the bite) and
  the intro now match rules.md appendices J and K; 104 added from appendix M.
- `docs/README.md`: C1–C12, four boss situations.
- `boss-fixtures.ts`: `appendix` strings point to R-11.7d, R-11.7e, R-11.7f.
- Title flash: `src/scenes/title-art/flash.ts` takes `FLASH_GAP` from `src/fx/flash.ts` (0.5 s,
  D-026) instead of its own 0.34 s. It keeps its own small governor: the battle's `Flash` extends a
  running flash inside the gap, where the title's drops the trigger, and the backdrop reads
  `onsets` and `sinceOnset`. The quick second strike moved from 0.5–0.85 s to 0.6–0.85 s so it
  never lands on the gap's edge and gets dropped. Tests now assert at most two onsets a second
  and that the two gaps are the same number. architecture §10 says so.
- Not checked: the title on screen. `tests/e2e/a11y.spec.ts` line 427 has a comment that still
  says 0.34 s (not mine to edit).

## Log (refine3)

### What landed

- **Hint cost (#4).** `HintPlan.cost?: {unit, damage}[]` (`src/game/controller/assist.ts`), on every
  `step` plan, empty when free. It is the health each wright loses to the step (and its follow-up)
  plus the coming Drowned turn, less what that turn takes if the turn ended now, capped at the
  wright's health. The plan now weighs wright health like a house (`HURT_WEIGHT` 1 a point,
  `WRIGHT_DOWN` 2 more), and a costly suggestion gives way to a line that saves as many houses at a
  lower net cost. A step that only hurts a wright is never offered. Rules in rules.md R-0.12.
  - Measured with a hint-only bot (`BALANCE_BOT=./scripts/balance-hint-bot.ts node scripts/balance.ts 30 --bot=strong --battles`).
    Before: 5128 steps, 175 cost wright health (263 HP), **0 stated**. After: 4869 steps, 117 costly (167 HP), all stated
    (112 on the step itself, plus 61 moves whose planned follow-up makes them free). Silent: 0.
  - A test in `assist.test.ts` checks the stated cost against previews and forecasts on 5 maps.
  - Change in behaviour: a step that only hurts a Drowned (a boss you can't stop from hitting a
    house) is now `step`, not `helpless`. Before, a hint-only player on the-eye stopped attacking:
    63% wins, mean 11.2 turns. Now it wins 100% at 4.4 turns.
- **Boss length (#5).** Dredger 12 HP (was 5), Choir singer 7 HP (was 8). `scripts/balance.ts`
  has a new "Boss length" table (turn each win ended on, share in 3-5). Novice bot, 100 seeds:

  | Boss | Before mean / in 3-5 | After mean / in 3-5 |
  |---|---|---|
  | mill-dam (Dredger) | 2.1 / 10% (90% under 3) | 3.5 / 99% |
  | blowhole (Anchor) | 3.4 / 100% | 3.4 / 100% |
  | still-pool (Choir) | 3.9 / 91% | 3.8 / 95% |
  | the-eye (final) | 4.1 / 93% | 4.1 / 93% |

  The Dredger sweep was 8 HP 52%, 10 HP 76%, 11 HP 93%, 12 HP 99%. A singer at 6 HP runs too short.
  Full runs on the real route: novice 98% (98% before), casual 93% (94%), strong 99%.
- **Upgrade offer (#9).** `offeredUpgrades(content, run)` and `UPGRADE_OFFER = 3` (`run.ts`, rules.md
  R-0.13). Three upgrades are drawn by seed and the number of bosses beaten, owned ones dropped.
  Only those three are legal picks, and `pickUpgrade` throws 'not on offer' for any other. The
  hearts card (+2) is always the fourth choice; at full hearts it shows disabled ("Your hearts are
  full", tagged Full). "Keep the core for later" is a small link (testid `run-skip` kept). In
  landscape the shop is one row of three cards plus hearts. `src/rules/offer.test.ts`: 5 tests.
  Screenshots at 390×844: hurt and full hearts (looked at by hand).

### Hooks touched outside my files

- `src/ui/words.test.ts` (hud3): the singer's health now comes from content, not a hardcoded '8 / 8'.
- `src/scenes/run/flow.ts`, `view.ts`, `view.test.ts`, `styles.ts`: the offer and the hearts card.
- e2e `run-flow`, `runwire`, `buttons`: pick the first upgrade card on offer instead of `run-pick-arc`.

### Requests

- **hud3:** `src/ui/hint.ts` has its own copy of `HintPlan` with no `cost`. Read
  `plan.cost` (wright id plus damage) and show it ("Wren takes 1"), or import the type from assist.ts.
- **Open:** the-eye still runs past 5 turns in 7% of novice wins (max 10). These are stalls, not
  health: Engine at 5 HP and Maelstrom at 7 HP did not shorten the tail, so the-eye is unchanged.
