# Stormwright: architecture and contracts

Status: **accepted by the PM (D-011, 2026-12-15).** The contracts
(C1–C11) are PM-owned: lanes propose changes under Requests, they don't make them.

Companions: [rules.md](rules.md) (what the rules do), [`src/rules/types.ts`](../src/rules/types.ts)
(the types), [DECISIONS.md](DECISIONS.md) (D-004 pure rules, D-006 Daily Squall).

---

## 1. Module map

| Folder | What it is | Owner (wave 1, likely) | Engine | DOM |
|---|---|---|---|---|
| `src/rules/` | The pure rules: state, actions, events, rng, AI. Runs in Node. | rules-core | never | never |
| `src/content/` | Data: units, abilities, upgrades, maps, regions and decks, as JSON plus a typed loader. | content-reedwater | never | never |
| `src/game/` | The shell: engine options, palette, fonts, styles, routes (foundation). | PM | yes | yes |
| `src/game/controller/` | The battle and run controller: holds `GameState`, history, undo, the preview cache, saving, and the event queue the view plays. No DOM, no render. | battle | `save` only | never |
| `src/scenes/` | Scenes on the engine stack: title, battle, run map, dev scenes. Wires controller → render/ui/fx/audio and input → controller. | battle | yes | yes |
| `src/render/` | The diorama: board, tiles, units, telegraphs, camera. Draws a state; plays events. | board | yes | canvas |
| `src/fx/` | Weather and impact effects (rain, gust, frost, lightning arcs, splashes). | board / fx | yes | no |
| `src/ui/` | HUD and panels: Almanac card, storm-glass, unit cards, preview readout, run screens. | hud | `ui` kit | yes |
| `src/audio/` | Sound and music cues keyed by event type. | audio | `audio` | no |
| `src/stormwatch/` | The optional hub (D-006). Off by default (`null` URL). | later | network entries only | no |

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

Rules, enforced by `scripts/check-boundaries.mjs` and the compilers:

1. `src/rules/` imports only `src/rules/` and `import type` from `src/content/`. No packages, no
   engine, no DOM, no clock, no `Math.random` (D-004; `tsconfig.rules.json` has no DOM lib).
   In practice the content **types** live in `src/rules/types.ts` (`Content`, `UnitDef`, `MapDef`…)
   and content imports them, so rules never needs content at all.
2. `src/content/` imports only `src/content/` and `src/rules/types.ts`.
3. `render`, `fx`, `ui` and `audio` may import `rules/types.ts` (types only) and `game/`, but never
   call `applyAction` and never import the controller. They draw what they are given and play
   events; they never re-derive a rule (CLAUDE.md: "the board tells the truth").
4. Only `controller` calls the rules API. Only `scenes` import `controller`.
5. Only `stormwatch` touches the network entries; only `controller` touches the save store.

## 3. Contracts

| # | Contract | Where | Shape |
|---|---|---|---|
| **C1** | The state and action types | `src/rules/types.ts` | `GameState`, `BattleState`, `RunState`, `Unit`, `Tile`, `Action`, `Intent`, `AlmanacCard`; all plain JSON data |
| **C2** | The rules API | `src/rules/index.ts` (wave 1) | `createRules(content: Content): RulesApi` (below) |
| **C3** | Seeded randomness | `src/rules/rng.ts` | `createRng`, `fork`, `nextU32`, `nextInt`, `nextFloat`, `pick`, `pickWeighted`, `shuffle`, `cloneRng`, `dailySeed`; golden stream frozen by `rng.test.ts` |
| **C4** | The exact rules | `docs/rules.md` | R-1 … R-15; changes go through the PM |
| **C5** | Events | `GameEvent` in `types.ts` | Ordered list returned by every action; the only input to animation |
| **C6** | Content | `Content` in `types.ts`; data in `src/content/data/` | `units`, `abilities`, `upgrades`, `maps`, `regions` |
| **C7** | Situations | `src/rules/situations/fixtures.ts` | `SITUATIONS: Situation[]`, `setupOf(situation, line): BattleSetup` |
| **C8** | Save format | controller | `{ version: 1, state: GameState }` in the engine save store |
| **C9** | Import boundaries | §2; `scripts/check-boundaries.mjs` | |
| **C10** | Controller API | `src/game/controller/` | §5 |
| **C11** | View layers | `src/game/view.ts` (PM-owned, types only) | `RenderLayer`, `FxLayer`, `UiLayer`, `AudioLayer`, `Pick`, `UiIntent`; the scene drives them |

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

```ts
interface Controller {
  readonly state: GameState;
  dispatch(action: Action): GameEvent[];      // apply, record history, save; returns events
  preview(action: Action): Preview;           // cached
  forecast(): Preview;                        // cached
  legal(): Action[];                          // cached
  canUndoMove(unit: UnitId): boolean;         // from legal()
  subscribe(fn: (events: GameEvent[], state: GameState) => void): () => void;
}
```

- **History.** The controller keeps the list of `(action, events)` since the battle started, for
  the dev log and replay tests. Undo is never a controller pop: `undoMove` and `rewind` are rule
  actions (R-13), so they are saved and seeded like everything else.
- **Preview cache.** It is keyed by the state object's identity plus `JSON.stringify(action)`, and cleared on
  every dispatch. `forecast()` and `legal()` are cached by state identity alone. Hover never recomputes.
  `seq` alone is not a safe key, because it repeats after `undoMove` and `rewind` (D-017).
- **Replays.** A battle is reproducible from `(BattleSetup, actions[])`. Wave 1 tests rely on it.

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

- One slot through the engine save store (`createSaveStore({ game: 'stormwright', slot: 'run',
  version: 1, defaults, schema, migrations })`). Nothing else touches storage (CLAUDE.md 7).
- The payload is `{ version: 1, state: GameState }`. `GameState.version` is the rules-state version
  (also 1). Because all of `GameState` is plain data and includes the rng streams and `turnStart`,
  saving after **every** dispatch makes a reload resume exactly mid-turn, Stillwater included.
- A rules change that alters `GameState`'s shape bumps the version and adds a migration. If no
  migration is possible, the run is dropped with a note to the player (never crash on old saves).
- The golden RNG stream is part of the save contract: changing `rng.ts` output invalidates saves
  and the Daily Squall, so `rng.test.ts` freezes it.
- Settings (volume, reduced motion) use a separate slot so wiping a run never loses them.

## 8. Requests this document makes

- `src/game/controller/` sits inside the shell folder (the brief names `game` as the controller). The
  boundary script should hold it to rules, content and the engine `save` entry, with no DOM.
- `src/rules/index.ts` (the `createRules` implementation) is wave 1's (rules-core).
