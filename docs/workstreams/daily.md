# daily (M2) · Branch: ws/daily · Port: 5421
Owns: `src/game/daily/**`, `src/scenes/dev/daily.ts`, `tests/e2e/daily.spec.ts` (optional) and this doc. Does not edit `title.ts`, `battle.ts` or `main.ts` (the battle lane is editing them), the hud, rules or content: wiring goes under Requests with exact lines.

**Goal.** The Daily Squall is one seeded battle per UTC day, the same for everyone, playable offline (D-014).

1. **Pure module, `src/game/daily/**`.**
   - Today's UTC date to the daily setup: deterministic map choice from all region map pools in content, wrights/upgrades loadout, deck and seed via `dailySeed`.
   - Use only rules/content APIs, and no `Math.random`. Inject the date for tests.
   - Unit tests: same date gives an identical setup; different dates differ; every map choice is valid.
2. **Result record:** best result per date, and a streak (consecutive days played or won, and which, defined clearly). Saved through the engine save store under its own key (patterns: `src/game/engine.ts`, D-016, D-018).
3. **Share text:**
   - A short spoiler-free text summary of the day's result, Wordle-style: date, outcome, turns, glass left, houses saved, and a small emoji grid of the 8×8 at the end or of the glass marks. Under 200 chars.
   - Copy it to the clipboard with `navigator.clipboard`, plus a fallback.
   - No network.
4. **Stormwatch hook:** if `src/stormwatch/config.ts` has a non-null hub URL, a function to post the result (inert while the URL is null). Follow whatever API `src/stormwatch` already defines. No network call that runs when the URL is null.
5. **Dev scene, `?scene=daily` (`src/scenes/dev/daily.ts`):** shows today's setup and lets you pick a date, plays it through the controller (bot allowed), then shows a result card with share text.
   - Phone-first DOM: 44 px targets, safe areas, palette from `src/game/palette.ts`.
   - Screenshots at 844×390 and 390×844, looked at cold.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/daily only.

**Hand back:** the `## Log` plus a reply: the API, the wiring needed, and Requests.

## Log

### 2026-12-15 · M2 Daily Squall (ws/daily)

**What landed**
- `src/game/daily/date.ts`: UTC date keys (`utcDateKey`, `isDateKey`, `addDays`, `dayIndex`), the squall number (`squallNumber`; #1 is 2026-12-15) and `msUntilNextSquall`.
- `src/game/daily/setup.ts`: `dailySetup(content, date)`, which turns the date into the map, loadout, the day's weather and a `BattleSetup`.
- `src/game/daily/record.ts`: the result (`dailyResult`), a per-turn glass tracker (`createGlassTrack`), the record (best result per date, attempts, first-try win), the streaks, and the save slot `thunderclap:squallwright:daily`.
- `src/game/daily/share.ts`: the share text (`shareText`) and `copyText` (`navigator.clipboard`, then a textarea with `execCommand('copy')`, then `'manual'`, which selects the text for the player).
- `src/game/daily/stormwatch.ts`: `reportDaily` and `dailyPayload`. They stay inert while `STORMWATCH_HUB_URL` is null.
- `src/game/daily/card.ts`: the result card in the DOM (outcome, turns, glass and houses, the share text, Copy, an optional second button and the streak line). The battle scene can mount it too.
- `src/game/daily/index.ts` is the barrel for everything except `card.ts`, so it stays DOM-free.
- `src/scenes/dev/daily.ts`: the `?scene=daily` bench.
- Tests: `src/game/daily/daily.test.ts` (20 unit tests) and `tests/e2e/daily.spec.ts` (2 specs, at 844×390 and 390×844).

**How to see it.** `?scene=daily` on the dev server; add `&seed=<n>` to reseed the bot. Step through days with ◀ ▶, pick one with the date input, or press Today. Then "Play with the bot" (watch it) or "Skip to the end", and the result card appears with the share text and Copy. The last 7 days and the streaks show on the left.

**Rules of the squall** (proposed as a decision, see below)
- **The day is the UTC date.** The squall turns over at 00:00 UTC, and the bench shows "next squall in N h".
- **Map:** drawn from every region's `mapPool`, never a boss map, and only `kind: 'battle'` maps with a turn limit. The pool is sorted by id, then dealt in shuffled cycles seeded by `squallwright-daily:v1:cycle:<n>`. Every map comes up once per cycle, and no map falls on two days running, cycle seams included.
- **Loadout:** a full glass (7/7), and two of the three wrights bring one upgrade each (forked stream `loadout`).
- **Deck:** the map's deck (or else the region's), plus one extra card of the day's weather. That is a kind already in the deck, never Calm (forked stream `weather`). The enemy pool is the map's, or else the region's.
- **Seeds:** the battle seed is `dailySeed(date) + '/battle'`. Content and these rules are part of what a seed means: a content change can change past days, so bump `v1` in `dailySeed` when that matters.
- **Retries** are allowed. The record keeps the best result for each date (a win, then more glass, more houses, fewer wrights down, more turns), counts the attempts, and notes whether the first try won. The share text uses the best result.
- **Streaks** are counted in UTC days, back from today. If today has no qualifying result yet, they count back from yesterday, so an unplayed today doesn't break a streak until the day is over.
  - `played`: consecutive days with any finished squall.
  - `won`: consecutive days whose best result is a win.
  - `longestPlayed` and `longestWon` are the longest runs ever recorded.

**Share text** (always under 200 UTF-16 units, about 130 in practice; it names no map or tile):
```
Squallwright · Daily Squall #1
2026-12-15 · Coast held
Turns 5/5 · Glass 5/7 · Houses 9/11
🟩🟩🟧🟩🟧
🟨🟨🟨🟨🟨⬛⬛
```
- The first row is turns: 🟩 no glass lost, 🟧 one mark lost, 🟥 two or more, ⬛ a turn never reached.
- The second row is the storm-glass at the end.
- The outcomes are "Coast held", "Storm broken" (a boss win), "Glass shattered" and "Wrights fell".

**Contracts exposed** (`@game/daily`, and `@game/daily/card` for the DOM card)
```ts
utcDateKey(now: Date): string
isDateKey(s: string): boolean
addDays(key: string, n: number): string
squallNumber(key: string): number
msUntilNextSquall(now: Date): number
dailySetup(content: Content, date: string): DailySetup
//   DailySetup = { date, number, seed, mapId, mapName, blurb, regionId, upgrades, weather, battle: BattleSetup }
dailyMapPool(content: Content): MapId[]
dailyMapId(content: Content, date: string): MapId
createGlassTrack(glassMax: number): GlassTrack   // .note(battle) on every state; .losses()
dailyResult(daily: Pick<DailySetup,'date'|'mapId'>, battle: BattleState, turnLoss?: number[]): DailyResult
addResult(record: DailyRecord, result: DailyResult): DailyRecord
isBetter(a: DailyResult, b: DailyResult): boolean
streaks(record: DailyRecord, today: string): Streaks   // { played, won, longestPlayed, longestWon }
createDailySave(opts?: { storage?, debounceMs?, autoFlush? }): DailySave   // thunderclap:squallwright:daily
readRecord(save: DailySave): DailyRecord
recordResult(save: DailySave, result: DailyResult): DailyRecord   // adds and flushes
shareText(result: DailyResult, number: number): string
copyText(text: string, env?: CopyEnv): Promise<'copied' | 'fallback' | 'manual'>
reportDaily(result: DailyResult, emit: DailyEmit | null, hubUrl = STORMWATCH_HUB_URL): boolean
dailyPayload(result: DailyResult): DailyPayload   // { won, turns, houses_lost, glass_left, daily: true, daily_date }
mountDailyCard(parent: HTMLElement, opts: { result, number, streaks?, attempts?, action?, copy? }): DailyCard
```

**Verified**
- Same date, same setup and the same `newBattle` state. Different dates differ: 30 days gave 30 seeds and more than 20 distinct map/loadout/weather combinations, with no map twice in a row. Each cycle deals the whole pool.
- Over 730 days, every choice is a valid regular map, with two upgrades for two different wrights and a deck that contains the day's weather.
- The bot plays three real squalls to an end through the controller. The per-turn losses sum to the glass lost, and the share text is under 200 and doesn't name the map.
- Streaks, best-of and attempts work. The save round-trips through `MemoryStorage`, and garbage in the slot recovers to an empty record.
- The Stormwatch hook makes no call while the URL is null, and the payload is right when a URL is passed.
- The e2e specs pass with the fixtures' guards: no console errors, no layout overflow, no foreign requests. Copy puts exactly the shown text on the clipboard, and "Play again" on the same date replays the identical squall, so the result reads "best of 2 tries".
- I looked at screenshots at 844×390 and 390×844. Every button and input measured at least 44 px.
- Gate after `git merge main`: `pnpm check` passed (41 files, 348 tests) and `pnpm build` passed (check-dist: "Stormwatch is off").

**Assumed / not verified**
- I did not hand-play a squall in the real battle scene, because that wiring belongs to the battle lane (see Requests).
- The `squallwright.battle_ended` payload shape is not registered in the Stormwatch manifest yet. The hub rejects unknown keys, so the manifest must list `glass_left`, `daily` and `daily_date`.
- I did not measure squall balance. The extra card and two upgrades should keep it close to a normal Reedwater battle. The only bench runs I looked at, 2026-12-16 and 2026-12-20, were bot wins with 5/7 and 2/7 glass left.

**Proposed decisions**
- PD-D1: The squall day is the UTC date, and it turns over at 00:00 UTC. This differs from Graveward, which uses local midnight.
- PD-D2: Maps are dealt in shuffled cycles over all regular maps in every region's pool. A full glass, two upgrades on two wrights, and one extra card of the day's weather (never Calm).
- PD-D3: Retries are allowed, best result kept, attempts and first-try win recorded; share the best. (Alternative: share the first try only, Wordle-strict. It is a one-line change in the card and caller.)
- PD-D4: Streaks are as defined above: `played` and `won`, counted back from today or yesterday.
- PD-D5: A daily battle is not saved mid-battle in v1. The run slot stays the run's. A mid-squall resume would need its own slot, which is a follow-up if wanted.

**Open issues**
- On a landscape phone, the bench's result card sits under the board in the right column, so you scroll to it. That is fine for a dev bench. The real game should mount the card over the battle's result panel.
- `copyText`'s `'fallback'` path (`execCommand`) is covered only by reading the code. Headless Chromium always takes the clipboard path.

**Requests** (exact lines; I did not edit these files)
1. **battle lane, `src/scenes/battle.ts`:** add a daily mode to `BattleOptions`:
   ```ts
   /** The Daily Squall (D-014): play this setup; no run save; record and show the daily card at the end. */
   daily?: import('../game/daily').DailySetup;
   ```
   - In `initialState()`: `if (opts.daily) return battleState(rules, opts.daily.battle);` (before resume/M1).
   - Treat it like `bot` for the save: `const save = situation || opts.bot || opts.daily ? null : DEPS.openSave();`
   - After the controller is made:
     ```ts
     const track = opts.daily ? createGlassTrack(opts.daily.battle.glassMax) : null;
     if (track) { const b = controller.state.battle; if (b) track.note(b); controller.subscribe((_e, s) => s.battle && track.note(s.battle)); }
     ```
   - In `battleOver(s)`, when `opts.daily`:
     ```ts
     const result = dailyResult(opts.daily, s.battle!, track!.losses());
     const record = recordResult(dailySave, result);            // dailySave = createDailySave(), opened once
     reportDaily(result, null);                                   // inert; pass the hub emitter when Stormwatch is on
     mountDailyCard(<result panel element>, { result: record.days[result.date]!.best, number: opts.daily.number,
       streaks: streaks(record, utcDateKey(new Date())), attempts: record.days[result.date]!.attempts });
     onward = { kind: 'title' };
     ```
     Mount the card where the HUD's result panel sits (the HUD owns panels, D-021). If the HUD would rather own it, the hud lane mounts `mountDailyCard` inside its result panel when the battle is a daily.
2. **foundation/battle lane, `src/scenes/title.ts`:** add to `TitleOptions`: `onDaily?(): void; dailyLabel?: string | null;`. In `enter()`, after the Start/New run button, append when `opts.onDaily` is set:
   ```ts
   const d = doc.createElement('button');
   d.type = 'button'; d.className = 'sw-btn sw-btn--quiet'; d.dataset.testid = 'daily';
   d.textContent = opts.dailyLabel ?? 'Daily Squall';
   d.addEventListener('click', () => { if (started) return; started = true; opts.onDaily?.(); });
   ```
3. **`src/main.ts`:** in `toTitle()`'s `createTitleScene` options:
   ```ts
   onDaily: () => void battle({ daily: dailySetup(loadContent(), utcDateKey(new Date())), fresh: true }),
   dailyLabel: `Daily Squall #${squallNumber(utcDateKey(new Date()))}`,
   ```
   with `import { dailySetup, squallNumber, utcDateKey } from './game/daily';` and `import { loadContent } from './content';`. Optionally, call `keepSaved(createDailySave())` beside `keepSaved(runSave)`. `recordResult` already flushes, so this is optional. No route registration is needed for `?scene=daily` (main.ts globs `scenes/dev/*.ts`).
4. **Stormwatch, when the PM turns it on (`src/stormwatch/`, PM-owned):**
   - Export an emitter, `export function stormwatchEmit(): ((type: string, payload: object) => void) | null`. It returns null while `STORMWATCH_HUB_URL` is null, and otherwise returns `createEvents({ identity: sw.identity, transport: sw.transport }).emit` built on `createStormwatch({ hubUrl, gameId: 'squallwright' })`.
   - Pass it as `reportDaily(result, stormwatchEmit())`.
   - Register `squallwright.battle_ended` with `{ won, turns, houses_lost, glass_left, daily?, daily_date? }` in the Stormwatch manifest. That is a cross-repo task and needs the user's OK.
