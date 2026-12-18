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
