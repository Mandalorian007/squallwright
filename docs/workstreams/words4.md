# words4: plain language and teaching (D-032)

Branch `ws/words4`, port 5497. Read `../vision-casual.md` and `_casual.md`.

## Do

1. **Copy pass over `text.json`, `words.ts` and `readout.ts`:**
   - "Almanac" becomes **Weather** (for example "Next: Rain").
   - "Storm-glass" becomes **Hearts**.
   - "Telegraph" becomes **attack**.
   - No rule jargon.
   - Short, warm and encouraging; sentence case.
   - Loss copy never blames ("So close! The beetles got 3 houses. Try again?").
   - Keep the names (Wren, Osric, Hesper, the Drowned, the regions).
2. **Remove copy for cut things:** Draft, Fog, Calm, Siphon, mire, slide, rewinds left, deploy and Begin. Add copy for stars, Hint, undo-anything, retry, and lightning that spares wrights.
3. **Tutorial** (`src/game/tutorial/**`): teach the new rules in the first battle in at most 5 short cues:
   - tap a hero
   - tap a lit tile to move
   - tap an ability, then the target
   - red badges show where the Drowned will strike, so protect houses
   - End turn
   
   Mention Hint and Undo once. No deploy cue (auto-deploy).
4. **How-to** (`howto.ts`): one screen with icons, about 6 bullets.
5. **Rewrite `docs/design.md`** to match the vision: keep its structure where it still applies, and drop the superseded laws.

## Log

### 2026-12-18 words4 (engineer)

Done, on `ws/words4`. `pnpm check` passed (966 tests) and `pnpm build` passed. `git merge main` was already up to date at f163d80.

- **Copy** (`text.json`, `words.ts`, `readout.ts`):
  - Plain words: Weather, Hearts and attack. The tutorial and buttons say "hero". Sentence case throughout.
  - Loss panels: the title is "So close!" and the cause line reads "The Drowned got N houses on turn T. Tip: End turn warns you first."
  - Every flavour list is warm and never blames. The weather text for fog and calm is deleted.
  - Wren's tip and How to play both say that her Bolt never hurts wrights.
- **New exports in `words.ts`, for flow and skin to wire up:** `starWords(stars)`, `HINT_WORDS`, `UNDO_WORDS`, `heartsWords()` and `GIVE_UP_LABEL` ("Give up the run").
- **Renamed:**
  - `RETRY_LABEL` is now "Try again".
  - Any non-null, non-tutorial `retry` offer gets Try again and Give up the run, with the foot "No limit".
  - `DEPLOY_HELP` is now a constant, because the text.json deploy cue is gone.
- **Tutorial:** five cues, in order `select`, `move`, `ability`, `intents`, `endTurn`. Hint and Undo are each named once. There is no deploy cue.
  - `CueId` still carries the old ids as `RetiredCueId`, because `battle.ts` `TUTORIAL_WORDS` (owned by flow) still names them. They never fire, so the integrator can trim them.
  - `tutorial.test.ts` was rewritten for the five-cue flow. It confirms a deploy phase only if the rules still have one.
- **How to play** (`howto.ts`): one screen of six icon rows and a single "Got it" button. The API is unchanged: `buildHowTo` and `openHowTo`. `data-testid` `howto` and `howto-next` are kept. `howto-back` is gone, and the `sw-howto__art` and `sw-howto__count` classes are gone. A new unit test is `src/ui/howto.test.ts`.
- **`docs/design.md`:** rewritten to the vision.
- **Shared files touched:**
  - `src/content/types.ts`: `TUTORIAL_IDS` now lists only the five cues.
  - `src/content/validate.ts`: HOWTO_CARDS max is now 7, and fog and calm may be missing from weather.
  - Tests pinned to old copy were updated, not deleted: hud, words, readout, idle, validate and battle-glass.
- **Gaps:**
  - The copy in `abilities.json` and `upgrades.json` is core's, and it still mentions Draft and glass.
  - The HUD still labels its weather panel "Almanac" (`hud.ts`, owned by skin).
  - The How to play screen has not been checked by eye in a browser.
