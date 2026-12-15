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
