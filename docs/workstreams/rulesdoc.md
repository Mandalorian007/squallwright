# rulesdoc · Branch: ws/rulesdoc · Base: main a3ff7d1 · Port: none

Follow [`_common.md`](_common.md). For this one pass the PM assigns the contract docs to this lane
and reviews the diff at merge.

## Brief

**Goal.** `docs/rules.md`, `docs/architecture.md` and `docs/situations.md` must match what main
actually does. Landed since they were written:

- D-020 to D-026;
- the region bosses (the R-12.x proposals in [`bosses.md`](bosses.md), accepted in D-026);
- the Bay final (D-024);
- the glass economy and mend;
- the View contract additions (`highlight?`, `safeInsets?`, `HudPart`, `ScreenInsets`, `tileTop`);
- offline (the `sw.ts` boundary exemption);
- the title backdrop contract.

**Step 1, Rules.** Fold the accepted R-12.x boss rules into `docs/rules.md`, in its style and
numbering. For each rule, cite the code that implements it (file:function). Where the doc and the
code disagree, trust the code, and list every disagreement in the Log as a finding, saying which side
looks wrong. Don't change code.

**Step 2, Architecture.** Update `docs/architecture.md` from the current `src/game/view.ts` and the
other contracts. Read the code; don't guess.

**Step 3, Situations.** Add the boss scenarios from `src/rules/situations/boss-fixtures.ts` to
`docs/situations.md`, in the style of its nine situations.

**Step 4, Docs index.** `docs/README.md` must link to everything current. Do not edit
`docs/DECISIONS.md`.

**Owns** (this pass only): `docs/rules.md`, `docs/architecture.md`, `docs/situations.md`,
`docs/README.md` and this file. Touch no code.

**Gate.** `pnpm check` (including `check:public`) passes. Commit on `ws/rulesdoc` only; never touch
main. Hand back a concise report that lists every doc/code disagreement found.

---

## Log

### What landed

- **rules.md**
  - Status updated: accepted (D-011), with D-019 to D-026 folded in. Citations use the form
    `file.ts:function` under `src/rules/`.
  - The region bosses are R-11.7 (overview, with a table mapping the bosses.md proposal numbers
    R-12.x.0/1/2, R-12.1x/2x/3x, which the fixtures and code comments cite) and R-11.7a to R-11.7f:
    wounded, conductive bosses, the size-2 line origin, the Dredger, the Anchor, the Choir.
  - R-11.1 has the real boss stats from `units.json`.
  - Also updated:
    - R-2.2, R-2.4, R-3.1, R-7.2, R-7.3 and R-8.1 (conductive bosses, the frost song);
    - R-9.1 Frost (no boss exception), R-6 (cause `drag`);
    - R-10.2 (event order), R-10.4 (boss win checks);
    - R-11.2 (line origin, drag, frost), R-11.3, R-11.4 (size-2, reach, chain and frost values,
      conductive bonus judged on the tile alone);
    - R-12.1, R-12.3 (win by `kind`), R-13.4 (`mendGlass`);
    - R-14.1 (2 battles, the Bay as content), R-14.3 (the final's core and page), R-14.5;
    - P-27 superseded, X-4, Q-1 and Q-7 settled, §18 intro.
  - New appendices J, K and L resolve situations 101–103.
- **architecture.md**
  - Status, module map (a11y, daily, tutorial, offline, scenes/run, title-art, dev).
  - §2 is rewritten to the eight rules `scripts/check-boundaries.mjs` actually enforces, plus the
    offline worker note.
  - C4, C6, C7 (`BOSS_SITUATIONS`), C8 and C11 updated. New C12 (title backdrop).
  - §5: the full controller API (history, isLegal, reset, options, EMPTY_STATE, save helpers, the bot)
    and the preview-cache key as built.
  - §7: the save slots.
  - New §8 (the view layers, copied from `view.ts`, with each folder's extension) and §9 (the title
    backdrop).
  - §10: the stale requests are closed.
- **situations.md**: Phase 7, region bosses: situations 101 (Dredger), 102 (Anchor) and 103 (Choir),
  each with its map, units and three lines.
- **README.md**: links every doc, every research file and every workstream.

### How it was checked

- Every rule was read off the code: `bosses.ts`, `drowned.ts`, `state.ts`, `battle.ts`,
  `almanac.ts`, `run.ts`, `types.ts`, `content/validate.ts` and `content/data/*.json`.
- The three boss situations were traced by a throwaway test that dumped each line's events. That test
  was deleted; no code changed. The appendices match those traces and the fixtures' asserted outcomes.
- `pnpm check` passes.

### Findings: doc/code disagreements

The code was taken as the truth for the docs unless noted. "Doc wrong" means the docs were fixed in
this pass.

1. **Battles per region.** rules.md R-14.1 and R-14.5 said 3 battles per region (13 battles); the
   code uses `region.battles` = 2 (D-024, 10 battles). Doc wrong; fixed.
2. **The final's core.** R-14.3 gave cores and pages to region bosses only. `run.ts:settleBattle`
   treats any `kind !== 'battle'` win the same way, so the final also adds a core, the fourth page and
   a `regionsDone` entry before the stage becomes `won`. The doc was incomplete (fixed). The unspent
   core is a harmless code oddity (code-side, cosmetic).
3. **`mendGlass` in the legal order.** R-13.4 left out `mendGlass` (between `pickUpgrade` and
   `skipUpgrade`, only when the glass is below the max). Doc wrong; fixed.
4. **Conductive bosses.** R-2.2, R-7.2 and R-7.3 said boss footprints never conduct; D-026 and
   `state.ts:conducts` let `conductive` bosses conduct as their tile does. Doc stale; fixed.
5. **The telegraph AI (R-11.4).**
   - Size-2 units never move (`destinations`: `size !== 1`), not only move-0 ones.
   - The +2 conduct bonus covers conductive bosses as well as the Siphon, and judges the tile alone
     (`tileConducts`), not R-2.2's unit-aware test.
   - The flood reach is per unit (`reach`).
   - The chain and frost values were missing.
   Doc stale or incomplete; fixed.
6. **Spawn-mark event order.** R-10.2 placed `spawnMarked` in the telegraph step. The code emits it
   after the card is drawn but before `step almanac` (`battle.ts:beginTurn`). R-11.3a was right in
   substance; the R-10.2 wording was imprecise. Fixed.
7. **Provisional boss stats.** The R-11.1 and R-11.7 provisional numbers were all superseded. For
   example, the Dredger was 6 HP move 2 with a line of 3; it is now 5 HP move 3 with a line of 4,
   conductive. P-27, Q-1, Q-7 and X-4 were stale. Doc wrong; fixed.
8. **Boss win test.** R-12.3 tied boss wins to `turnLimit = 0` and "kill every boss unit".
   `state.ts:checkBossWin` tests `map.kind !== 'battle'` and "no boss Drowned left". The outcome is
   the same for shipped content. Doc imprecise; fixed.
9. **The weather Frost card freezes bosses' water (behaviour to confirm).** The Choir's frost song
   spares water under a boss (`bosses.ts:frostSong`), but the Frost card (`almanac.ts`) has no boss
   exception, so it can ice a singer's pool and freeze the singer. Nothing in bosses.md or D-026
   speaks to it. The doc now states what the code does (R-9.1, R-11.7f). The PM should confirm it is
   intended.
10. **The `sw.ts` boundary exemption.** D-025 says the worker's same-origin `fetch` is "exempt from
    the boundary check by name". `scripts/check-boundaries.mjs` has no named exemption. `sw.ts`
    passes only because it destructures `const { fetch: fromNetwork } = scope;`, which rule 6's
    pattern misses. The decision text and the script disagree; the script looks wrong (fragile). See
    Requests.
11. **The camera interface name.** D-021 calls the camera interface `BoardCamera`; `view.ts` names it
    `BoardCameraControl`. Naming drift in the decision text only. architecture.md uses the code's
    name.
12. **`retainedCore()` still exists.** D-021 says fx's `retainedCore()` workaround "can then go". It
    is still exported from `src/fx/index.ts` and used by the fx dev stand-in. Minor, code-side.
13. **Stale `types.ts` comments** (PM-owned, not edited):
    - `Unit.size` says "1, or 2 for the Maelstrom/Engine" (the Anchor is size 2 too).
    - `Unit.order` says "within the non-boss group" (bosses are ordered too).
    - `RunState.battleIndex` says "regular battles 0..2, boss 3" (now 0..1, boss 2).
    - `RegionDef.battles` says "(3; 0 for the Bay)" (now 2).
14. **Fixture 101's intent length** is 3, while the Dredger's content line is 4. On the 6×6 board
    the tiles are the same (the fourth is off the board), so the outcomes don't change. Fixture nit.
15. **architecture.md was stale in several places.** C7 didn't name `boss-fixtures.ts`. C10 left out
    `history`, `isLegal`, `reset`, `ControllerOptions`, `EMPTY_STATE` and the save helpers. The cache
    key is `${seq}|action` checked against the state's identity, not identity plus action. §2 listed
    five rules where the script has eight. The §8 requests had already landed. Doc wrong; fixed.
16. **The title backdrop isn't mounted on the title.** D-025 says the title scene passes update and
    render through to `mountTitleBackdrop`. On main, only the dev route (`src/scenes/dev/title-art.ts`)
    mounts it; `src/scenes/title.ts` doesn't. Either the wiring is still to come or it was dropped.
    Code-side; noted in architecture.md §9.

### Requests

- **PM / offline:** add the named `sw.ts` exemption to `scripts/check-boundaries.mjs` rule 6, as
  D-025 says, so the worker doesn't depend on the destructuring trick (finding 10).
- **PM:** fix the four stale `types.ts` comments (finding 13).
- **PM:** confirm the Frost card freezing a singer's pool is intended (finding 9). If not, give the
  card the same boss exception as the song (rules-core).
- **PM:** D-021's `BoardCamera` should read `BoardCameraControl` (finding 11), if you touch it again.
- **title-art / integrate:** wire `mountTitleBackdrop` into `src/scenes/title.ts`, or record that it
  stays dev-only (finding 16).
