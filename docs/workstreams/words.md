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

### Pass 1 (2026-12-15)

**Landed**
- `src/content/data/abilities.json`: `action` (3–6 words, button line) and `effect` (one sentence) on every ability.
- `src/content/data/upgrades.json`: `effect` (one sentence, names the wright) on every upgrade.
- `src/content/data/text.json`: new sections `regions`, `records`, `run`, `screens`, `results`, `tutorial`, `daily`.
- `src/content/types.ts`: `AbilityEntry`, `UpgradeEntry`, `ScreenText`, `RecordPage`, `DailyText`, `TutorialId`, `DailyLabelId`, `WonReason`, `LostReason`, `TUTORIAL_IDS`, `STORY_REGION_IDS`, `DAILY_LABEL_IDS`. `ContentText` gains the new sections; `ContentPack.abilities` and `.upgrades` narrow to the entry types (still assignable to `Content`).
- `src/content/validate.ts`: checks for all of it (word counts, one-sentence rules, `{n}` in counted streak lines, 60–90 word pages, 6+ distinct flavor lines of 48 characters at most, every region in regions.json and the four run regions has an intro).
- `src/content/index.ts`: re-exports the new types, plus `resultLine(text, kind, seed)` and `recordPage(text, bossesBeaten)`. `loadContent()` unchanged.
- `src/game/palette.ts`: `PALETTE.wren`, `.osric`, `.hesper` and `WRIGHT_PALETTE`. `src/game/palette.test.ts`: the wright colours stay apart from the lights.

**Contracts exposed** (all on `loadContent()`):
- `abilities[id].action: string`, `abilities[id].effect: string`
- `upgrades[id].effect: string`
- `text.regions[regionId].intro: string`
- `text.records: RecordPage[]` (`{ title, body: string[], hand }`), in the order found: use `recordPage(text, bossesBeaten)`.
- `text.run: { epilogue: string[], won, lostTitle, lost: { glassEmpty, wrightsDown }, again }`
- `text.screens: Record<'route' | 'reward' | 'record' | 'upgrade' | 'mend', { title, note }>`
- `text.results: Record<'clean' | 'won' | 'lost', string[]>`: use `resultLine(text, kind, seed): string` (FNV-1a over the seed string, no `Math.random`).
- `text.tutorial: Record<TutorialId, string>`
- `text.daily: { title, note, labels: Record<'turns'|'glass'|'houses'|'kills'|'streak'|'best'|'attempts', string>, outcomes: Record<BattleResult reason, string>, streak: { none, one, many, won }, share, copied, retry, done }`. `many` and `won` carry `{n}`.

**Why the record pages are by order, not by region.** Regions are played in any order (R-14), and design.md says the pages, read in order, show the guild knew. Keying a page to a region would scramble the reveal on two routes of three. So the first boss beaten drops the survey (the Tidewall is cracking), the second the council minutes (they hid it), the third the unsent letter (the Engine must be broken). The run-flow lane's `STORY_PAGES` is keyed by region; it should switch to `recordPage`.

**Wright colours.** design.md gives Wren `#f2d98c`, Osric `#cfeee2` and Hesper `#a8e1ff`. Hesper's is the rime light exactly, and the other two sit within ΔE 18–24 of charge and lamp at the same brightness, so on a dark panel they read as glow. The new values keep the hue each wright is known by (yellow, white-green, blue) and take it from their model notes, as material:
- `wren: '#b99a56'`: mustard oilskin. ΔE 23 from lamp, L* 65.
- `osric: '#98b8a8'`: weathered sailcloth. ΔE 29 from rime, 33 from charge, L* 72.
- `hesper: '#809dbe'`: slate-blue cloak. ΔE 25 from rime, L* 64.
The test holds them at ΔE ≥ 20 from each light and from each other, 10 L* dimmer than lamp, charge and rime, less saturated than lamp and signal, and at 4.5:1 or better on slate (WCAG AA, so they can be name text).

**Verified:** `pnpm check` (40 files, 344 tests) and `pnpm build` pass after `git merge main`. Word counts, sentence counts and lengths are enforced by the validator.
**Assumed:** region ids `gale-cliffs`, `rime-fens`, `drowned-bay` (from the ws/regions branch and the `RegionId` comment). Not seen on screen: no lane reads the new keys yet.

**Proposed decisions**
- PD-W1: record pages follow the order found, not the region (above).
- PD-W2: the wright colours above replace design.md's for UI use. design.md's values may stay as the model notes' "her colour at a glance", but nothing should draw them as light.

**Open issues**
- The boss names (Dredger, Anchor, Choir) are not in content: Q-7 is still open, so the intros don't name them.

**Requests**
- hud: replace `WRIGHT_COLOR` in `src/ui/words.ts` with `WRIGHT_PALETTE` from `src/game/palette.ts`, `SHORT` with `abilities[id].action`, and use `upgrades[id].effect` on the upgrade screen. `src/scenes/dev/hud.ts` and `src/render/units/colors.ts` also hard-code the old hexes (render may keep the model tones; the HUD should not).
- run-flow: drop `REGION_COPY.blurb`, `STORY_PAGES`, `EPILOGUE` and `LOST_LINE` from `src/scenes/run/copy.ts` for `text.regions`, `recordPage`, `text.run`; use `text.screens` for headings and `resultLine` for result flavor.
- daily: take `outcomeWords` and the card labels from `text.daily` (the outcome words match what `share.ts` says today).
- tutorial: `text.tutorial[id]`.
- PM: update design.md's wright colours, or note PD-W2 in DECISIONS.
