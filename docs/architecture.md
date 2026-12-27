# Squallwright: architecture and contracts

Status: **accepted by the PM (D-011, 2026-12-15),** with the additive amendments of D-021 (view
contract), D-023 (tutorial highlights), D-024 (the Bay region), D-025 (HUD insets, offline, title
backdrop) and D-026 (boss fields, boss tuning, the flash governor, ship) folded in. Brought up to
date with main by the rulesdoc lane and again by the rules3 lane: where this document and the code
disagreed, the code was taken as the truth (see [`archive/workstreams/rulesdoc.md`](archive/workstreams/rulesdoc.md)
and [`archive/workstreams/rules3.md`](archive/workstreams/rules3.md)). The contracts (C1–C12) are PM-owned: lanes
propose changes under Requests, they don't make them.

Companions: [rules.md](rules.md) (what the rules do), [`src/rules/types.ts`](../src/rules/types.ts)
(the types), [DECISIONS.md](DECISIONS.md) (D-004 pure rules, D-006 Daily Squall).

---

## 1. Module map

| Folder | What it is | Lanes so far | Engine | DOM |
|---|---|---|---|---|
| `src/rules/` | The pure rules: state, actions, events, rng, AI, the run, the region bosses (`bosses.ts`). Runs in Node. | rules-core, run-flow, bosses, bosstune | never | never |
| `src/rules/situations/` | The scenario fixtures: the nine situations (`fixtures.ts`) and the four boss scenarios, 101 to 104 (`boss-fixtures.ts`). | rules-core, bosses, bosstune | never | never |
| `src/content/` | Data: units, abilities, upgrades, maps, regions, decks, words, as JSON plus a typed loader and validator. | content, regions, words, bosstune | never | never |
| `src/game/` | The shell: engine options (`engine.ts`, `SwCtx`), palette, fonts, styles, dev routes (`routes.ts`), the test probe (`dev.ts`), the dev perf probe (`perf-probe.ts`), the web app manifest and icon (`manifest.ts`), the view contract (`view.ts`), mobile helpers (`mobile.ts`). | foundation, PM, perf | yes | yes |
| `src/game/controller/` | The controller: holds `GameState`, history, the preview cache and the run save; the bot and replays. No DOM, no render. | controller, bot | `save` only | never |
| `src/game/a11y/` | Colour, flash and reduced-motion helpers. | a11y | no | some |
| `src/game/daily/` | The Daily Squall (D-014, D-023): setup, result, record (its own save slot), share text, the result card, the inert Stormwatch report. | daily | `save` | some |
| `src/game/tutorial/` | The in-battle tutorial cues and progress (pure; the scene makes its save store). | tutorial | no | no |
| `src/game/offline/` | The offline worker (`sw.ts`), what the build needs to write it into `dist/sw.js` (`build.ts`), its registration (`register.ts`, production only) and the touch icon (`icon-png.ts`). §11. | offline | no | worker |
| `src/scenes/` | Scenes on the engine stack (§9): `title.ts`, `battle.ts` (a composer; its parts are in `battle/`, see docs/cookbook.md "Where battle-scene things live"; with `battle-model.ts`, the pure input model; `event-queue.ts`; `event-shadow.ts`, the dev check of §4.1; `gestures.ts`; `battle-deps.ts`, its collaborators), the run scene and its screens (`run/`), the title backdrop (`title-art/`), the helpers between scenes (`flow.ts`) and the dev scenes (`dev/`, dev builds only). Wires controller → render/ui/fx/audio and input → controller. | battle, run-flow, title-art, integrate | yes | yes |
| `src/render/` | The diorama: board and terrain, units (`units/`), the board overlays (`overlays.ts`, §8), camera, playback timing. Draws a state; plays events. | board, board2, units | yes | canvas |
| `src/fx/` | Weather and impact effects (rain, gust, frost, bolts and arcs, particles, lights, the lingering effects in its own `overlays.ts`), the flash governor (`flash.ts`, D-026), the reduced-effects budget (`budget.ts`), and `beats()`, the event grouping playback uses (D-021). | fx, fx2 | yes | no |
| `src/ui/` | HUD and panels: Almanac card, storm-glass, unit cards, preview readout, pause and result panels, words. | hud, hud2, hud3, words | `ui` kit, `save` | yes |
| `src/audio/` | Sound and music cues keyed by event type; the mixer persists itself. | audio, music | `audio` | no |
| `src/stormwatch/` | The optional hub (D-006). Off by default (`null` URL). | daily | network entries only | no |
| `scripts/` | The checks (§12): boundaries, public, dist, the gate and its e2e lock, the live smoke; the balance and soak runs and `perf/`. | foundation, ship, perf | never | never |

## 2. Who imports whom (C9)

```
            rules  <──type── content            (rules may `import type` from content; content
              ^                 ^                 imports only content and rules/types.ts)
              |                 |
          controller ───────────┘               (controller: rules + content + engine `save`)
              ^
              |
           scenes ──> render, fx, ui, audio      (scenes wire everything together)
              |          |    |   |    |
              └──────────┴────┴───┴────┴──> game (shell: palette, styles, engine options)
                                         rules/types.ts is importable by everyone
```

The boundaries, as `scripts/check-boundaries.mjs` enforces them (its rules 1–8, run by `pnpm check`)
together with the compilers (`tsconfig.rules.json` checks `src/rules/` with no DOM library):

1. The engine is reached only through its public entry points: `@thunderclap-engine/engine` or a
   subpath in its package `exports`. No deep `dist/` or `src/` import, no `node_modules` path.
2. `src/rules/` imports only `src/rules/` and `import type` from `src/content/`. No packages at all,
   the engine included. Rules tests may also import vitest, node builtins and content values.
   In practice the content **types** live in `src/rules/types.ts` (`Content`, `UnitDef`, `MapDef`…)
   and content imports them, so rules never needs content at all.
3. `src/rules/` (outside tests) reads no clock, no unseeded randomness and no browser global
   (`Math.random`, `crypto`, `Date.now`, `new Date`, `performance`, `window`, `document`,
   `navigator`, `globalThis`, storage, timers) (D-004).
4. `src/content/` data files import only `src/content/` and `src/rules/types.ts`, never the engine.
5. No game file outside tests touches `localStorage` or `sessionStorage`: saves go through the engine
   save store.
6. Only `src/stormwatch/` imports the engine's network entries (`stormwatch`, `events`, `net`,
   `analytics`), and no game file outside tests opens a connection by hand (`fetch`,
   `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `RTCPeerConnection`), `src/stormwatch/`
   included. `fetch` is caught in every form: a call, a member, destructuring, an alias. The one
   named exemption is the offline worker (below).
7. `src/game/controller/` imports only itself, `src/rules/`, `src/content/` and the engine's `save`
   entry, and (outside tests) touches no DOM.
8. The presentation (`render`, `fx`, `ui`, `audio`) and `rules`, `content`, `stormwatch` never import
   the controller: only scenes and the app entry drive it.

Not enforced by the script, but the same contract: `render`, `fx`, `ui` and `audio` draw what they
are given and play events; they never call `applyAction` or re-derive a rule (CLAUDE.md: "the board
tells the truth").

**The offline worker's exemption.** D-025 lets the worker's same-origin `fetch` past rule 6, by
name and only there. The script holds the list: `NETWORK_EXEMPT` names `src/game/offline/sw.ts` and
why. An exempt file may use `fetch` and nothing else: the other connections stay forbidden in it.
The check fails if an exempt file is gone, so the list can't go stale. The worker only ever fetches
GET requests on its own origin, under its own scope (§11).

## 3. Contracts

| # | Contract | Where | Shape |
|---|---|---|---|
| **C1** | The state and action types | `src/rules/types.ts` | `GameState`, `BattleState`, `RunState`, `Unit`, `Tile`, `Action`, `Intent`, `AlmanacCard`; all plain JSON data |
| **C2** | The rules API | `src/rules/index.ts` | `createRules(content: Content): RulesApi` (below) |
| **C3** | Seeded randomness | `src/rules/rng.ts` | `createRng`, `fork`, `nextU32`, `nextInt`, `nextFloat`, `pick`, `pickWeighted`, `shuffle`, `cloneRng`, `dailySeed`; golden stream frozen by `rng.test.ts` |
| **C4** | The exact rules | `docs/rules.md` | R-1 … R-15, the region bosses in R-11.7–R-11.7f, the spawn cycle and cap in R-11.3b; changes go through the PM |
| **C5** | Events | `GameEvent` in `types.ts` | Ordered list returned by every action; the only input to animation |
| **C6** | Content | `Content` in `types.ts`; data in `src/content/data/` | `units`, `abilities`, `upgrades`, `maps`, `regions` (the Bay included, D-024), words |
| **C7** | Situations | `src/rules/situations/fixtures.ts`, `boss-fixtures.ts` | `SITUATIONS: Situation[]` (1–9), `BOSS_SITUATIONS: Situation[]` (101–104), `setupOf(situation, line): BattleSetup` |
| **C8** | Save format | `src/game/controller/save.ts` | `{ version: SAVE_VERSION (1), state: GameState \| null }` in the engine save store, slot `run` |
| **C9** | Import boundaries | §2; `scripts/check-boundaries.mjs` | |
| **C10** | Controller API | `src/game/controller/` | §5 |
| **C11** | View layers | `src/game/view.ts` (PM-owned, types only) | `ViewLayer`, `RenderLayer`, `BoardCameraControl`, `FxLayer`, `UiLayer`, `AudioLayer`, `Pick`, `UiIntent`, `HudPart`, `ScreenInsets` and the four factories; §8 |
| **C12** | Title backdrop | `src/scenes/title-art/index.ts` | `mountTitleBackdrop(ctx, opts?): TitleBackdrop`; §10 |

### C2: the rules API (exact signatures)

```ts
export const createRules: CreateRules; // (content: Content) => RulesApi

interface RulesApi {
  newRun(opts: { seed: string; mode: 'standard' | 'daily'; date: string | null }): GameState;
  newBattle(setup: BattleSetup): BattleState;
  applyAction(state: GameState, action: Action): ApplyResult; // { state, events }
  previewAction(state: GameState, action: Action): Preview;   // ApplyResult + summary
  forecastTurn(state: GameState): Preview;                    // endTurn on a copy, Fog redacted
  legalActions(state: GameState): Action[];                   // canonical order (R-13.4)
}
```

All of them are pure: they never mutate their arguments (the state is cloned with
`structuredClone` or built immutably), read no clock and use no randomness except the seeded
streams inside the state. `applyAction` on an illegal action **throws** a `RangeError` naming the
action; the controller only sends actions from `legalActions` (or validated input), so a throw is
a bug. `CLAUDE.md`'s shorthand `applyAction(state, action)` is this function after
`createRules(content)` has bound the content once (P-34).

## 4. The event-to-animation pipeline

```
input ──> scene ──> controller.dispatch(action)
                        │ rules.applyAction(state, action) -> { state', events }
                        │ push history, save, invalidate preview cache
                        ▼
                    event queue  ──> scene.play(events) ──> render / fx / ui / audio
                        │                 (input LOCKED until the queue drains)
                        ▼
                    view settles on state' (render.sync(state'))
```

1. **One source of truth.** The controller swaps in the new state **at once**; the view lags
   behind, playing the events. When the queue drains, the view calls `sync(state)` and must
   already match it; a mismatch is logged in dev builds (a P0: the events didn't tell the truth).
2. **Input lock.** While events play, game input is locked (moves, abilities, end turn, undo).
   Camera, pause, and "skip" stay live. Skip fast-forwards: every remaining event is applied
   instantly, then `sync`.
3. **Timing per event** (render owns the numbers; these are the defaults): `step` 0.4s banner ·
   `move`/`enemyMove` 0.12s per tile · `push`/`slide` 0.15s per tile · `bump` 0.2s · `strike` 0.25s
   · `chain` 0.06s per depth (all segments of a depth together) · `damage` 0.3s overlapping the next
   · `death`/`fall`/`eaten` 0.4s · `houseHit` 0.5s with the glass ticking · `weather` 0.6s ·
   `freeze`/`thaw`/`tile` 0.25s · `intent`/`spawnMarked` 0.2s · everything else 0. Events of one
   chain depth, or one `wet` batch, play together.
4. **Audio and fx** subscribe to the same event stream by type; they never look at state.
5. **Previews don't animate.** Hovering an action draws its `Preview` statically: chain tiles,
   push arrows, damage numbers, house hits, a summary. The end-turn forecast draws the same way.

## 5. The controller (C10)

`src/game/controller/controller.ts`, exported from `src/game/controller/index.ts`:

```ts
function createController(rules: RulesApi, opts?: ControllerOptions): Controller;

interface Controller {
  readonly state: GameState;
  dispatch(action: Action): GameEvent[];      // apply, record history, save; returns events
  preview(action: Action): Preview;           // cached until the next dispatch
  forecast(): Preview;                        // cached until the next dispatch
  legal(): Action[];                          // cached until the next dispatch
  canUndoMove(unit: UnitId): boolean;         // from legal()
  subscribe(fn: Listener): () => void;        // Listener = (events, state) => void
  readonly history: readonly HistoryEntry[];  // { action, events } since the last reset
  isLegal(action: Action): boolean;
  reset(state: GameState): void;              // a new run or battle: clears history and caches, saves
}

interface ControllerOptions {
  save?: RunSave | null;          // where to save after every dispatch; absent: no saving
  initial?: GameState;            // absent: resume from `save`, else EMPTY_STATE
  warn?: (msg: string) => void;   // dev warnings; console.warn in dev builds only
}
const EMPTY_STATE: GameState;     // { version: 1, run: null, battle: null }
```

- **History.** The controller keeps the list of `(action, events)` since the last `reset`, for the
  dev log and replay tests. Undo is never a controller pop: `undoMove` and `rewind` are rule
  actions (R-13), so they are saved and seeded like everything else.
- **Preview cache.** Previews are keyed by `${battle.seq}|${JSON.stringify(action)}` and the whole
  cache is checked against the identity of the state it was made for, so it never serves another
  state (`seq` alone repeats after `undoMove` and `rewind`, D-017). `forecast()` and `legal()` are
  cached the same way. Every dispatch and every `reset` clears it. Hover never recomputes.
- **Saving** (`save.ts`): `createRunSave(opts?)` opens the run slot; `resume(save)` returns the saved
  state or a `ResumeMiss` (`none`, `version`, `invalid`); `writeSave(save, state)` and
  `discard(save)`. A save of another version is discarded with a dev warning.
- **Replays and the bot.** A battle is reproducible from `(BattleSetup, actions[])` (`replay.ts`:
  `replay`, `battleState`). The bot (`bot.ts`: `chooseBotAction`, `scoreAction`, `scorePreview`,
  `threatOf`) picks from `legal()` using previews only. The controller's tests run on the real
  rules, with seeded battles on content maps from `test/fixtures.ts`.

## 6. Content: JSON location and loading (C6)

- Data lives in `src/content/data/` as JSON: `units.json`, `abilities.json`, `upgrades.json`,
  `regions.json`, and `maps/<region>/<map-id>.json` (one `MapDef` each).
- `src/content/index.ts` imports them statically (Vite bundles them, no fetch), assembles a
  `Content` object, and validates it once at startup: every id referenced exists, every map is
  8×8 (situations aside) with legal chars, deploy has 3+ tiles, unit stats are positive, decks have
  at least one card. A failure throws with the path to the bad field. Tests call the same validator.
- The rules never import content values; the scene calls `createRules(content)` once and hands the
  API to the controller.

## 7. Save format and versioning (C8)

- The run lives in one slot through the engine save store (`createSaveStore({ game: 'squallwright',
  slot: 'run', ... })`, `createRunSave` in `src/game/controller/save.ts`). Nothing touches storage
  directly (CLAUDE.md 7, boundary rule 5).
- The other slots, each its own store so wiping a run never loses them: `hud` (the HUD's settings,
  `HUD_SAVE` in `src/ui/hud.ts`), `daily` (the daily record, `src/game/daily/record.ts`), `tutorial`
  (tutorial progress, `src/game/tutorial/progress.ts`), and the audio mixer, persisted by the engine
  under the game key `squallwright` (`MIXER_KEY` in `src/audio/index.ts`).
- The payload is `{ version: 1, state: GameState }`. `GameState.version` is the rules-state version
  (also 1). Because all of `GameState` is plain data and includes the rng streams and `turnStart`,
  saving after **every** dispatch makes a reload resume exactly mid-turn, Stillwater included.
- A rules change that alters `GameState`'s shape bumps the version and adds a migration. If no
  migration is possible, the run is dropped with a note to the player (never crash on old saves).
  A new **optional** field needs no bump: `BattleState.spawnCycle` and `spawnCap` (R-11.3b) were
  added that way, and a save without them plays as before.
- `resume` checks only the outline of a saved state (`looksLikeState`): the version, and that `run`
  and `battle` are objects or null. A save that fails it is discarded (`invalid`).
- **A finished run leaves the slot empty** (PM ruling). When a run is won or lost, its end screen
  is the last of it: `src/main.ts` discards the slot as the run scene opens on that state
  (`runOver`), and that scene's controller gets no save, so nothing writes it back. A discarded
  slot holds `{ state: null }`, which reads as no run (D-018): the title shows no Continue.
- The Daily Squall has no run save. Its record (`DailyRecord { version: 1; days }`, one `DailyDay`
  per UTC date) lives in the `daily` slot.
- The golden RNG stream is part of the save contract: changing `rng.ts` output invalidates saves
  and the Daily Squall, so `rng.test.ts` freezes it.

## 8. The view layers (C11)

`src/game/view.ts` holds the types only; each folder implements one layer and may extend it. The
battle scene builds them and drives them; they never call the rules.

```ts
type Pick = { kind: 'unit'; unit: UnitId; x: number; y: number } | { kind: 'tile'; x: number; y: number };

interface ViewLayer {
  sync(state: GameState): void;                                      // snap, no animation
  play(events: readonly GameEvent[], state: GameState): number;      // one group; its length in s
  update(dt: number): void;
  dispose(): void;
}

interface BoardCameraControl {                     // D-021
  readonly zoom: number;
  focus(tile: { x: number; y: number } | null, zoom?: number): void; // ease; null = whole board
  panBy(dx: number, dy: number): void;                               // drag, CSS px
  zoomAt(px: number, py: number, factor: number): void;              // pinch or wheel
}

interface RenderLayer extends ViewLayer {
  readonly core: RenderCore;                       // the engine's retained core (D-021)
  readonly camera: BoardCameraControl;             // D-021
  tileTop?(x: number, y: number): number;          // D-021: tile-top height, world units
  render(frame: Frame, alpha: number): void;
  pick(px: number, py: number): Pick | null;
  select(sel: { unit: UnitId; reach: readonly Coord[]; targets: readonly Coord[] } | null): void;
  hover(tile: Coord | null): void;
  showPreview(preview: Preview | null): void;
  setSeeThrough(on: boolean): void;
  toScreen(x: number, y: number, height?: number): { px: number; py: number };
  highlight?(tiles: readonly Coord[] | null, unit: UnitId | null): void;   // D-023, D-025
}

interface FxLayer extends ViewLayer { render(frame: Frame, alpha: number): void }

type UiIntent =
  | { kind: 'selectUnit'; unit: UnitId } | { kind: 'chooseAbility'; unit: UnitId; ability: string }
  | { kind: 'cancel' } | { kind: 'endTurn' } | { kind: 'undoMove'; unit: UnitId } | { kind: 'rewind' }
  | { kind: 'skip' } | { kind: 'pause' }
  | { kind: 'hoverAbility'; unit: UnitId; ability: string | null } | { kind: 'hoverEndTurn'; on: boolean };

type HudPart = 'almanac' | 'glass' | 'endTurn' | 'abilities' | 'forecast';   // D-025
interface ScreenInsets { top: number; right: number; bottom: number; left: number }   // D-025

interface UiLayer extends ViewLayer {
  onIntent(fn: (intent: UiIntent) => void): () => void;
  setSelection(sel: { unit: UnitId | null; ability: string | null }): void;
  showPreview(preview: Preview | null): void;
  setBusy(busy: boolean): void;
  inspect(target: Pick | null, state: GameState): void;
  highlight?(part: HudPart | null): void;          // D-023, D-025: tutorial cue outline
  safeInsets?(): ScreenInsets;                     // D-025: what the HUD covers, CSS px
}

interface AudioLayer extends ViewLayer {
  cue(name: 'tap' | 'select' | 'invalid' | 'confirm' | 'cancel'): void;
}

type CreateRender = (ctx: SwCtx) => RenderLayer;
type CreateFx = (ctx: SwCtx, render: RenderLayer) => FxLayer;
type CreateUi = (ctx: SwCtx) => UiLayer;
type CreateAudio = (ctx: SwCtx) => AudioLayer;
```

(`Coord` above is shorthand for `{ x: number; y: number }`; `SwCtx` is `EngineCtx<Action, null>`
from `src/game/engine.ts`.)

The camera interface is `BoardCameraControl` in the code. D-021's text calls it `BoardCamera`; the
code's name stands, and nothing is to be renamed.

**The extensions** (D-021: each folder may extend its layer, the way `SwAudio` extends
`AudioLayer`):

| Layer | Factory | Extension | Adds |
|---|---|---|---|
| render | `createRender(ctx): BoardView` (`src/render/index.ts`) | `BoardView extends RenderLayer` | `renderCore`, a required `tileTop` and `highlight`, `setZoom`, `panBy`, `resetView`, `zoom()`, `tileSizePx()`, `busy` |
| fx | `createFx(ctx, render)` (`src/fx/index.ts`) | `FxLayer` | `beats(events): GameEvent[][]` (`src/fx/beats.ts`) splits one action's events into the groups `play` takes (D-021) |
| ui | `createUi(ctx, opts?: HudOptions): HudLayer` (`src/ui/index.ts`) | `HudLayer extends UiLayer` | `onExtra(fn)` with `HudExtra` = continue, quit, resume, speed, helpTap; `setForecast`, `setHelp`, `speed`/`setSpeed`, `openPause`, a required `highlight` and `safeInsets`. `HudOptions { audio?, storage? }`. `HUD_PARTS` lists the parts in order: almanac, glass, abilities, endTurn, forecast |
| audio | `createAudio(ctx): SwAudio` (`src/audio/index.ts`) | `SwAudio extends AudioLayer` | the mixer, themes and stingers |

The HUD owns the pause and result panels (D-021). The battle scene groups events with `beats()` and
keeps the board inside `safeInsets()`.

**The board overlays and the highlight.** `src/render/overlays.ts` (`Overlays`, drawn by the board
after the terrain and units) is where the board tells the truth before a commit. It draws, flat on
the tiles: the hover; the selected wright's reach and targets (`select`); every Drowned telegraph
from its `intent` in signal (hit tiles, a melee or line arrow, a lob's arc, the Maelstrom's ring,
the Engine's strikes); the spawn marks; the Almanac card's band (hatched for rain, gust and frost);
and the static preview (`showPreview`: chain tiles, pushes, damage, house hits). Nothing in it
animates a result; playback does that.

The tutorial's highlight goes through the same layer: `highlight(tiles, unit)` on the board pulses
the tiles and the unit's footprint, and `highlight(part)` on the HUD outlines one `HudPart`. Both
are optional in C11 and required in `BoardView` and `HudLayer`. The battle scene sets both from the
current cue and clears them with nulls. `src/fx/overlays.ts` is a different thing: the effects that
sit on the board for a while (wet film, rime, ice shells, fog, squall crackle, the whirl).

As of this pass the overlay draws a `line` intent as its `length` tiles in `dir` only. For the
Anchor's chain (R-11.7e) it must draw both ends, each up to its catch, with the drag and any fall;
for the Choir's frost song (R-11.7f) it must show ice, not flood. The board3 and hud4 lanes carry
those (D-026, "Boss tuning": no playtest link goes out before they land).

## 9. The scenes

`src/main.ts` boots the engine and opens the title. Each scene gets the state from the one before;
the run slot mirrors it after every action.

```
title ── New run ──> run scene (choose a region) ──> battle ──> run scene (reward, page, core,
  │                                                              next region) ──> … ──> run's end
  ├── Continue ──> the saved state where it is: its battle, else the run scene       (won or lost)
  └── Daily Squall ──> one battle ──> title (no run, no run save)                     ──> title
```

- **Title** (`createTitleScene(ctx, opts: TitleOptions)`, `src/scenes/title.ts`): the title
  backdrop (§10), New run, Continue when a run is saved, the Daily Squall.
- **Run scene** (`createRunScene(ctx, opts: RunSceneOptions)`, `src/scenes/run/`): every screen
  between battles, as one DOM overlay in the panels layer (`createRunFlow`). The **region map** is
  its `chooseRegion` screen; the others are `reward`, `page` (the guild record after a boss),
  `upgrade` (spend a core), `won` and `lost` (`Screen` in `run/view.ts`, from `screenOf(state)`).
  It draws the stage it is given, offers only the run actions in `controller.legal()`, and
  dispatches through the controller, never the rules. Every choice is two taps (D-012).
  `opts.onBattle(state, events)` fires when an action starts a battle; `onNewRun` and `onQuit` are
  the end screens' buttons. `run/view.ts` holds the pure screen models, `run/copy.ts` the words.
  The region map plays the title theme; reward and core screens play the region's.
- **Battle** (`createBattleScene`, `src/scenes/battle.ts`, `BattleOptions`): `start` is a run's
  battle state, `daily` a Daily Squall setup. It leaves through `onExit`: to the title, to the run
  scene with the run's state, or to a restart.
- **Between scenes** (`src/scenes/flow.ts`): `newRunState`, `firstRunBattle`, `sceneFor(state)`
  (battle or run), `runOver`, `runLabel`, `tutorialMap`.
- **For the tests:** `#app` carries `data-version` (`<version>+<commit>`), `data-ready="true"` once
  the first scene is up, and `data-scene` (`title`, `run`, `battle`, `unsupported`; `dev:<name>` in
  dev builds only).
- **Dev scenes** (`src/scenes/dev/<name>.ts`, `?scene=<name>`): one per lane, no registration, dev
  builds only. `check-dist` fails a build that holds one (§12).

## 10. The title backdrop (C12)

`src/scenes/title-art/index.ts` (D-025, P-title-art-1). The engine updates and renders only the top
scene, so the title scene passes its calls through:

```ts
function mountTitleBackdrop(ctx: SwCtx, opts?: TitleBackdropOptions): TitleBackdrop;

interface TitleBackdropOptions {
  layer?: HTMLElement;   // where the scrim and veil go; default the overlay's hud layer
  seed?: number;         // strike timing seed; default 7
}

interface TitleBackdrop {
  update(dt: number): void;          // from the scene's update
  render(frame: Frame): void;        // from the scene's render; sets the clear colour
  dispose(): void;                   // puts the renderer's core, camera and post back
  readonly ready: boolean;           // GPU parts built and one frame drawn
  readonly debug: { strike(): void; paused: boolean };                 // dev and screenshots
  readonly stats: { readonly onsets: number; readonly flash: number; readonly strikes: number };
}
```

- Mounting lays only a DOM veil and a scrim; the GPU parts are built on the second `update`, and the
  veil fades once their first frame is drawn.
- The flash has at most one onset per 0.5 s: `title-art/flash.ts` keeps its own small governor
  but takes `FLASH_GAP` from `src/fx/flash.ts`, the battle's (D-026). Under reduced motion the camera
  holds still and the flash is halved. Only the lamp windows and the charge bolt glow.
- `update` and `render` allocate nothing.
- `src/scenes/title.ts` mounts it on enter, passes `update` and `render` through, and disposes it
  on exit. The dev route `?scene=title-art` (`src/scenes/dev/title-art.ts`) mounts it with a seed.

## 11. Offline (D-025)

Once the game has loaded, it plays with no network.

- **The worker** (`src/game/offline/sw.ts`, `swMain(scope, config)`). The build writes it into
  `dist/sw.js` as `(<swMain source>)(self, <config>)`, so it is self-contained: no imports, only its
  two arguments.
  - install: precache every built file into one cache named for the build
    (`squallwright-offline-<hash>`).
  - activate: delete this game's older caches, by that prefix, and no other game's (every game on
    the Pages origin shares one Cache Storage).
  - fetch: GET only, this origin only, under the worker's scope only. The page is network first,
    with a 4 s timeout, then the cached `index.html`. A precached file is cache first. Anything
    else is left alone.
  - message `{ type: 'skip-waiting' }`: a waiting worker takes over. Never on its own.
  - It does not claim open pages: the load that installs it stays on the network.
- **The build** (`vite.config.ts`, the `offlineWorker` plugin, with `src/game/offline/build.ts`):
  rasterizes the apple-touch icon to a PNG, lists every built file (no source maps), hashes their
  bytes for the cache name, and emits `sw.js`.
- **Registration** (`register.ts`): `registerOffline()` from `main.ts`, production builds only.
  `onUpdateReady(fn)` tells the title a new build is waiting; its restart sends `skip-waiting`.
- Saves are untouched: they live in the engine save store, which the worker can't see.
- The boundary exemption for the worker's `fetch` is in §2.

## 12. The build and release checks

| Command | What it runs |
|---|---|
| `pnpm check` | typecheck, lint (Biome), `check:boundaries` (§2), `check:public` (no secrets, names, emails or home paths), unit tests |
| `pnpm build` | typecheck, `vite build`, then `check:dist` |
| `pnpm check:dist` | `scripts/check-dist.mjs` against `dist/` (below) |
| `pnpm gate` | `scripts/gate.mjs`: build, check, then the e2e suite under the machine-wide e2e lock. The PM runs it on merged main |
| `pnpm smoke:live` | `scripts/smoke-live.mjs`: the post-push check of the deployed site (below) |

**check-dist** fails the build when `dist/` holds:

- any dev-only code: a `window.__sw…` handle (`__swOverflows` is the one every build has), a dev
  route read, **any** read of the page query (`location.search`, `URLSearchParams`: the shipped
  game reads none), a dev scene's path or chunk, or a `dev:<name>` scene name;
- a build-time global left unreplaced, or no baked version (`<version>+<commit>`);
- a root-absolute URL in `index.html` (Pages serves the game under `/squallwright/`, D-001);
- any address off the game's own origin, Google fonts included. The Stormwatch hub's origin is
  allowed only when `STORMWATCH_HUB_URL` is set, and the dev hub override never.

And it fails unless the offline worker is sound: `dist/sw.js` exists; its precache list names
exactly the other built files, all relative; it falls back to `index.html`; its cache name has this
game's prefix; it has no `importScripts`; its fetch handler keeps the same-origin guard; and the
apple-touch icon is the PNG in `dist/`.

**smoke:live** (`pnpm smoke:live [url] [--expect <commit>] [--headless] [--out <dir>]`, D-026
"Ship", [RELEASE.md](RELEASE.md)) loads the deployed site like a first-time player, in a fresh
Chromium profile with WebGPU, headed by default. It is read-only and defaults to the Pages URL.

- Online: the page boots to the title with real WebGPU and the bundled fonts; every request stays
  on the origin and under the base path; the manifest and its icons load; the worker activates with
  the base path as its scope; Start opens the region map and Set out opens a battle.
- Offline: a reload and a new tab each boot to the title, and reach a battle again.
- Throughout: no console or page error, no failed request, no response of 400 or more.
- `--expect` fails unless `#app[data-version]` carries that commit, so a stale deploy is caught.

It is not part of `pnpm check` or `pnpm gate`: it needs the network and the live site.

## 13. Requests this document makes

None open on the contracts. The two earlier requests have landed: boundary rule 7 holds the
controller to rules, content and the engine `save` entry with no DOM, and `src/rules/index.ts`
implements `createRules`. Doc/code differences found at each pass are listed in
[`archive/workstreams/rulesdoc.md`](archive/workstreams/rulesdoc.md) and
[`archive/workstreams/rules3.md`](archive/workstreams/rules3.md).
