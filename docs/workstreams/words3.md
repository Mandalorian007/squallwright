# words3

Branch `ws/words3`, cut from `ws/qa` at 8d5ec9d. Dev port 5452.

## Brief

Make the action readout, the forecast and the result panels say what will really happen, in short
plain words. Every word comes from the rules run on a copy (the preview is the result). Fix qa's
findings 3, 4, 7 and 9 to 16 (`docs/workstreams/qa.md`).

**Lane**
- May edit: `src/ui/readout.ts`, `src/ui/words.ts`, the result panel in `src/ui/hud.ts`, their
  tests, and `src/content/data/text.json`.
- `clarity` edited the same files: keep its wording (screen directions, "The striped line").
- `input2` owns `src/scenes/battle.ts` and the gestures; `readout` owns the camera and the health
  pips. Requests go below.

**Gate**: `pnpm check` and `pnpm build` pass; the battle, hud, hud4 and run-flow e2e specs pass
under the lock; main merged in before hand-back.

## Log

### Third pass: idle lines, screen notes, the 667 columns (PM asks)

- **Idle nudges** moved from `src/ui/idle.ts` into `text.ui.idle` (`act`, `end`) in `text.json`.
  The wording is unchanged. The block is optional in the type, checked when present (75
  characters, 12 words at most), and `idle.ts` keeps the same two lines as a fallback.
- **Screen notes** that screens2 listed as unused or wrong are gone from `text.json`:
  `screens.route`, `screens.reward`, `screens.record.note`, and `screens.mend.note` (it said a
  mend gives 2 marks back, which the mend screen does not do). `screens` is now `record.title`,
  `upgrade.title` + `upgrade.note`, `mend.title`, and the validator rejects a stray note. This
  touched `src/content/types.ts` and `src/content/validate.ts`, at the PM's request.
- **667 x 375 columns (about 100 px).** Before and after:

  | Where | Before | After |
  | --- | --- | --- |
  | Ability numbers | "2 damage · range 4" (two lines) | "Hits 2 · range 4" (one line) |
  | End turn, first tap | "3 wrights yet to act" (two lines) | "3 can still act" (one line) |
  | End turn, first tap, all acted, no forecast | "Tap again to end" | "Tap again" |
  | End turn button | "END / TURN" on two lines | one line |
  | Confirm in the ability rail | clipped at the edge | whole word |

  The last two are type size, not words: "End turn" is already the shortest true label. A media
  query for landscape phones up to 720 px wide sets End turn to 17 px with no letter spacing and
  the rail Confirm to 10.5 px. Wider phones are untouched.
- At 667 the armed panel now reads: name, "Hits 2 · range 4" (one line), the outcome (one line
  for "Touches no one" or "Kills the beetle"; "Hits the beetle for 2" takes two), and
  "Confirm, or tap another tile" (two lines).
- Seen on screen at 667 x 375 in a headed run: the armed Bolt panel, the End turn button, the
  armed End turn ("Confirm / 3 can still act"), the rail Confirm. Measured only, not seen: the
  other outcome strings' widths.
- `tests/e2e/input2.spec.ts` follows the two changed strings. DECISIONS (input2) still quotes
  "N wrights yet to act"; that file is the PM's.

### Second pass: say it once (PM ruling, after input3 landed)

The PM ruled on the duplicate between the readout line and input3's ability panel: the panel owns
the action's outcome, the readout line keeps board state only. This pass also took over the
wording in `src/ui/outcome.ts`, `abilityStat`, the miss notes and `flowHint`.

- `src/ui/readout.ts`: an armed action reads "After this bolt: houses hit 2 → 0 · Wren safe".
  It no longer counts kills, hurts, freezes, moves or bumps. It is the end of the turn that would
  follow (`forecastTurn` on the preview's state) set against the standing forecast. An action
  that ends the battle says "the battle is won" or "the battle is lost". A move has no ability
  panel, so this line is its only word, and it still warns "Wren down" (qa 3).
- `src/ui/outcome.ts` (the ability panel) took the words the readout dropped:
  - "Breaks the Maelstrom · wakes the Engine" for the blow that turns the boss (qa 4).
  - "the crab bumps, takes 1" for a push into a rock or a unit, apart from the blow's own damage.
  - "Nothing moves" for a push that only meets the board edge (qa 13).
  - "pushes the crab 3 tiles down-right on ice" when a push travels more than one tile (qa 7).
- `src/ui/hud.ts`
  - While an action is armed the line under End turn is hidden: the readout line already carries
    that forecast, so it is said once (this still answers qa 15, no stale line).
  - A tap on a switched-off Undo or Rewind turn puts the reason on the help line and nudges it.
    The row hears the tap (`.sw-ctl button:disabled { pointer-events: none }`, as input3 did for
    the ability rail). The note clears on the next selection, preview, help line or busy state,
    or when the line is tapped.
  - The armed panel's tip says "Confirm, or click another tile" for a mouse.
  - `abilityStat` reads "range 2 to 4", not "range 2-4".
- Mouse wording: the help line already passes every line through `forMouse` for a mouse, so
  the miss notes and `flowHint` read "Click a marked tile". No change in `src/scenes/battle.ts`.
- `tests/e2e/hud-bounds.spec.ts`: the readout expectation follows the new line, on purpose.

| Where | Before | After |
| --- | --- | --- |
| Readout, bolt armed | This bolt: kills 2 · no house hit · end turn: houses hit 2 → 0 | After this bolt: houses hit 2 → 0 |
| Readout, move armed | This move: no house hit · end turn: Wren down | After this move: houses safe · Wren down |
| Under End turn, armed | After this bolt: 2 houses hit | (hidden while armed) |
| Panel, breaking bolt | Hits the Maelstrom for 1 | Breaks the Maelstrom · wakes the Engine |
| Panel, edge gust | Touches no one | Nothing moves |
| Panel, push into rock | Hits the crab for 1 | The crab bumps, takes 1 |
| Panel, long slide | Pushes the crab down-right | Pushes the crab 3 tiles down-right on ice |
| Undo off, nothing moved | (no answer) | Nothing to undo yet. Undo takes back a move. |
| Undo off, after an ability | (no answer) | Undo takes back a move, not an ability. Rewind turn runs the whole turn back. |
| Undo off, old tile taken | (no answer) | Wren's old tile is taken. Undo can't put them back. |
| Rewind off, turn untouched | (no answer) | Nothing to rewind yet this turn. |
| Rewind off, spent | (no answer) | Rewind turn is used up for this battle. |
| Either, while the turn plays | (no answer) | Wait for the turn to play out. |

The first-pass notes below describe the readout line as it was before this ruling; where they
differ, this section is the current state.

### What landed (first pass)

- `src/ui/readout.ts`
  - The action readout names end-of-turn harm to each wright (qa 3). `endTurnDelta` now covers
    units as well as houses.
  - A bolt that breaks the Maelstrom says so, and that it wakes the Engine (qa 4).
  - Pushes that go nowhere say "nothing moves"; pushes into a rock or a unit say "1 bumps, takes 1"
    (qa 13).
  - The forecast under End turn has its own lead while a preview is armed: "After this move:".
- `src/ui/words.ts`
  - Gust words give the real slide distances from the forecast events, and say "on ice" when the
    slide went past the first tile (qa 7).
  - `nextCardLine` returns `null` on the last turn of a timed battle (qa 14). The fog line with
    nothing to hide was already fixed by clarity; a test now pins it.
  - `resultPanel` builds the whole result panel (qa 9 to 12, 16).
  - `phaseWords` holds the words for the Maelstrom breaking.
- `src/ui/hud.ts`
  - While a preview is armed, the line under End turn shows the forecast after that action, never
    the one from before it (qa 15).
  - A banner, "The Engine wakes", plays when the rules emit `bossPhase` (qa 4). It is 2.6 s long,
    skippable like the step banners, and its title is in the signal colour (the Engine is an enemy
    threat). `src/ui/styles.ts` has the one rule for that.
  - The result panel renders `resultPanel`.
- Tests: `src/ui/readout.test.ts`, `src/ui/words.test.ts`, `src/ui/hud.test.ts`. Several run the
  real rules on `the-eye` and on a hand-built ice row.

### Wording, before and after

| qa | Before | After |
| --- | --- | --- |
| 3 | This move: no house hit | This move: no house hit · end turn: Wren down |
| 3 | (under End turn) If you end now: houses safe | After this move: houses safe · Wren down |
| 4 | This bolt: hurts 1 · no house hit | This bolt: breaks the Maelstrom · wakes the Engine · no house hit |
| 4 | (no banner) | The Engine wakes. The Maelstrom is broken · Lightning on 3 tiles a turn now, 2 each |
| 7 | Units slide 1 north. | Wren slides 3 on ice. (with the card's real moves), or "Units slide down-right, further on ice." |
| 7 | (Almanac panel) slides one tile | Every unbraced unit in the striped line slides one tile down-right, and keeps sliding on ice. This turn: Wren slides 3 on ice. |
| 9 | Saved. A good place to stop. (after the final) | The coast holds. The run is won. / The run ends here. |
| 10 | Health lost 0 | Wrights down 3 / 3 (and "Health lost" only when health was lost or no one fell) |
| 11 | Houses saved 1 / 3 | Houses standing 3 / 3 on a win; Houses untouched 1 / 3 on a loss |
| 12 | The boss is down | The Anchor is down. Its chain goes slack. The tide turns. / The Choir falls silent. The song stops. The tide turns. |
| 13 | This gust: no house hit | This gust: nothing moves · no house hit; or "1 bumps, takes 1" |
| 14 | Next: Drawn at the start of next turn. (last turn) | (line hidden) |
| 15 | If you end now: 2 houses hit (stale, while armed) | After this bolt: 2 houses hit |
| 16 | Saved. A good place to stop. (dev hand=1) | (no line) |

### How to see it

- `NODE_ENV=development pnpm exec vite --port 5452 --strictPort`, then
  `?scene=maps&map=the-eye&hand=1`. Select Wren and tap a ring tile (qa 3). Bolt the Maelstrom to
  2 health, then arm the last bolt (qa 4). Gust a wright into the board edge with Osric (qa 13).
- `?scene=maps&map=ice-road&hand=1` or `black-ice`: the Almanac on a gust turn (qa 7).
- `?scene=maps&map=blowhole` and `map=still-pool` (the bot plays): the boss result titles (qa 12).
- Screenshots at 844×390: `docs/design/screens/local/words3/` (git-ignored).

### Contracts

```ts
// src/ui/readout.ts
export function endTurnDelta(before: Preview, after: Preview): ReadoutPart[];

// src/ui/words.ts
export interface WeatherMove { unit: string; steps: number; slid: boolean; fell: boolean; bumped: boolean }
export function weatherMoves(events: readonly GameEvent[] | null | undefined): WeatherMove[];
export function gustNow(b: BattleState, events: readonly GameEvent[] | null | undefined, max?: number): string | null;
export function weatherEffect(card: AlmanacCard, b?: BattleState | null, forecast?: readonly GameEvent[] | null): string;
export function weatherShort(card: AlmanacCard, b?: BattleState | null, forecast?: readonly GameEvent[] | null): string;
export function nextCardLine(
  card: AlmanacCard | null, wideNext: boolean, b?: Pick<BattleState, 'turn' | 'turnLimit'> | null,
): string | null;
export function resultWords(outcome: 'won' | 'lost', reason: string, region?: string | null): { title: string; note: string };
export interface ResultStat { label: string; value: string; tone?: 'bad' }
export interface ResultPanel { title: string; note: string; stats: ResultStat[]; good: string | null; foot: string | null; go: string }
export function resultPanel(
  outcome: 'won' | 'lost', reason: string, b: BattleState,
  run: { glass: number; glassMax: number; stage: string; mode: string } | null, mended: number,
): ResultPanel;
export function phaseWords(next: string): { breaks: string; wakes: string; title: string; note: string };
```

The HUD interface (`src/ui/hud.ts`) did not change.

### Verified against assumed

Verified in a headed Chromium run with WebGPU at 844×390, touch, real taps, screenshots read:
- qa 3 on the-eye: "This move: no house hit · end turn: Wren down", and "After this move: houses
  safe · Wren down" under End turn.
- qa 4: the breaking bolt's readout, and the banner on the commit. No preview mismatch.
- qa 7: the Almanac rail and panel on ice-road and black-ice gust turns (one-tile slides there).
- qa 12: "The Anchor is down" (blowhole) and "The Choir falls silent" (still-pool), bot-played.
- qa 11: "Houses standing 3 / 3" on both wins; "Houses untouched 2 / 4" on a loss.
- qa 13: "This gust: nothing moves · no house hit".
- qa 15: the line under End turn while a gust, a move and a bolt were armed.
- qa 16: a hand=1 loss on the-eye shows no "Saved" line.

Verified by unit test only (not seen on screen):
- A three-tile ice slide ("Wren slides 3 on ice.") runs the real rules on a hand-built row.
- qa 9: the foot line after the final win and the final loss (`run.stage` won or lost).
- qa 10: "Wrights down 3 / 3" with no "Health lost 0".
- "1 bumps, takes 1" for a push into a rock.
- qa 14: no "Next:" line on the last turn of a timed battle.

Assumed:
- `settleBattle` has set `run.stage` before the result panel opens. The standing runwire specs
  rely on the same order.

### Proposed decisions (PM)

- **Say it once (words3, second pass):** the armed ability's panel says what the action does
  (who it hits, kills, pushes, a boss it breaks, a bump, "nothing moves"). The readout line says
  only the board after it: "After this bolt: houses hit 2 → 0 · Wren safe". The line under End
  turn hides while an action is armed. A switched-off Undo or Rewind turn answers a tap with its
  reason on the help line.

- **Words (words3):** the action readout names any harm the end of turn brings to a wright
  ("end turn: Wren down"), a bolt that breaks the Maelstrom says it wakes the Engine and a banner
  marks it, and pushes that go nowhere say "nothing moves". Gust words give real slide distances.
  While a preview is armed the line under End turn is the forecast after that action. The result
  panel counts "Houses standing" on a win (houses are hit, never destroyed) and "Houses untouched"
  on a loss, shows "Wrights down", names the Anchor and the Choir, and says "Saved" only when a
  standard run goes on.

### Open issues

- An action aimed at an empty tile still reads only "no house hit".
- The new words live in `src/ui/words.ts`, not `text.json`: the text schema is strict and belongs
  to the content lane.
- The daily card still labels its count "Houses saved" (the daily lane's copy in `text.json`).
- `stats.wrightDamage` does not count an eaten wright's health. The panel works around it with
  "Wrights down"; the number itself is a rules matter.

### Requests

- content: move `BOSS_END`, `phaseWords` and the result labels from `words.ts` into `text.json`
  if the schema should hold them.
- daily: consider "Houses untouched" for the daily card to match the result panel.
- rules: decide whether an eaten wright adds his remaining health to `stats.wrightDamage`.
- No change was needed in `src/scenes/battle.ts`.
- input lane: the reason notes for Undo and Rewind live in the HUD (`whyNoUndo`, `whyNoRewind`),
  not in the scene's `missNote`. If the scene should own every help line, it can take them over
  through a new `HudExtra`.
- input and readout lanes: two tests in `tests/e2e/input2.spec.ts` ("C2: tapping the aimed
  ability keeps it aimed" and "pick, arm, target, confirm") fail on main without this lane's
  changes. They expect the help line "can't reach there" and get "Aiming Bolt. Tap a marked tile
  to see what it does."
- board5: at 667 x 375 the line under End turn ("If you end now: houses safe") takes two lines
  and sits close under Rewind turn. A layout matter, not a wording one.
- PM: the input2 entry in DECISIONS quotes "N wrights yet to act"; it now reads "N can still
  act".
