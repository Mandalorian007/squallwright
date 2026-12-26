# words2 · Branch: ws/words2

You are the words2 lane for Squallwright, a phone-first weather tactics game set on a drowned coast. The squad is three squall-wrights (Wren, Osric and Hesper), they fight the Drowned, and their tools are the Almanac and the storm-glass. All player-facing copy is plain words, sentence case and short.

**Setup**
- Worktree: `.claude/worktrees/words2`, on branch ws/words2, fresh off main at fef6b93.
- Follow docs/workstreams/_common.md.

**Read first**
- docs/design.md (world, regions, bosses, the guild's records)
- docs/workstreams/words.md (the earlier lane's Log)
- docs/workstreams/hud2.md, integrate.md and tutorial.md Requests
- src/content/data/text.json and src/content/types.ts
- src/game/tutorial/cues.ts

**Goals**
1. **Tutorial deploy line.** Add `text.tutorial.deploy`; the HUD's `DEPLOY_HELP` picks it up. While you're there, review every tutorial cue for length: at 667×375 the help line fits about two short lines, roughly 90 characters. Tighten any cue that's longer.
2. **Records.** There are 4 regions now, Reedwater, Gale Cliffs, Rime Fens and the Drowned Bay, each with a boss that drops a page from the guild's records. Read in order, the pages reveal that the guild knew what the Engine was doing.
   - Make sure `text.records` has one page per boss, 3 region pages plus the final, and that the arc lands.
   - Keep every page phone-readable, no more than about 60 words.
3. **Region and boss words.**
   - Review the `blurb` and `intro` text for all four regions, plus `regions[*].at`.
   - A bosses lane is building the real Dredger (Reedwater), Anchor (Gale Cliffs) and Choir (Rime Fens), and it owns `regions[*].boss`. Don't edit that key. Instead, draft boss intro lines and one-line "how to beat it" hints in your doc, for the PM.
4. **Run end words.** Check `text.run` and `text.results` for the real route's win and loss, and make sure `text.results.lost` gets used or is removed. The run-flow lane noted it's unused; grep to confirm.
5. **Consistency pass.** Scan every text.json string for tone, sentence case, the world's nouns and length. Fix what's off, and list every change in the log.

**Owns**
- src/content/data/text.json, every section except `daily` (a hud3 lane is editing that) and `regions[*].boss` (the bosses lane owns that)
- src/content/types.ts, text types only, additive
- the validator lines for text
- this doc

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/words2 only, never touch main. Hand back a concise report.

## Log

### 2026-12-15 · pass 1

**What landed**
- `src/content/data/text.json`: every change listed below.
- `src/content/types.ts`: `TUTORIAL_IDS` gains `deploy`, `move`, `ability`, `friendlyFire`, `blocked` and `forecast`, named to match the tutorial's cue ids. Doc comments for records (4 pages, the last is the final's) and cue length.
- `src/content/validate.ts`: `MAX_CUE_CHARS = 75` (new). `RECORD_WORDS` goes from 60–90 to 40–60. `text.records` must have exactly 4 pages: 3 region pages plus the final.
- `src/content/index.ts`: `recordPage` now clamps to the 3 region pages, so it never returns the final's page. New `finalPage(text)`.
- Tests: `validate.test.ts` covers 4 pages, the 40–60 word range and the 75-character cap. `index.test.ts` covers `finalPage`.

**Contracts exposed**
```ts
// @game/content
function recordPage(text: Pick<ContentText, 'records'>, bossesBeaten: number): RecordPage | null; // 1..3, clamped
function finalPage(text: Pick<ContentText, 'records'>): RecordPage | null;                         // records[3]
text.tutorial: Record<TutorialId, string>  // now also deploy, move, ability, friendlyFire, blocked, forecast
```

**How to see it:** `NODE_ENV=development pnpm exec vite --port 5437 --strictPort`, then `/?scene=run` and `window.__swRun.jump('chooseRegion' | 'page' | 'won' | 'lost')`. Screens at 667×375 and 1280×720 are in `docs/design/screens/local/words2/`. Each one fits without clipping at 667×375: the page card, the won screen (both epilogue paragraphs) and the lost screen.

#### Every text.json change
**Tutorial.** Every cue is now one sentence, at most 12 words and 75 characters. The longest is 73.
| id | before | after |
|---|---|---|
| deploy (new) | (cue default, 75 ch, 2 sentences) | Your wrights start on the lit tiles: swap them, or tap Begin. |
| move (new) | (cue default, 80 ch) | Tap a lit tile to move, and undo it until they act. |
| ability (new) | (cue default, 89 ch) | Pick an ability, then tap a target to see what happens. |
| friendlyFire (new) | (cue default, 2 sentences) | Careful, this hurts your own wright: the storm doesn't pick sides. |
| blocked (new) | (cue default) | A wright stood on the mark, so nothing rose there. (unchanged words) |
| forecast (new) | (cue default, 76 ch) | The forecast under End turn shows what happens if you stop now. |
| preview | Tap a tile once to preview it, then again to commit. | This is what will happen: tap the tile again to do it. (The cue fires once a preview is on screen, so "preview it" came too late. "Commit" was jargon.) |
| almanac | The Almanac shows next turn's weather, and it hits everyone. | The Almanac's weather hits everyone, and it lands before the Drowned act. (The turn-order fact matters most.) |
| push | Push a Drowned so its strike lands on nothing. | Arrows show each push, and Drowned pushed into a chasm sink. (Matches what the cue shows. The beetle tip already says "lands on nothing".) |
| chain | Bolt the water, and everyone standing in it gets hit. | Lightning runs through water and hits everyone in it, wrights too. |
| glass | Each house hit drops the storm-glass a mark for the whole run. | Each house hit drops the storm-glass, your health for the whole run. |
| endTurn | When every wright has acted, end the turn. | End the turn when you're done: the weather strikes, then the Drowned. |
| spawn | New Drowned rise from marked ground when the turn ends. | New Drowned rise on the marked tiles when the turn ends. |
| intents, selectWright, houseHit | unchanged | `intents` must stay as is because an e2e asserts it. |

**Records.** There are now 4 pages of 52–60 words each, down from 60–69. Pages 1–3 keep their story and are cut down. Page 4 is new.
1. *Survey of the Tidewall footings* (year two): the footings are settling and the bay floor is turning. The surveyor asks for the Engine to be rested, and the council "noted" it.
2. *Minutes of the Wright Council* (year seven): the fleet sees the turning and things crawling toward lamplight. Resolved: the cracks are old, and the survey is not to be copied.
3. *A letter never sent* (the night the hall flooded): we only wrote the storms into the bay floor, and now it has an eye. The Drowned are what it stirs up. The Engine has to be broken.
4. *The Engine's founding order* (year one, sealed in the Engine, found when it breaks): "Weather cannot be unmade, only moved. The Engine will write every storm into the bay floor… The Tidewall will hold… fifty years, perhaps a hundred… The valley need never know what its fair skies cost."

The arc runs from a warning to a cover-up to a confession, and the last page shows they planned it from day one. The Tidewall cracked within eleven years, against the fifty they had counted on. Page 4 fits PD-W1 because only the final can drop it, so it is read last on every route.

**Run.**
- `run.epilogue` is now 2 paragraphs, down from 3. The run-won screen shows only `epilogue.slice(0, 2)`, so the old third paragraph (the guild re-forming, design.md story beat 4) was never seen. Its beats are folded into paragraph 2.
- `run.lost.glassEmpty`: "The storm-glass ran dry, and the sea came over the wall." became "The storm-glass is empty, and the sea comes over the wall." This puts it in the present tense, like `wrightsDown`.
- `run.won`, `lostTitle` and `again` are unchanged. `run.again` is unused, because flow.ts has its own "New run" button. It is harmless, so I left it.

**Results.**
- `results.lost` replaces 3 lines. "The sea comes in over the wall." repeated the glassEmpty line. "The glass hits the bottom." was wrong for a wrights-down loss. "Regroup. The storm will come again." did not suit the end of a run.
- The new set has 7 lines, and each one works for either reason: "The Tidewall gives way.", "The lamps go out one by one.", "Dark windows all down the valley.", "The Drowned climb the mill stairs.", "The bay takes another town.", "The reeds close over the rooftops.", "The Almanac stays shut tonight."
- `results.lost` is still unused. A grep finds `resultLine` called only in `scenes/run/flow.ts`, with `clean` and `won`. I kept the lines rather than remove them: removing them is not additive to the types, and the lost screen has room for a flavor line (see the screenshot). See Requests.

**Units and weather.**
- `units.maelstrom.lore`: "The Engine's eye, still turning on the floor of the bay." repeated its own title ("The Engine's eye"). It is now "It turns on the bay floor and pulls in whatever comes close."
- `weather.gust.text` adds "Braced, frozen and boss units hold." This follows rules R-9.1, the weather Gust row: "Braced, frozen and boss units resist". Without it the card lied about the Shellback and the bosses.
- `weather.squall.text`: "for 2" became "for 2 damage".

**Screens.** `screens.route.note`: "The bay comes last." became "The Bay comes last." This uses the proper noun, as the route footer already does.

**Reviewed and unchanged:** the region intros (all four read well and stay within two sentences), wright and Drowned lore and tips, the other weather lines, `screens.*`, `results.clean` and `results.won`. `regions[*].at` labels sit clear of each other and of the panel at 667×375 (`chooseRegion-667x375.png`). The `daily` and `regions[*].boss` keys were not touched.

**Region blurbs** live in `regions.json`, not mine. The run view prefers `text.regions[id].intro` over them, so a player never sees them on the route. They read fine, but they repeat the intros. If they are kept, they could serve as the one-liners on a battle banner.

#### Boss drafts (for the PM and the bosses lane; not in text.json)
Mechanics are from rules R-11.7. Intro lines fit in about 60 characters, and hints are one sentence.
| Boss | Region | Intro line | How to beat it |
|---|---|---|---|
| The Dredger | Reedwater, the mill dam | It digs a new channel every turn, and the river follows. | Turn its dig away from the houses, then bolt the water it cut. |
| The Anchor | Gale Cliffs, the blowhole | A Shellback grown so huge it never moves. | It can't be moved, so move everything else out of its line. |
| The Choir | Rime Fens, the still pool | Three Tidecallers singing one flood. | All three must fall, so freeze one and bolt the water the others sing up. |
| The Maelstrom, then the Engine | the Drowned Bay | The Engine's eye, and the Engine turning under it. | Let the eye eat its own, then break the Engine before its strikes chain. |

Suggested `regions[*].boss` labels: "The Dredger at the mill dam", "The Anchor in the blowhole", "The Choir in the still pool". These keep the current pattern.

**Verified:** `pnpm check` passes (54 files, 515 tests after `git merge main`), and `pnpm build` passes. I checked the run screens by eye at 667×375 and 1280×720 through `?scene=run`.
**Assumed:** I did not see the cue lines on a real Millrace help line. Only the 9 cues that integrate maps are live today, and the 6 new ones wait on the Request below. The 75-character cap is my reading of hud2's "about 2 lines" clamp.

**Proposed decisions**
- PD-W2-1: `text.records[3]` is the final's page. It is found when the Engine breaks and is shown from the run-won screen. `recordPage` never returns it.
- PD-W2-2: a tutorial cue is at most 12 words and 75 characters (validator).

**Open issues**
- `results.lost` and `run.again` are still unused (see Requests).
- The HUD's battle result panel (`resultWords` in `src/ui/words.ts`) hard-codes its titles and notes. With a won final, "The Engine is broken" appears on the HUD panel and then again as the run-won heading.

**Requests**
- **integrate (`src/scenes/battle.ts` `TUTORIAL_WORDS`):** add `deploy: 'deploy', move: 'move', ability: 'ability', friendlyFire: 'friendlyFire', blocked: 'blocked', forecast: 'forecast'`, so the short lines replace the long cue defaults. Optionally drop `houseHit`, which has no cue. The e2e at `tests/e2e/battle.spec.ts:448` expects `/Your wrights start on the lit tiles/`, and the new deploy line still matches it.
- **hud (`src/ui/words.ts`):** nothing is needed for `DEPLOY_HELP`, which now reads `text.tutorial.deploy`. Its comment ("it does not yet") is stale.
- **run-flow (`src/scenes/run/flow.ts`):**
  - In the lost branch of `endScreen`, after the reason line, add `resultLine(content.text, 'lost', run.seed)` as a `sw-run__muted sw-run__flavor` line. This uses `results.lost`.
  - On the won screen, add "Read the last page", which opens `finalPage(content.text)` in the record view (page "4 of 4" or unnumbered).
- **content / bosses lane:** the boss drafts above, and the `regions[*].boss` labels once the bosses ship.
- **PM:** note PD-W2-1 and PD-W2-2. design.md story beat 2 says "each region boss drops… a page". Beat 4 could add "and the Engine gives up the last page".
