# rime1 — launch wave 1 (port 5485)

Brief: `_launch1.md` row rime1. Live critic: Hesper's Rime often offered only friendly targets and empty lines showed no marks, so a new player stalled. End turn asked for a Confirm even when every wright was done. "Click" copy could show on a touch device.

## Log

### What landed
- `src/scenes/battle-model.ts`
  - `laneOf`: the in-reach tiles of an aimed ability.
  - `touchesFoe` and `foesOf`: does a previewed action do anything to the Drowned?
  - `aimHighlight`.
  - `highlightOf` takes optional `state` and `rangeOf`.
- `src/scenes/battle.ts`
  - Aim and hover highlights carry the lane.
  - `setCommand` carries `foes`.
  - The help line's device word respects `COARSE`, so a touch screen never reads "Click".
- `src/render/overlays.ts`: `Selection.lane?`, drawn as faint charge brackets (`C.aimLane`) under the bright target brackets. The shape is the same as the targets' brackets (it says "ability") but dimmer (it says "nothing here").
- `src/game/view.ts`: an optional `lane?` on `RenderLayer.select`'s argument. It is additive; existing callers are unchanged.
- `src/ui/hud.ts`
  - `HudCommand.foes?`.
  - Exported `whyNothing()` and `clickWord()`.
  - Ability buttons say why nothing useful is in reach, and so do their aria-labels.
  - End turn skips Confirm when `idleWrights() === 0`.
  - `lastPointer` follows the most recent pointerdown anywhere (document capture), and touch wins on a device with no hover-capable pointer.
  - "Click to cast" no longer shows on touch ("Tap again to cast").
- Tests:
  - `src/scenes/battle-rime.test.ts` (new, 3 tests).
  - `src/ui/hud.test.ts` (+5 tests).
  - `tests/e2e/rime1.spec.ts` (new, 2 tests, phone 844×390 with touch).

### Copy (the same for all four abilities)
| Situation | Button text |
|---|---|
| No legal target, wright can still move | "Nothing in line — walk first" (as before when it can't move: `abilityNeed`) |
| Targets, but none touches a Drowned, wright can move | "No Drowned in reach — walk first" |
| Targets, but none touches a Drowned, wright can't move | "No Drowned in reach" |

- Aimed anyway, the button keeps the reason, plus "Tap a marked tile".
- "Touches a Drowned" means the action's preview events hit, push, freeze, drown or kill a Drowned, or block a spawn. Examples that do not count: Rime on your own Osric, Bolt on empty sand.
- "Walk first" is the nudge, and the Move button sits right beside it.

### How to see it
`?scene=battle&situation=1` on a phone viewport:
1. Tap Hesper. Rime reads "No Drowned in reach — walk first" (its only target is Osric).
2. Tap Rime. Its three lines show dim brackets, empty tiles included, and Osric carries the bright target ring.
3. Spend all three wrights and tap End turn once: the turn ends.

Shots: `docs/design/screens/local/rime1/`.

### Contracts (exact)
- `laneOf(state: GameState, unit: UnitId, range: AbilityRange, targets?: readonly Coord[]): Coord[]`
- `touchesFoe(state: GameState, events: readonly GameEvent[]): boolean`
- `foesOf(state: GameState, legal: readonly Action[], unit: UnitId, preview: (a: Action) => { events: readonly GameEvent[] }): AbilityId[]`
- `aimHighlight(legal, unit, ability, state?, rangeOf?) → { unit, reach: [], targets, lane }`
- `highlightOf(legal, sel, state?, rangeOf?)`
- `HudCommand.foes?: readonly string[] | null` (absent: unknown, and nothing is said)
- `whyNothing(empty: boolean, noFoe: boolean, canMove: boolean): string | null`
- `clickWord(lastPointer: string, noMouse?: boolean): 'Click' | 'Tap'`
- `RenderLayer.select(sel)`: `sel.lane?: readonly {x,y}[]`

### Verified vs assumed
- Verified:
  - `pnpm check`: 937 unit tests.
  - `pnpm build`.
  - The rime1 e2e (2/2), plus regression runs of input2 (11/11) and hud, hud4, hud5, tap4, truth6, battle, aim5, a11y (62/62).
  - Looked at the shots: the lane reads as three faint lines from Hesper, and Osric is ringed.
- Assumed: `foesOf` runs `controller.preview` on every legal ability action of the selected wright, on each `showCommand`. The results are cached by the controller, and there are at most about 28 (Bolt 16 + 4 + 4 + 4), on selection changes only, never per frame. I did not profile it on a phone.

### Decisions proposed
- End turn with every wright done ends in one tap even when the forecast warns. The forecast is already on or under the button, and nothing a wright could do would change it. If the PM wants a warn-only confirm here, it is one condition in `onEnd`.
- "Useful" means "touches a Drowned". Freezing empty water to ice counts as not useful for the hint (it stays usable).

### Open issues
- The scene's help line while aiming still says "Aiming Rime. Tap a marked tile to see what it does." The button carries the "walk first" reason. A second nudge in the help line could be added in `flowHint` if the critic still sees stalls.
- `COARSE` in battle.ts uses `any-pointer: coarse`, so a touch laptop with a mouse reads "Tap" in the help line. The HUD uses the stricter "no hover-capable pointer at all" check.

### Requests
None. The hud.ts edits are local: the `HudCommand` field, two module functions above `createHud`, `onEnd`, the ability-button render loop, and `onAnyInput`.
