# qa

You are the qa lane of Squallwright, a phone-first iso weather-tactics game, Into the Breach-like, on WebGPU.

**Setup**
- Worktree: .claude/worktrees/qa (branch ws/qa, off origin/main).
- Dev port: 5448. Start it with `NODE_ENV=development pnpm exec vite --port 5448 --strictPort`, and stop it by its PID when you're done.
- Read: CLAUDE.md, docs/workstreams/_common.md, docs/design.md, docs/rules.md (the region bosses, R-11.7), and `git show ws/critic2:docs/workstreams/critic2.md` (what's already been covered).
- Put this brief at the top of docs/workstreams/qa.md, with your Log below it.

**Gap.** The critic hand-played Reedwater and part of Gale Cliffs. It did NOT hand-play:
- a Rime Fens battle;
- the Anchor (blowhole) or the Choir (still-pool) boss fights. It only watched them, because `?scene=maps` always runs the bot;
- the Drowned Bay final, the-eye: the Maelstrom, then the Engine.

**Goals**
1. **Add a dev-only `&hand=1` switch** to the `?scene=maps` dev route so a human or Playwright can play any map by hand. It must stay inert in production (import.meta.env.DEV); check-dist enforces this.
2. **Hand-play each of these to the end** in headed Playwright Chrome with WebGPU, at 844×390 touch, driving real taps:
   - one Rime Fens battle;
   - blowhole (the Anchor);
   - still-pool (the Choir);
   - the-eye.

   On every enemy phase, compare what the board and the words promised against what happened. The game exposes `mismatches()` in dev via `window.__sw`; check that it stays empty, and also compare by eye.

   Log:
   - **P0:** any preview or result mismatch, a crash, a soft-lock, or a stuck turn;
   - **P1:** confusion and readability problems;
   - **P2:** polish.

   Take screenshots into docs/design/screens/local/qa/ (git-ignored).
3. **Write minimal failing tests for any P0 you find,** then fix them if the fix sits in game or scene code, not rules or render. For rules or render P0s, write the repro and report it; don't fix it.
4. **Check the end-of-run screens** after a hand win of the-eye and after a loss.

**Note.** Other lanes are mid-flight on main:
- board3: the Anchor and Choir overlays (two-way chain, frost) are NOT on main yet, so a missing overlay is known. Log it, but don't count it as new.
- input2: the tap picking and ability arming problems are known.

**Gate.** `pnpm check` and `pnpm build`. Commit on ws/qa only, and run `git merge main` before you hand back.

**Hand back:** a concise ranked findings report.

---

## Log

(The brief above is as given, except that the worktree path is written relative to the repo:
`pnpm check:public` forbids home paths.)

### What landed

- **`?scene=maps&map=<id>&hand=1`** (dev only). The maps dev scene plays the map by hand instead of
  with the bot. It never opens the run save (`BattleOptions.noSave`), and the scene's probe is
  shown as `window.__sw.battle`, so Playwright can read `state()`, `legal()`, `screenOf()` and
  `mismatches()` there as in a real battle. Files: `src/scenes/dev/maps.ts`, `src/scenes/battle.ts`,
  `src/main.ts`. It sits behind the existing `import.meta.env.DEV` dev-scene branch; `pnpm build`
  (check-dist) passes.
- **P0 fix: a size-2 boss could not always be bolted by tapping it.** `render.pick` reports a
  unit by its origin tile; the legal bolt targets are whichever footprint tiles the wright is
  lined up with. From the far row or column the tap resolved to "select/inspect" and never armed.
  New `abilityOn(legal, unit, ability, on)` in `src/scenes/battle-model.ts`, used by `resolveTap`
  and `actionUnder`. Test: `src/scenes/battle-boss-tap.test.ts` (4 tests; 2 failed before the fix).
  Hits the Anchor, the Maelstrom and the Engine.
- **P1 fix: the open inspect card went stale.** A card left open kept its old words after the
  state changed (the Anchor's card still said "Chain east ... Chain west: catches a house" on the
  next turn, when the chain ran north and south; health did not update after your own bolt).
  `src/scenes/battle.ts` now remembers the inspected pick and reads it again on settle.

### How to see it

```
NODE_ENV=development pnpm exec vite --port 5448 --strictPort
http://localhost:5448/?scene=maps&map=blowhole&hand=1     (also still-pool, the-eye, black-ice ...)
pnpm exec vitest run src/scenes/battle-boss-tap.test.ts
```

### Contracts

- `BattleOptions.noSave?: boolean` (`src/scenes/battle.ts`): never open the run save, even when
  played by hand.
- `abilityOn(legal: readonly Action[], unit: UnitId, ability: AbilityId, on: Unit): Action | undefined`
  (`src/scenes/battle-model.ts`): the legal ability action on any tile of `on`'s footprint.
- No change to rules, render, types or docs contracts.

### What was played (headed Chromium, WebGPU, 844x390 touch, real taps)

Every enemy phase: the forecast line and the board before End turn, against a diff of the state
after. `mismatches()` was read after every turn.

| Map | Result | Turns | Mismatches | Console errors |
| --- | --- | --- | --- | --- |
| black-ice (Rime Fens) | won, glass 7/7 | 5 | none | 0 |
| blowhole (the Anchor) | won, glass 4/7 | 7 | none | 0 |
| still-pool (the Choir) | won, glass 4/7 | 7 | none | 0 |
| the-eye (Maelstrom, then Engine), dev map | won, glass 7/7 | 7 | none | 0 |
| the-eye in a real run (bot-played to the final, then Continue from the title) | run won | 7 | none | 0 |
| the-eye in the same run, played to lose (all three eaten) | run lost | 2 | none | 0 |

No crash, soft-lock or stuck turn. Every forecast matched: house hits, "X takes 2", "X down",
"1 Drowned sink", "the battle is won", "the battle is lost".

### Findings, ranked

**P0**

1. Size-2 boss not tappable from the far row or column (above). Fixed, with a test.

No preview or result mismatch was found on any of the four maps.

**P1** (none fixed here unless said; owners in brackets)

2. Stale inspect card (above). Fixed in the scene; checked in the browser (the Maelstrom card
   reads 6 / 8 after a bolt). No automated test: the scene has no UI harness.
3. [ui, `src/ui/readout.ts`] **A move into the Maelstrom's ring reads "This move: no house hit".**
   The ring is drawn in signal, but the words say nothing until the move is made; then the
   forecast reads "houses safe · Wren down". `endTurnDelta` compares houses only, so wright harm
   after the action never reaches an armed preview. The same gap hides a move onto an Engine
   strike tile or a Squall mark. Ask: add "end turn: Wren down / Wren takes 2" to the delta.
4. [ui] **The bolt that breaks the Maelstrom reads "This bolt: hurts 1 · no house hit".** No word
   that it wakes the Engine (`bossPhase` event), and no banner when it happens: the model swaps
   and the next telegraph shows three strikes. The game's turning point passes unannounced.
5. [design/content] **The final is the easiest fight in the run.** The-eye has no other Drowned
   and no threat to a house. Wren stands at (1,4), outside the ring, and bolts four times; then
   all three step off the marked tiles each turn and Wren bolts three more. Both hand wins lost
   no glass and never needed Osric or Hesper to act. The Anchor and the Choir each cost 3 glass.
6. [render pick; input2 has part of it] **A wright hides the tile behind him.** With Osric
   selected, the legal move tile directly behind his own body cannot be tapped: the tap lands on
   Osric and deselects him (the-eye, Osric at (1,7), tile (0,6); blowhole, Osric at (3,5), tile
   (2,4)). A wright standing in front of a boss selects the boss instead of himself, and a body
   tap picks the unit on the tile behind when one stands there. The Anchor's tall pick box also
   swallows (2,3), the tile behind it. The rail cards are the workaround. input2's "lit tile wins"
   should cover the move case; it does not cover size-2 footprints (fixed here in the scene).
7. [ui/content] **Weather words undersell ice.** "Gust: units slide 1 north" moved Osric three
   tiles (still-pool turn 6: he stood on ice and slid until ground). The board drew the path, and
   the forecast was right, but the card's "1" is not what happens on ice.
8. Known, not new (board3): the Anchor's second chain direction is a white dashed line, not
   signal tiles; the Choir's frost band is drawn as rain-like stripes; the Anchor reads as size 1.
   Known (input2): an ability with no legal target looks enabled; no row or column labels.

**P2**

9. The battle result panel after the final says "Saved. A good place to stop." and offers
   "Continue", with the run already won; after the loss it offers "Continue" too. "See the end"
   would be plainer.
10. Result panel "Health lost 0" after all three wrights were eaten: eaten wrights count nothing.
11. "Houses saved 1 / 3" counts houses never hit; with the glass at 4/7 it reads like a loss.
12. Result title for the Anchor and the Choir is the generic "The boss is down".
13. A gust into the board edge or a rock reads "This gust: no house hit" with no "nothing moves";
    a beetle bumped into a rock by weather took 1 with no word in the forecast (Drowned harm is
    never listed, only "N Drowned sink").
14. Almanac: "Next: Drawn at the start of next turn." on the last turn of a timed battle; the Fog
    card with nothing to hide reads "0 spawn marks · Hides a spawn mark."
15. While a preview is armed, the line under End turn still shows the forecast from before it.
16. Dev only: the result panel says "Saved" in `hand=1`, where nothing is saved.

### Verified against assumed

- Verified: the four maps and both run endings above, by hand, with screenshots in
  `docs/design/screens/local/qa/` (`fens-*`, `anchor-*`, `choir-*`, `eye-*`, `runwin-*`,
  `runloss-*`). `pnpm check` and `pnpm build` (see the hand-back for counts).
- Verified: `hand=1` strings are absent from `dist` (check-dist passes in `pnpm build`).
- Assumed: mid-range phone behaviour. All play was desktop Chromium at a phone viewport with
  touch events, not a device.
- Not done: an e2e spec for `hand=1`. The hand-play driver lives outside the repo; the boss tap
  is covered by the unit test.
- The run at the final was staged by letting the controller bot play seed `qa-eye-0` to the-eye
  and writing that state with `__sw.keep`, then tapping Continue on the title.

### Proposed decisions (PM)

- Give the-eye an escort or a house threat (finding 5), or accept it as a victory lap and say so.
- Wright harm belongs in the armed preview's end-turn delta (finding 3).
- A phase-change word and banner for the Engine (finding 4).

### Requests

- **ui / hud lane:** findings 3, 4, 9, 10, 11, 13, 14, 15 (`src/ui/readout.ts`, result panel).
- **render / input2:** finding 6. Pick should prefer a lit (legal) tile over the selected
  wright's own body, and a size-2 unit's pick box should not cover the tile behind it.
- **content / bosstune:** findings 5, 7, 12.

### Open issues

- None blocking. No rules or render P0 found, so there is no unfixed repro.
