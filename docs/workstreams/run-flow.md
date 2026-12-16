# Workstream: run-flow (wave 2)

Worktree `.claude/worktrees/run-flow`, branch `ws/run-flow`. Dev port 5418 (`NODE_ENV=development pnpm exec vite --port 5418 --strictPort --host 127.0.0.1`). Follow `docs/workstreams/_common.md` fully.

## Brief

**Goal.** Build every screen between battles in a run, so a run plays as D-013/D-014 describe: a run is 3 regions, each with 2 battles plus a boss, then the Bay. Read RunState and RunStage in src/rules/types.ts, and src/rules/run.ts with its applyAction run actions.

Screens to build:
- **chooseRegion:** a region map with the regions not yet done, their blurbs, and the region's weather deck shown as cards.
- **reward:** after a win, show the glass mended (D-020: +1 for a win, +2 for a clean win) and the reward choices, including "Mend the glass".
- **upgrade:** spend a charge core on a wright's upgrade. Show each upgrade's plain-words effect, from content.
- **Story page:** one guild record page per region boss.
- **Run won and run lost screens:** totals from RunState.totals.
- A run-progress strip: region, then battle N of 3.

Phone-first:
- Design for 844×390 and 667×375 landscape, and keep 390×844 portrait fully usable.
- Tap targets are at least 44 px. Respect the safe-area CSS vars `--sw-safe-*`. Nothing may depend on hover.
- Follow the palette and the three-lights law in docs/design.md and src/game/palette.ts. Fonts come from the existing @fontsource setup.
- Each screen should take a few seconds, because sessions are short (D-014).

**Owns:**
- src/scenes/run/** (DOM/CSS overlays plus scene glue)
- src/scenes/dev/run.ts, a `?scene=run` dev gallery that walks every stage on real rules via createRules(loadContent()), with a seeded newRun
- tests/e2e/run-flow.spec.ts
- this workstream doc

Do NOT edit:
- src/scenes/battle.ts, title.ts or main.ts, which the battle lane owns and is editing now.
- src/ui/**, which belongs to the hud lane.
- rules or content.

Expose a factory such as `createRunFlow(ctx, deps): { show(state): void; onAction(fn): () => void; dispose() }` that dispatches run Actions through the controller (src/game/controller). The PM will wire it between battles. Check how `?scene=` dev routes are registered (src/game/routes.ts, src/game/dev.ts). If registration needs a file you don't own, write a Request and say exactly what line is needed.

Rules may still be changing: rules-core is adding glass mending and a "mend" reward now (D-020). Code against types.ts as it stands on main, and degrade gracefully for reward kinds you don't know. Write any needed rules additions under Requests.

Look at your screenshots cold at all four viewports (844×390, 667×375, 390×844, 1280×720), and check `__swOverflows` if it exists.

Gate: `pnpm check` and `pnpm build`, plus your own e2e under the lock. Commit on ws/run-flow only, and never touch main. Hand back a concise report: what you built, the wiring the PM needs, Requests, and gaps.

## Log

### 2026-12-15 · Hand-back

**Landed** (branch `ws/run-flow`; main merged in at 0b47ebd):
- `src/scenes/run/`:
  - `view.ts` is the pure view model, tested in Node on the real rules.
  - `flow.ts` holds the DOM screens. `styles.ts` holds the sheet. `scene.ts` is the engine scene wrapper.
  - `copy.ts` has boss names and map positions only. `testing.ts` has dev and test levers and is never imported by the game.
- `src/scenes/dev/run.ts` adds `?scene=run&seed=<n>`. It walks a whole run on `createRules(runContent())` with a real controller.
  - During a battle, a dashed stand-in panel shows Win clean, Win with 2 houses hit, and Lose, all through the real rules.
  - `window.__swRun.jump(name)` jumps to: chooseRegion, battle, reward, bossReward, page, upgrade, secondRegion, bay, won, lost.
- `tests/e2e/run-flow.spec.ts` has 8 tests:
  - A whole run played by taps.
  - A lost run.
  - Mending the glass with a core.
  - The confirm key.
  - Every screen at 844×390, 667×375, 390×844 and 1280×720, with no overflows and every button at least 44 px.
- Screenshots are in `docs/design/screens/local/run-flow/`.

**Screens:**
- **Progress strip:** region, then "battle N of 3", then pips (the boss pip is a diamond), then cores, then the glass meter. Between regions it reads "The Lowmere · N of 4 regions held".
- **chooseRegion:** a procedural valley map. Held regions show lit windows; the Bay is locked until three regions are held. Tap a marker to see its intro (content `text.regions`), its battles and boss, and its weather deck as glyph cards. "Set out" starts the region.
- **reward:**
  - The glass meter animates the mended marks with "+N".
  - A line explains the mend (D-020/R-14.2), followed by a seeded flavour line (`resultLine`) and chips.
  - After a boss, "Read the page" opens the guild record. Pages come from content `text.records`, in the order found, so page N is the Nth boss beaten.
- **upgrade (core screen):**
  - Six upgrade cards in three wright columns, each with its wright stripe. Owned upgrades are disabled.
  - "Mend the glass" (`mendGlass`, R-14.3a) appears as a fourth column when it is legal.
  - Choosing takes two taps: pick a card, then "Take X" or "Mend". "Keep the core" skips.
- **won / lost:** the content `text.run` heading and epilogue (or the lost line), the totals from `RunState.totals`, then "Title" (when `onQuit` is given) and "New run" (when `onNewRun` is given).
- **Unknown cases:** a legal action this flow does not know becomes a plain ghost button (`run-other-<type>`). An unknown stage hides the flow.

**Contract for the PM wiring:**
```ts
createRunFlow(ctx: Pick<SwCtx, 'ui'>, deps: { controller; content: ContentPack; onNewRun?; onQuit? })
  → { show(state); onAction(fn: (action, events, state) => void): () => void; confirm(); screen; el; dispose() }
createRunScene(ctx, { ...deps, onBattle?(state, events) }) → Scene & { flow }
```
All run actions go through `controller.dispatch`, after an `isLegal` check. During the `battle` stage the flow is hidden.

**Verified:**
- `pnpm check`: 43 files, 385 tests.
- `pnpm build`: check-dist ok, no dev routes leak.
- My e2e: 8/8 under the lock.
- The screenshots at all four viewports were looked at cold.

**Assumed:**
- The battle scene hands back control when the battle ends (stage `reward`/`lost`/`won`).
- The real three regions will look like the stand-ins.

**Proposed decisions** (for the PM):
- P-RF1: "Mend the glass" lives on the core screen, as the rules have it. The reward screen only shows what the win mended.
- P-RF2: After a boss, the reward screen leads to the page before the core screen: reward, then page, then core.
- P-RF3: Every choice takes two taps (select, then confirm with the lamp button). Enter or Space presses the lamp button.

**Requests:**
1. *PM / battle lane: wiring.*
   - main.ts still runs the M1 path (`src/scenes/flow.ts`, `newM1Battle`, with `run: null`).
   - To play real runs, start from `rules.newRun(...)`. When the battle's stage leaves `battle`, replace the battle scene with `createRunScene(ctx, { controller, content, onBattle: () => toBattle(), onNewRun, onQuit: toTitle })`.
   - The run scene calls `onBattle` when `chooseRegion` or `continue` starts the next battle.
   - Title "Continue" with a saved run at a between-battles stage should open the run scene, not the battle.
2. *Content:* RegionDef has no boss name. `copy.ts` holds the design.md names (the Dredger, the Anchor, the Choir, the Maelstrom) and the map positions. Moving them into `text.regions[id]` (`boss`, `at`) would let `copy.ts` go.
3. *Content:* the Gale Cliffs, the Rime Fens and the Drowned Bay are not in `regions.json`. The gallery and the tests use stand-ins (`runContent()` in testing.ts). With only the Reedwater, whose boss is the final, a real run never reaches the core or page screens.

**Gaps:**
- Stand-in regions only.
- The battle stand-in panel is dev-only.
- No transition animation between the battle and the run screens beyond a 200 ms fade.
- The portrait upgrade screen leaves empty space below the cards.
