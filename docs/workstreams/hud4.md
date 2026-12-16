# hud4 · Branch: ws/hud4 · Base: main 631a9bf · Port: 5440
Owns: `src/ui/**`, `src/scenes/battle.ts`, the `units` keys and any new `ui` keys of `src/content/data/text.json`, `tests/e2e/hud*`, and this doc. board3 owns `src/render`, units2 owns `src/render/units`, fx2 owns `src/fx`. bosstune may change the Anchor's telegraph (read its Requests when it lands). Follow `docs/workstreams/_common.md`.

Read: `docs/workstreams/hud3.md` and `runwire.md` (Logs, Requests), `bosses.md` (Requests: hud and words), `a11y.md`, DECISIONS D-026, `src/ui/**` and `src/scenes/battle.ts`.

Goals:
1. **Boss explanations (P1).** The Dredger conducts in water, and its dig line turns ground into water. The Anchor never moves, and its chain drags the first unit or house it hits. The Choir's singers are linked through water, and its frost flood freezes. Make the unit info panel and tooltips explain each in a few plain words. Use `text.units` tips and add text keys as needed. Add "conducts in water", "chain" and "frost" as short tag chips in the inspect panel.
2. **Boss HP easy to read**, and the wounded state (`hp × 2 ≤ maxHp`, which changes the boss's intent) shown.
3. **End turn gets an aria-label** when it reads Confirm or Skip.
4. **Skip-final-turn fix.** Find the root cause in the event queue's skip handling, fix it there, keep a test, and remove runwire's fallback if it is no longer needed.
5. **Inspect the Drowned.** Tapping any Drowned or boss shows what it will do next, in plain words, consistent with the board telegraph.

Verify with screenshots at 844×390, 667×375, 390×844 and 1280×720 on the three boss maps (`?scene=maps&map=mill-dam|blowhole|still-pool`), read cold.

Gate: `pnpm check`, `pnpm build`, and the battle, hud, hud-bounds, a11y and runwire e2e under the lock. Commit on ws/hud4 only; never touch main. `git merge main` before hand-back.

Mid-lane change (coordinator): bosstune's Anchor throws its chain both ways along one row or column (`both: true`), each end bites for 1 and drags 2 (3 wounded), and it can't be frozen. Words and inspect follow it.

## Log

### 2026-12-15: all five goals

**Branch** `ws/hud4`. Screens (git-ignored) in `docs/design/screens/local/hud4/` (`a/` fresh bosses, `wounded/` bosses at half health), made by building each boss map's battle with `setupForMap` and `__sw.keep`, then tapping the boss.

1. **Boss words come from the rules.** `attackOutcome(b, u, intent)` in `src/ui/words.ts` runs the rules' own `attackUnit` on a `cloneBattle` copy (catching `BattleOver`), so the words read the same events the resolution will make. A test checks the battle is untouched.
   - Anchor: one clause per end, in the order the rules resolve them, the second read on the board the first leaves. "Chain north: catches nothing. Chain south: drags Wren 2 tiles into the Anchor. Wren takes 1." Also "catches a house. 1 house hit." and "catches X, who holds fast."
   - Dredger: "Digs the 4 tiles south of it into water, 1 to each: 1 house hit, the beetle takes 1." or "... Nothing in its way."
   - Choir frost: "Frost on a 2×2 patch: 2 water tiles turn to ice. Wren freezes." or "No open water there to freeze."
   - Tag chips (new `text.ui.tags`): Wounded, Conducts in water, Chain, Frost, Never moves. Each has a `title` tooltip for desktop and a muted line spelling it out under the intent. In phone landscape the spelled-out lines drop (`data-tip`), since the rail is too short; the chips, the intent, the wounded and cold notes and the `text.units` tip stay.
   - "It can't be frozen." for bosses with `freezable: false` (the Anchor, the Engine).
   - `text.units` tips rewritten for the Dredger, the Anchor (now the two-way chain) and the singer.
2. **Boss health.** Meta reads "Boss · 8 / 16 health · wounded at 8" or "· wounded". Under it, a row of pips (bone, no glow), a gap after the wounded line, signal red when wounded, with `role="meter"`. "Wounded at" only shows for bosses whose attack it changes (the Dredger, the Anchor); the Choir shows plain health. A wounded line says what changes ("its chain drags 1 tile further").
3. **End turn aria-label**: "Confirm end turn" when armed, "Skip the playback" while busy, none otherwise (`text.ui.endTurn`, `END_ARIA`). Unit test plus `tests/e2e/hud4.spec.ts`.
4. **Skip root cause.** `EventQueue.skip()` dropped every remaining group, including `battleWon`, `battleLost`, `glassRestored` and `coreGained`, which `sync(state)` can't rebuild. The queue now delivers those (`KEPT_ON_SKIP`) as one beat to every player before the settle. Runwire's replay fallback in `battle.ts` is gone. Three tests in `src/scenes/battle.test.ts`.
5. **Inspect the Drowned.** Every Drowned's inspect card leads with its intent in signal colour (unchanged for the small Drowned); bosses now read their real outcome, as above.

**Verified:** unit tests (words, hud, battle), screenshots read cold at all four viewports on the three maps, fresh and wounded. **Assumed:** the board's two-way chain telegraph matches `intentTiles` (board3/bosstune).

**Gate:** see the hand-back report.

### Requests
- **PM (contracts):** `text.ui` is a new optional section. I added `UiText`, `UI_TAG_IDS` to `src/content/types.ts`, its export to `src/content/index.ts`, and `checkUiText` to `src/content/validate.ts`. They are additive, but outside my lane; please confirm or move them.
- **Tutorial:** `src/game/tutorial/cues.ts` has its own `intentTiles` that ignores a size-2 unit's line origin and the two-way chain. It should use the rules' `intentTiles`.
- **board3:** a two-way chain should read as two chains from the Anchor's two edges; worth a cold look at 667×375.
- **Merge note:** I merged `ws/bosstune` into `ws/hud4` early to match the new Anchor. The only conflict was the Anchor's `text.units` tip; mine wins (two-way wording).

## 2026-12-16 · critic3 pass · Branch: ws/hud4 · Base: main b4183a1 · Port: 5458

1. **P1-1 forecast vs Undo/Rewind (landscape).** `layout.ts` now sizes the forecast band from the spare height (30 to 56 px) instead of a fixed height. The forecast text is clamped to 4 lines and clipped, so it can never run under the Undo and Rewind row. The end rect is taller when there is room. Selectors are unchanged, so tap4's keepouts still read the same nodes.
2. **P1-2 inspect over Almanac/glass.** In landscape and the rail layouts, the inspect card always sits under the storm-glass and shrinks to fit (no more "cover the rail top" fallback). It passes taps through, and the next pointerdown anywhere closes it (`battle.ts` onDown).
3. **P1-3 help line 13 vs 14 px: kept 13.** I measured the readout with a long two-sentence help line. At 14 px it needs 45–46 px in a 44 px rect at both 844×390 (301 px wide) and 667×375 (237 px wide), so 14 px only fits by growing the readout rect. Portrait stays at 15 px.
4. **P2-4 deploy.** A deploy tap dispatches at once (no arm-then-confirm). With a wright picked, the panel says "Tap a lit tile to place Wren" and hides Move and the abilities. The help line names the wright. A miss reads "Wren can't start there. Tap a lit tile." The first-battle cue (`text.tutorial.deploy`) is now "Guard the houses: tap a wright, then a lit tile, then Begin."
5. **P2-5 no target.** A disabled ability shows what it needs (`abilityNeed`, e.g. Rime "Needs a unit or water next to her", Bolt "Needs a target in a line within 4"), in the button, its aria-label and the miss note ("… Move first." while she still can).
6. **P2-6 portrait truncation.**
   - Ability text wraps to two lines (with gap 0 and a tighter head).
   - The Almanac short line is a 2-line clamp.
   - `fitRail` now sheds Almanac lines in portrait too, so a squeezed short line drops cleanly instead of showing half a line.
7. **P2-7 card ↔ figure.**
   - The ability panel carries the wright's colour as a left band (`data-wright`, `--sw-wright`).
   - "Wren:" heads the panel's who-line.
   - Every flow hint starts with the wright's name.
8. **P3-8 undo warning.** While an ability waits on Confirm, the button reads "Confirm / Can't undo", and the aria-label says Rewind turn still works. Moves don't show it.
9. **P3-9 copy.**
   - The loss modal's button reads "See the run".
   - The modal's "Glass lost" is now "Houses hit", matching the run screens.
   - The chasm keeps its design.md name, with text that says it is the open sea.
   - The deploy Almanac reads "None yet / Starts turn 1" (no more "NO CARD / YET" or an orphaned "1").
   - Daily "Houses untouched".
10. **P3-10 run screens.** `?scene=run` reward, second region, won and lost at 667×375 and reward at 360×780 all checked. Continue has no second line in the button: "Next: battle 2 of 3" sits beside it, with nothing clipped. Their "houses hit" agrees with the modal now. No change (src/scenes/run is not this lane's).

**Tests:**
- `hud-bounds.spec.ts` adds 360×780 and a new test at every viewport. It checks that the forecast stays off Undo and Rewind with each wright picked, and that no forecast, ability or Almanac text is clipped. It also checks that an inspect card (tile and unit) stays off the Almanac and glass and passes taps through.
- `hud4.spec.ts` adds two battle-scene tests at 844×390, 667×375, 390×844 and 360×780: deploy by tap-wright-then-tile, and a real inspect that leaves the Almanac and glass in sight and closes on the next tap.
- Unit tests were updated for the new copy.

Screenshots (git-ignored) are in `docs/design/screens/local/hud4/`.

### Requests
- **units4:** a small wright-colour marker (ring or base disc, not glowing) under each figure, so the ability panel's colour band ties to a figure on the board, not only to the card.
- **PM:** note in DECISIONS: the help line stays 13 px in phone landscape (see 3). The loss button reads "See the run". The modal says "Houses hit", matching the run screens. Deploy places on one tap.
