# hud (wave 1) · Branch: ws/hud · Base: main d3adc6a · Port: 5414
Owns: `src/ui/**` and `src/scenes/dev/hud.ts`.
Contracts: C11 `UiLayer`, `UiIntent` and `CreateUi` (export `createUi` from `src/ui/index.ts`). Use the engine's DOM UI kit (`ctx.ui`, `ctx.ui.layout`) and the shell's `THEME`, palette and fonts from `src/game/`. Decisions: D-002.
**Why:** the design's phone rules say: "A full 8×8 isometric board in portrait leaves tiles about 45 px wide and 22 tall, which is too small to tap reliably." Players must always know what the storm will do, what the Drowned will do, and what their move will cause.

**Goal:** the battle HUD, readable without a manual and phone-first.

**Items**
1. **Almanac card:** the current card and the next one, with name, glyph, plain-words effect and its band. This is the most prominent element after the board.
2. **Storm-glass:** 7 marks that tick down on each house hit (`houseHit` event), and refill on a clean battle.
3. **Unit cards:** each wright's HP, moved and acted state, abilities and upgrades. Tapping a Drowned shows its intent in words.
4. **Ability bar:** large tap targets of at least 44 px. Hovering an ability raises `hoverAbility` so the board can preview it.
5. **Preview readout:** a plain-words summary from `Preview`, for example "Kills 2 · house safe · Wren takes 1". The end-turn forecast says "If you end now: 1 house hit".
6. **Controls:** end turn (it confirms if the forecast shows a house hit), undo move, rewind (Stillwater), skip while busy, and pause.
7. **Turn banner:** the phase steps (Telegraph, Almanac, your move, weather, the Drowned act, surface) as short banners on `step` events.
8. **Inspect:** a tooltip card for tiles and units (what wet ground, ice and spawn marks do), with long-press on touch.
9. **Layout:** landscape-first per the design's mobile rules, with nothing covering the board's centre. Must work at 1280×720, 667×375 and 375×667 (portrait shows a "turn your phone" hint or a usable fallback, per the design).
10. **Win, loss and result panel** for the battle: glass left, houses saved, and Continue.
11. **Dev scene** `?scene=hud`: the HUD over a stand-in board, driven by a fixture `GameState` from `src/rules/situations/fixtures.ts`, with buttons to fire sample events and previews.

**Done when:** `pnpm check` and `pnpm build` pass, screenshots at the three sizes are in `docs/design/screens/local/hud/` and read cold, nothing overflows (use `exposeOverflows` from `src/game/dev.ts`), and everything is committed.

**Hand back:** the `## Log` plus a reply.

## Log

### Files
- `src/ui/index.ts`: entry point, exports `createUi` and the types listed below.
- `src/ui/hud.ts`: the HUD layer.
- `src/ui/words.ts`: player copy, taken from `loadContent()` (units, abilities, upgrades, `text.*`).
- `src/ui/readout.ts`: turns a `Preview` into readout words.
- `src/ui/glyphs.ts`: inline SVG icons.
- `src/ui/layout.ts`: layout forms.
- `src/ui/styles.ts`: CSS, scoped by form factor.
- `src/ui/testing.ts`: `battleOf(situation)` for tests and the dev scene.
- Tests: `src/ui/{words,readout,hud}.test.ts`. The HUD test runs under happy-dom on a real `createOverlay`.
- `src/scenes/dev/hud.ts`: the dev scene.

### Route
`?scene=hud` (dev only).
- By default it starts Millrace through the real rules: `createRules(loadContent())` and `setupForMap(content, 'millrace', {seed:'hud'})`. It auto-deploys the wrights with `legalActions` and `applyAction`, then plays the real events in groups split at each `step`.
- Tap a wright to select it, then tap a dashed tile to move.
- Choose an ability, then tap a target: the first tap shows `previewAction`, the second tap applies it.
- End turn is two taps. While it is armed it shows `forecastTurn`, and `setForecast(forecastTurn)` runs after every settle.
- Undo move, Stillwater (rewind) and end turn go through `applyAction`.
- `?situation=1-9` loads a hand-built situation instead.
- The Dev button and `window.__swHud` expose:
  - `fire(endTurn|preview|commit|move|millrace|banner|won|lost|busy|help|noHelp|inspectDrowned)`
  - `situation(n)`, `millrace(seed)`, `select`, `tap(x,y)`, `inspect`, `state()`, `busy()`, `log`
- Only `banner`, `won` and `lost` are synthetic.

### Contract signatures
```ts
export const createUi = ((ctx: SwCtx, opts?: HudOptions): HudLayer => createHud(ctx, opts)) satisfies CreateUi;
export type HudBus = 'master' | 'music' | 'sfx';
export interface HudAudio { readonly muted: boolean; setMuted(m: boolean): void; volume(bus: HudBus): number; setVolume(bus: HudBus, v: number): void }
export interface HudOptions { audio?: HudAudio }
export type HudExtra = { kind: 'continue' } | { kind: 'quit' } | { kind: 'resume' } | { kind: 'speed'; speed: 1 | 2 };
export interface HudLayer extends UiLayer {
  onExtra(fn: (e: HudExtra) => void): () => void;
  setForecast(p: Preview | null): void;   // end-turn forecast line
  setHelp(text: string | null): void;     // at most one help line (D-014)
  setSpeed(s: 1 | 2): void;
}
```

### Verified
- `pnpm check`: 32 files and 277 tests pass. `pnpm build` and check-dist are ok.
- Screenshots are in `docs/design/screens/local/hud/`, all read cold:
  - Sizes: 844×390, 667×375, 390×844, 1280×720, and an 844×390 notch emulation.
  - States at each size: idle, real preview ("Kills 1 · houses safe"), the real weather step after end turn, pause, and result.
- `__swOverflows()` is empty at every size, and no page errors were logged.
- The real forecast shows "If you end now: 2 houses hit".
- Tap targets are at least 44 px. There are no hover styles.
- Rails are inset by the engine safe area, the same source as `--sw-safe-*`.

### Assumed
- `HudAudio` matches the audio lane's `createAudioLayer` handle. The dev scene passes it in, and it typechecks.
- The battle scene will split events at `step` the same way the dev scene does.

### Proposed decisions
- The next Almanac card stays sealed ("Drawn at the start of next turn").
- End turn takes two taps on touch. A mouse click skips the confirm when the forecast is safe.
- Ability previews start from `chooseAbility`.
- Primary buttons are bone, not lamp. The lamp glow is kept for houses.

### Requests
- C11: add UiIntent kinds continue, quit, resume and speed (or adopt `HudExtra`).
- C11: add `opts.audio` to `CreateUi`, and `setForecast` and `setHelp` to `UiLayer`.
- Palette: add the wright colours to `PALETTE`. They are local in words.ts for now.
- Content: add a short line for each ability (e.g. "2, chains in water"). The ability short text is local for now.

### Open issues
- In portrait, the forecast line under end turn is hidden for space. The forecast should probably show in the readout strip there.
- The inspect card can cover the bottom edge of the board in phone landscape.
- The portrait stand-in board leaves empty space. The real board scene will size itself.
- The help line shows while the Drowned step banner plays. It should probably be hidden while the HUD is busy.

### Pass 2 (D-021: the HUD owns the pause and result panels)

#### What landed
- `src/ui/layout.ts`: the phone-landscape rails are narrower: `frac 0.165`, `min 128`, `max 150`. That is about 139 px each at 844 wide (it was about 186) and 128 px at 667, so the board gains about 94 px of width at 844. Every button keeps a 44 px target.
- `src/ui/styles.ts`: compact styles for the narrow rails. Turn, pips, undo and Stillwater (word over sub-line, no icon), End turn and the glass label are smaller. The inspect card is solid deep sea. In landscape the result panel's stats sit in two columns. The portrait End turn is wider and keeps to one line.
- `src/ui/hud.ts`:
  1. **Portrait forecast.** With nothing else on the line, the readout line under the board falls back to "If you end now: …". When a help line holds that strip, the End turn button's sub-line carries it instead ("2 houses hit" / "Houses safe").
  2. **Inspect card.** When there are rails (phone landscape, tablet, desktop), it sits in the left rail: under the storm-glass if it fits above the ability bar, else over the top of the rail. There it covers the Almanac and glass whole, and they come back when it closes. In portrait it spans the board's width at the foot of the free space. No board tile is covered at any of the four viewports.
  3. **One message (D-014).** `readMode()` picks the single thing the readout line shows, in order: action preview, armed forecast, help, then (portrait only) the passive forecast. Help is hidden while busy or while a turn banner is up, and comes back when the banner ends. The rail hint "Tap a wright to act" also steps aside while busy, during a banner, and when a help line is up.
  4. **Result panel (win and loss).** It shows glass lost (`stats.housesHit`), glass left (`run.glass` when there is a run, else `battle.glass`), houses saved, Drowned sunk and health lost. When the same `play()` batch carries `glassRestored`, it adds a mending line ("The glass mends N"). It has Continue and Quit to title. The panel opens after the whole event batch, so the run's mending, which follows `battleWon`, is counted.
  5. **Pause panel.** Resume, Drowned act speed (1× / 2×), Sound on/off, Volume / Music / Effects, and Quit to title. Opening it disarms a pending End turn confirm.
  6. **Saved speed.** The Drowned-act speed persists through the engine save store under its own key, `thunderclap:squallwright:hud` (`HUD_SAVE`), with `{ speed: 1 | 2 }` and version 1. This is the same store the audio mixer uses (D-016).
- `src/ui/hud.test.ts`: tests for saved speed, pause controls, help hidden during a banner, the result panel on a win (with mending) and on a loss, and Continue and Quit. 31 UI tests.

#### Contract additions (additive to the adopted surface)
```ts
export interface HudOptions { audio?: HudAudio; storage?: StorageLike | null }  // storage: tests only
export interface HudSettings { speed: 1 | 2 }
export const HUD_SAVE = { game: 'squallwright', slot: 'hud' } as const;
export interface HudLayer extends UiLayer {
  // …as before, plus:
  readonly speed: 1 | 2;          // the saved Drowned-act speed: read once at battle start
  setSpeed(speed: 1 | 2): void;   // now also saves
}
```

#### What battle must handle from `onExtra`
- `{ kind: 'continue' }`: from the result panel, on a win or a loss. The panel has already closed. Advance the run: reward on a win, run over on a loss.
- `{ kind: 'quit' }`: from the result or pause panel. Go to the title. The run is already saved.
- `{ kind: 'resume' }`: the pause panel closed, whether by the Resume button, Escape or the backdrop. Unpause playback.
- `{ kind: 'speed', speed }`: the player changed the Drowned-act speed. The HUD has already saved it. Apply it to Drowned-act playback.

Also: the `UiIntent` `pause` (raised when the panel opens) should pause playback. At battle start, read `hud.speed`. Battle must not open its own pause or result panels.

#### Verified
- `pnpm check`: 39 files and 306 tests pass. `pnpm build` and check-dist are ok.
- In `?scene=hud`, screenshots at 844×390, 667×375, 390×844 and 1280×720 are in `docs/design/screens/local/hud/` (`*-before.png` is pass 1). Each viewport has idle, banner plus help, help, preview, inspect, armed forecast, pause, won and lost. I read them cold.
- `__swOverflows()` is empty in every state at every size, and there were no page errors.

#### Assumed
- That rules-core's D-020 mending emits `glassRestored` in the same event batch as `battleWon`, as `settleBattle` does today. If it lands in a later batch, the panel shows the glass before mending.

#### Requests
- None outside my files for this pass. The pass-1 requests still stand: wright colours in `PALETTE`, and short ability lines in content.

### 2026-12-15: Begin in deploy, `openPause()`, Escape focus

**Landed**
- `src/ui/hud.ts`:
  - In the deploy phase, End turn reads **Begin**. It is enabled whenever the scene is not playing events (confirmDeploy is always legal in deploy, R-3/R-13.4). One tap raises `{ kind: 'endTurn' }`, on touch and mouse alike, because a deploy has no risk. There is no arm, no forecast and no hover preview. While events play it reads Skip, as before.
  - `openPause()` on `HudLayer`. It is the very function the Pause button calls: it disarms End turn, raises `{ kind: 'pause' }` and opens the panel.
  - The Almanac before turn 1 now reads "No card yet · First draw at turn 1". The short line and the Next line are hidden. Before, it said "Drawn each turn" twice, plus a Next line.
- `src/scenes/battle.ts` (granted for this task): the scene's own Begin button (testid `begin`), its CSS and `showBegin` are deleted. `openPause()` calls `ui.openPause()` instead of clicking `.sw-turn button[aria-label="Pause"]`. The blur-after-click workaround is deleted, because the engine's `buttonKeys: ['Escape']` (502ebd4) covers it. The scene's `endTurn` intent already mapped to `confirmDeploy` in deploy, so the dispatch path is unchanged.
- `tests/e2e/battle.spec.ts` (granted): `HUD.begin` is now the End turn button with the text "Begin". There is a new desktop test, "Escape still steps back and pauses after a HUD button is clicked": with focus left on the Bolt button, Escape clears the ability, then the unit, then opens pause, then closes it. A new "deploy with Begin" screenshot is taken at all four viewports.
- `src/ui/hud.test.ts`: Begin in deploy is one tap and goes back to End turn in the player phase. `openPause` raises pause, and its panel resumes.

**Contract (additive)**
```ts
export interface HudLayer extends UiLayer {
  // …as before, plus:
  openPause(): void; // same as the Pause button: raises { kind: 'pause' }, panel says resume on close
}
```

**Verified**
- `pnpm check`: 333 tests. `pnpm build` passes, and check-dist is ok.
- e2e battle + smoke + mobile, under the lock: 36 passed. The bot battle on seed 5 was won in 27.1 s.
- I read the screenshots cold: `docs/design/screens/local/battle/{844x390,390x844}-{deploy,pause}.png`. Begin sits where End turn is, in cream, and is clearly the next step. The help line says "then Begin", which matches. Pause opened by Escape shows the full panel at both sizes.

**Not done**
- Short ability lines: `content.abilities[id].short` is not on main (checked at 171fd5e), so the ability text is unchanged.

**Open / Requests**
- **board:** the help line says "Place your wrights on the lit tiles", but in the deploy screenshots the deploy tiles don't read as lit. Two cream tiles stand out, and the wrights' own tiles look plain. Either the board marks deploy tiles more clearly, or I change the help to "Tap a wright, then a tile to move it, then Begin."
- In deploy, Undo and Stillwater show as disabled. They are harmless, but they could be hidden until turn 1. I left them as they are, for a stable layout.
