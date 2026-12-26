# onboard1: a first battle lost is not the end (D-030a/b)

Lane of `_launch1.md` (port 5482). Read `_common.md` first.

## Brief

A live critic, a cold player at 390×844: a fresh profile presses Start, the first battle opens with "End turn: 3 houses hit", the glass goes 7→4→1→0 and the run ends on turn 3 ("The run ends here"). Run battle 1 does the same. The loss panel says "over the Lowmere" while the run screen says "The Reedwater". "Replay the tutorial" shows to a player who never played.

Implement D-030a/b:
- The tutorial battle never ends the run.
- The tutorial threatens at most 1 house on turn 1 (tune the tutorial map, not global balance).
- Losing run battle 1 offers "Try this battle again", once per run, from the battle's start state. Save/continue and the hub stay coherent: a retried battle reports only its final outcome, and `run_ended` goes only when the run really ends.
- Every loss screen states its cause in one line.

Also: region naming (design.md wins), "Replay the tutorial" only for a player who met it, design.md and situations.md, unit tests, and an e2e of the retry path.

## Log

### 2026-12-16: D-030a/b landed (ws/onboard1)

**What landed**
- `src/content/data/maps/reedwater/millrace.json`: beetles moved to (1,0), (7,1), (0,2), so turn 1 threatens one house (the mill). The spawn schedule is unchanged. Turn-1 forecast across 59 run seeds: 0 hits ×5, 1 hit ×54 (it was mostly 3). Bot win rate on Millrace is 59/60, against 58/60 before; houses hit per battle are 2.13, against 2.32. Easier on turn 1, not trivial.
- `src/scenes/flow.ts`:
  - `TUTORIAL_MAP`.
  - `tutorialRunBattle`: a first-timer's run opens on Millrace. Only the Reedwater's map order changes.
  - `isRunBattleOne`, `battleOneStart`.
- `src/game/retry.ts` (new): which offer a loss gets, and the spent-retry record in its own engine save slot (`thunderclap:squallwright:retry`).
- `src/scenes/battle.ts`:
  - Picks the offer when the battle starts and gives it to the HUD (`offerRetry`).
  - On a loss with an offer, it saves the battle-1 start state, so Quit or a reload resumes at the start, and holds the hub report.
  - "End the run" (or Continue) sends the report and clears the save if the run is over. A retry sends nothing.
  - Passes each dispatch's events to the HUD (`heard`).
- `src/ui/hud.ts`:
  - The loss panel row is [Try this battle again, End the run, Quit to title], with no End the run for the tutorial.
  - New testids: `result-retry`, `result-end-run`, `result-quit`, `result-continue`.
  - Counts the houses hit in the losing turn from `heard` (skip-proof).
- `src/ui/words.ts`:
  - `lossCause` and `RETRY_LABEL`.
  - `resultPanel(…, loss?)` gains `retry`/`end`. The loss note is now the cause line, and the Lowmere is gone from the loss panel.
- `src/game/tutorial/tutorial.ts`, `progress.ts`: only a win finishes the tutorial. A loss clears the cue and keeps it unfinished, so the retried battle is still taught.
- `src/main.ts`:
  - New run uses `tutorialRunBattle` while the tutorial is unfinished.
  - The title shows "Replay the tutorial" only once the tutorial is finished or a cue has been seen.
- Docs: `docs/design.md` (new "The first battle" section under the route), `docs/situations.md` (the first battle note).
- Tests:
  - `src/game/retry.test.ts` and `src/scenes/flow-tutorial.test.ts` (new).
  - Additions to `src/ui/words.test.ts`, `src/ui/hud.test.ts` and `src/game/tutorial/tutorial.test.ts` (the new Millrace line; a loss does not finish).
  - `src/content/regions.test.ts`: winning seed re-found, route-1. `src/scenes/battle-glass.test.ts`: seed sweep widened to 24.
  - `tests/e2e/onboard1.spec.ts` (new).
  - `tests/e2e/runwire.spec.ts`: its staged last stand now sets `battleIndex = 1`, because a battle-1 loss is retried, not run-ending (one line).

**How to see it**
- `NODE_ENV=development pnpm exec vite --port 5482 --strictPort`, then open `/?seed=3` in a fresh profile at 390×844.
  - Start, then End turn until the glass runs out: the panel shows the cause line and "Try this battle again", with no way to end the run.
- With the tutorial finished, New run → Reedwater → lose: "Try this battle again" / "End the run" / "Quit to title". Lose the retry and there is no retry: "See the run".
- Screens: `docs/design/screens/local/onboard1/`:
  - `title-fresh-390`, `tutorial-loss-390`, `run-loss-once-390`.
  - `run-loss-final-{390,667,1280}` and `run-loss-once-{1280,667}`, the latter from the first run of the spec.

**Contracts exposed**
- `flow.ts`:
  - `TUTORIAL_MAP: MapId`
  - `tutorialRunBattle(rules: Pick<RulesApi,'newRun'|'applyAction'>, seed: string): GameState`
  - `isRunBattleOne(state: GameState|null): boolean`
  - `battleOneStart(rules: Pick<RulesApi,'newRun'|'applyAction'>, state: GameState): GameState|null`
- `retry.ts`:
  - `type RetryOffer = 'tutorial'|'once'|null`
  - `retryOffer({teaches, runBattleOne, used}): RetryOffer`
  - `retryUsed(store|null, seed): boolean`
  - `spendRetry(store|null, seed): void`
  - `retryStoreOptions()`, `RetryRecord {version:1; used:string[]}`
- `hud.ts`:
  - `HudLayer.offerRetry?(offer: RetryOffer): void`
  - `HudLayer.heard?(events: readonly GameEvent[]): void`
  - `HudExtra` adds `{kind:'retry'}`
- `words.ts`:
  - `lossCause(reason, b: Pick<BattleState,'turn'>, lastHits: number): string`
  - `resultPanel(outcome, reason, b, run, mended, loss?: {lastHits?, retry?})`, whose result gains `retry: string|null; end: string|null`
  - `RETRY_LABEL`

**Gate** (`GATE_SERIAL=1 pnpm gate`, green): build ok; unit 942/942 in 93 files; e2e 221/221. One earlier run had two boot timeouts (a11y, aim5) under load; they passed on re-run.

**Verified vs assumed**
- Verified (unit):
  - Turn-1 ≤1 house for 24 tutorial-run seeds.
  - `battleOneStart` deep-equals the battle's opening state after a loss.
  - Offers, spending and reload persistence.
  - Panel words and buttons.
  - The losing-turn hit count across event groups.
  - The tutorial is not finished by a loss.
- Verified (e2e, `onboard1.spec.ts`, fake hub):
  - Fresh title has no replay link.
  - Tutorial loss: cause line, retry, no end-run; the hub hears only `run_begun`.
  - The retry opens Millrace at deploy with full glass.
  - The run-battle-1 retry is offered once, and the retried attempt sends nothing.
  - The second loss offers no retry, and only then the hub gets exactly `battle_ended` + `run_ended`.
- Assumed: with no storage at all (private mode with storage blocked), the run's retry can't be remembered, so battle 1 can be retried each time it is lost. That is harmless.

**Proposed decisions**
- PD-OB1: A first-timer's run forces Millrace as Reedwater battle 1 (`tutorialRunBattle`). This supersedes PD-RW1 ("the tutorial teaches whatever map the run drew") and matches D-023 ("it runs only on Millrace"). Returning players get the shuffle as before.
- PD-OB2: The run's one retry is spent the moment it is offered, not when it is taken. Otherwise a quit or reload on the loss panel would win it back.
- PD-OB3: Only a win finishes the tutorial. A lost tutorial battle is retried and still taught (cues already seen stay seen).
- PD-OB4: The loss panel's note is the cause line: "N houses were hit on turn T. End turn shows the count before you commit." / "The glass ran out on turn T…" / "The last wright went down on turn T. Each Drowned's mark shows who it will hit."

**Open issues**
- The run's lost end screen (`src/scenes/run/flow.ts`, content `text.run.lost`) still uses its generic reason line, not a per-turn cause.
- Seen in e2e, not this lane's: a battle entered in portrait 390×844 after the viewport went landscape and back logs `[layout] hud-almanac overflows its "top" region in phone-portrait: 64.44x81.16 px in 382x64 px`. It is the Almanac's wrapped "Next card is wide" line. A phone rotated mid-run could hit it. My spec takes its wide shots last to avoid it. HUD lane.

**Requests**
- PM: record PD-OB1–4 in DECISIONS.md (PD-OB1 changes PD-RW1).
- Integrator: this lane touched the shared `hud.ts` (result row and two optional methods), `main.ts` (new run and title replay link) and `battle.ts`. All edits are small and local.
