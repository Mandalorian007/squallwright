# tutorial · Branch: ws/tutorial · Base: main 3992704 · Port: 5420
Owns: `src/game/tutorial/**`, `src/scenes/dev/tutorial.ts` and this doc. Do not edit hud, battle, rules or content. Decisions: D-012, D-014 (Map 1, Millrace, is the tutorial; no timers; at most one help line on screen).

**Goal.** Teach the game inside the first battle, Millrace, without a separate tutorial mode. Within about 5 minutes the player should learn to:
- read the Almanac card;
- read Drowned intents (signal lights);
- move a wright;
- use an ability and see its preview first;
- read pushes and chains;
- watch the storm-glass;
- end the turn.

**Build a pure module, `src/game/tutorial/**`.** No DOM, GPU or engine. Only types from `src/rules` and `src/game/view.ts`.
- `createTutorial(content)` returns an object with `step(state: GameState, events: readonly GameEvent[], ui: {selection, preview}) → TutorialCue | null`.
- `TutorialCue` = `{ id; text (plain words, sentence case, short, world nouns from design.md); highlight?: { tiles?: {x,y}[]; unit?: UnitId; hudPart?: 'almanac'|'glass'|'endTurn'|'abilities'|'forecast' }; dismiss: 'onAction'|'onTap' }`.
- Cues fire once each, in a sensible order, triggered by game moments (first selection, first preview shown, first push, first chain, first houseHit, first spawn mark, and so on), never by timers.
- Seen-cue state is serializable so it can be saved through the engine save store. Provide `load`/`save` helpers that take a SaveStore-like interface (check `src/game/engine.ts` for the real store API).
- Players who have finished Millrace once get no cues. Provide a reset.

**Tests:** vitest that drives real Millrace with `createRules(loadContent())` and `setupForMap`. Script a plausible first-player line (see the controller's bot, `src/game/controller`, for dispatch), and assert the cue sequence, that no cue repeats, and that at most one is active.

**Dev scene, `?scene=tutorial`, `src/scenes/dev/tutorial.ts`:** plays Millrace via the controller and shows the cue text as a simple DOM line, with highlight coordinates printed. The HUD's real `setHelp` will display it later. If registration needs a file you don't own, write a Request.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/tutorial only, never touch main. Hand back: the cue list with triggers, the wiring the battle scene needs (where to call `step`, `setHelp` and highlight), and Requests.

## Log

### 2026-12-15 · wave 2 · tutorial landed

**What landed**
- `src/game/tutorial/cues.ts`: the 15 cues (ids, text, triggers, done/learned predicates, highlights) and helpers `intentTiles(unit)`, `cardTiles(battle, card)`.
- `src/game/tutorial/tutorial.ts`: `createTutorial`, the one-line queue.
- `src/game/tutorial/progress.ts`: the serializable progress and the save-store helpers.
- `src/game/tutorial/index.ts`: the public surface.
- `src/game/tutorial/tutorial.test.ts`: 9 tests on real Millrace (real rules and content, a stand-in scene that mirrors selection and preview, the controller's bot to finish battles).
- `src/scenes/dev/tutorial.ts`: `?scene=tutorial`. No registration needed: main.ts globs `scenes/dev/*.ts`.

**How to see it:** `NODE_ENV=development pnpm exec vite --port 5420 --strictPort`, then `http://localhost:5420/?scene=tutorial` (`&keep=1` keeps saved progress; `&seed=<n>` changes the battle). A flat grid board stands in for the diorama. Tap the help line to dismiss a note. "Bot" plays one action.

**The cues, in teaching order** (when several fire at once they queue in this order; one shows at a time)

| id | Text | Fires on | Goes when | Highlight |
|---|---|---|---|---|
| `deploy` | Your wrights start on the lit tiles. Swap them if you like, then tap Begin. | deploy phase | battle starts | deploy tiles |
| `intents` | Orange shows where each Drowned will strike after your move. Every hit is shown first. | player phase with any Drowned intent | tap / next action | the Drowned aiming at a house; every intent tile |
| `glass` | Each house hit drops the storm-glass by one. The glass is your health for the whole run. | an intent on a house, a preview with a house hit, or a `houseHit` event | tap / next action | `glass`; the threatened (or hit) houses |
| `almanac` | The Almanac shows the weather coming. It hits everyone, before the Drowned act. | a card is posted | tap / next action | `almanac`; the card's band or squall marks |
| `spawns` | New Drowned rise on the marked tiles at the end of the turn. A wright on a mark blocks it, for 1 HP. | visible spawn marks | tap / next action | the marks |
| `select` | Tap a wright to choose them. | player phase, nothing selected | a wright selected | first wright that can act |
| `move` | Tap a lit tile to move there. You can take a move back until that wright acts. | a wright selected that hasn't moved, no ability chosen | a `move`, an ability chosen, or another selection | the wright |
| `ability` | Pick an ability, then tap a target to see what it will do. Each wright acts once a turn. | the selected wright has moved or has an ability chosen (the battle scene's `settle` picks a lone one), has not acted, no preview up | a preview shown, a cast, or another selection | `abilities`; the wright |
| `preview` | This is exactly what will happen. Tap the same tile again to do it. | first ability preview on screen | the action dispatched or the preview cleared | (the preview draws itself) |
| `push` | Arrows show each push. A Drowned pushed into a chasm falls into the sea. | first gust/draft/crosswind push, in a preview or in play | tap / next action | push from and to tiles |
| `chain` | Lightning runs through water and wet ground, and hits everyone on it, your wrights too. | first `chain`, in a preview or in play | tap / next action | chain tiles |
| `friendlyFire` | Careful: this hurts your own wright. The weather doesn't pick sides. | first ability preview with wright damage | tap / next action | the wright hurt and its tile |
| `endTurn` | Done? End the turn. The weather strikes first, then the Drowned. | all wrights acted, or all moved-or-acted with one acted and no wright selected that can still act | the weather step plays | `endTurn` |
| `blocked` | A wright stood on the mark, so nothing rose there. | first `spawnBlocked` | tap / next action | the wright and the mark |
| `forecast` | The forecast under End turn shows what the Drowned will do if you stop now. | player phase of turn 2 or later | tap / next action | `forecast` |

Rules of the queue:
- A cue is marked seen when it comes on screen, and never shows again.
- A thing the player does before being told (selecting, moving, picking an ability, ending the turn) marks its cue seen without showing it ("learned").
- A queued `state` cue that no longer holds when its turn comes is dropped unseen (it may fire later). A queued `event` cue keeps its place and its highlight from the moment it fired.
- `onTap` notes go when tapped or on the next dispatched action, so a player who never taps is never stuck with stale text.
- When Millrace ends (won or lost) progress is marked `finished` and `step` returns null for good. Any other map: always null.

Scripted turn one (seed `tut`, test "teaches turn one in order"): deploy → intents → glass → almanac → spawns → select → move → ability → preview → push → chain → endTurn → blocked, then forecast on turn 2. The bot plays the rest with no cue repeated, and the tutorial ends `finished`.

**Contracts exposed** (`@game/game/tutorial`)
```ts
type CueId = 'deploy'|'intents'|'glass'|'almanac'|'spawns'|'select'|'move'|'ability'|'preview'
  |'push'|'chain'|'friendlyFire'|'endTurn'|'blocked'|'forecast';
type HudPart = 'almanac'|'glass'|'endTurn'|'abilities'|'forecast';
interface TutorialCue { id: CueId; text: string;
  highlight?: { tiles?: Coord[]; unit?: UnitId; hudPart?: HudPart }; dismiss: 'onAction'|'onTap' }
interface TutorialUi { selection: { unit: UnitId|null; ability: string|null }; preview: Preview|null }
interface TutorialContent { mapId: MapId; text?: Partial<Record<CueId, string>> }   // DEFAULT_TUTORIAL = { mapId: 'millrace' }
interface TutorialProgress { version: 1; seen: string[]; finished: boolean }
function createTutorial(content?: TutorialContent,
  opts?: { progress?: TutorialProgress; onProgress?: (p: TutorialProgress) => void }): Tutorial;
interface Tutorial {
  step(state: GameState, events: readonly GameEvent[], ui?: TutorialUi): TutorialCue | null;
  readonly active: TutorialCue | null;
  tap(): TutorialCue | null;          // the help line was tapped
  readonly finished: boolean;
  progress(): TutorialProgress;
  reset(): void;
}
interface ProgressStore { get(): unknown; set(d: TutorialProgress): boolean; flush?(): boolean }
function tutorialStoreOptions(): { game; slot: 'tutorial'; version: 1; defaults; schema };
function loadProgress(store: ProgressStore): TutorialProgress;      // never throws
function saveProgress(store: ProgressStore, p: TutorialProgress): boolean;
function resetProgress(store: ProgressStore): void;
```
`step` returns the same object while a cue stays up, so `if (cue !== last) hud.setHelp(cue?.text ?? null)` is enough.

**Wiring for the battle scene** (against `src/scenes/battle.ts` as merged on main at 52efb98)
1. On enter: `const store = createSaveStore(tutorialStoreOptions())` (engine `save` entry), then `const tutorial = createTutorial({ mapId: FIRST_MAP }, { progress: loadProgress(store), onProgress: (p) => saveProgress(store, p) })`.
2. Call `tutorial.step(state(), events, { selection: { unit: sel.unit, ability: sel.ability }, preview })`:
   - at the end of `applySelection` (with `[]`), where `preview` is the one just passed to `showPreview` (the armed ability's preview; pass null when the armed action is a move). This covers the first show (the deploy cue), every selection, every ability choice, and the `settle` auto-pick;
   - in `onSettled`, with the events of the dispatch that just finished playing: keep them in a `let lastEvents` set in `dispatch` next to `queue.push`, pass them, then clear them. Never mid-playback.
3. One line (D-014): `showHelp` keeps its own action lines first (Stillwater confirm, "Tap again to confirm"), then the cue: `rewindArmed ? ... : sel.armed && touch ? 'Tap again to confirm.' : (cue?.text ?? null)`. On Millrace the cue's deploy line can replace the scene's "Place your wrights on the lit tiles, then Begin."; keep the scene line on other maps or once the tutorial is finished.
4. A tap on the help line calls `tutorial.tap()`, then `showHelp()` (the HUD needs to raise that tap: see Requests).
5. Highlight: `highlight.tiles` -> a charge outline on those tiles (render), `highlight.unit` -> the unit's selection ring pulsing (render), `highlight.hudPart` -> the HUD part outlined (HUD). All optional; the line alone still teaches.
6. Bot mode (`opts.bot`): do not create the tutorial.
7. Settings: "Replay the tutorial" calls `resetProgress(store)` (or `tutorial.reset()`).

**Verified:** 10 unit tests (including the battle scene's auto-picked lone ability) on real Millrace (scripted line, highlights, no repeats, one at a time, finish → silent forever, save store round trip with the engine's `createSaveStore` and `MemoryStorage`, resume mid-battle without repeating, reset, other maps silent, junk saves start fresh, bot games on 4 more seeds). The dev scene was played in Chromium at 1280×720 and 667×375 through turn one: the cue sequence matches the tests, no overflows, no console errors (screens in `docs/design/screens/local/tutorial/`). `pnpm check` (338 tests, after merging main) and `pnpm build` pass.

**Assumed:** the battle scene's selection model is C11's `{ unit, ability }`; "first preview" means an ability preview, not a move hover. "Finished Millrace" means played to won or lost. The cue text is mine until content takes it.

**Proposed decisions**
- PD-T1: the tutorial runs only on `FIRST_MAP` and stops for good once that battle ends, won or lost. A lost first battle doesn't replay the notes already seen.
- PD-T2: notes (`onTap`) also give way to the next dispatched action, so help never blocks play or lingers out of date.

**Open issues**
- The cue texts mention "lit tiles" (move reach and deploy) and "arrows" (pushes): they assume the render lane draws reach as lit tiles and pushes as arrows. Adjust the text if not.
- The deploy cue says "start the battle": the HUD has no deploy confirm button yet.
- No highlight pulse exists yet in render or HUD; until then the scene can ignore `highlight`.

**Requests**
- **hud:** a tap on the help line should raise an intent (e.g. `HudExtra { kind: 'helpTap' }`) so the scene can call `tutorial.tap()`. Also a `highlight(part: HudPart | null)` to outline the Almanac card, the storm-glass, End turn, the ability buttons or the forecast.
- **render:** an optional `highlight(tiles: Coord[] | null, unit: UnitId | null)` on `RenderLayer` (C11, PM), drawn as a charge outline. Proposed as an optional member so nothing breaks.
- **battle:** the wiring above.
- **content:** a `tutorial` section in `content/text.json`, keyed by cue id, with the 15 lines in the table above. `createTutorial({ mapId, text })` takes it as overrides.
