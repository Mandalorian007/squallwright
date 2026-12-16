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
