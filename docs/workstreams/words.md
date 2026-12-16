# words (M2) · Branch: ws/words
Owns: `src/content/data/text.json`, the new fields in `src/content/data/abilities.json` and `upgrades.json`, additive types in `src/content/types.ts`, the validator additions in `src/content/validate.ts`, content tests, the wright entries in `PALETTE` (`src/game/palette.ts`) and their test, and this doc. Does not touch `maps/**`, `units.json` or `regions.json` (other lanes are in flight there).

**Goal.** Write all the player-facing words the run needs, so that the screen lanes (run-flow, tutorial, daily, hud) can pull text from content instead of hard-coding it.

1. **Ability short lines.** Each ability in abilities.json gets a 3–6 word action line for the HUD buttons (for example "Bolt a tile and its water") and one plain-words effect sentence. Each upgrade in upgrades.json gets a one-line effect, as shown on the upgrade screen. The HUD lane asked for this.
2. **Run story:**
   - A short region intro (two sentences at most) for Reedwater, Gale Cliffs, Rime Fens and the Drowned Bay.
   - One guild record page per region boss, about 60–90 words each, revealing the story of the Engine and the Drowned a piece at a time. It must stay consistent with design.md.
   - A run-won epilogue and a run-lost line.
   - Reward and upgrade screen headings.
   - Result screen flavor lines: 6 or more each for a clean win, a win and a loss. These are short, and the game picks one by seed.
3. **Tutorial cue text.** A `tutorial` section in text.json keyed by plain ids: selectWright, preview, almanac, intents, push, chain, glass, endTurn, spawn and houseHit. Each is one sentence of 12 words or fewer, phone-sized.
4. **Daily Squall copy:** the title, the result card labels, and a streak line.
5. **Wright colours in PALETTE.** Wren, Osric and Hesper each need a named identity colour for HUD cards and markers, and these must not glow. Values obey the design.md palette law (lamp, charge, signal and rime are reserved glows). Add `wren`, `osric`, `hesper` additively, with a palette test that keeps them distinct from the four light colours. Explain the choice in the log.

**Content schema.** Extend the types and the validator additively: new optional fields or new sections, nothing renamed. `loadContent` keeps its API.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/words only.

## Log
