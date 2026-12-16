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

### What landed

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
