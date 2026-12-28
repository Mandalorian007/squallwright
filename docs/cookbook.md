# Cookbook: how to add X

The exact files and steps for each common request, as the code stands on 2026-12-27 (change27,
which ran twelve owner requests as scratch trials and removed what tripped them). Every recipe
was traced in the code; line numbers are approximate, so search for the symbol.

**How to read a step.**
- **[data]** is a JSON edit; **[code]** is a TypeScript edit.
- What catches a forgotten step:
  - **V**: the content validator (`src/content/validate.ts`), which runs at load and in `pnpm test`;
  - **TS**: `pnpm typecheck`;
  - **T**: a named unit test;
  - **none**: nothing fails, the bug is silent. Look in the game.
- **⟳ registry**, **⟳ copykeys**, **⟳ testkeys**: wave-19 lanes that will remove or simplify this
  step. When one of them lands, it updates the recipe.

**Always finish with** `pnpm check` (typecheck, Biome, boundaries, public scan, unit tests) and a
look in the game: `NODE_ENV=development pnpm dev`. For a board, `?scene=maps&map=<id>&hand=1`
opens any map as a real battle. Rules changes need a DECISIONS line from the PM, and so does any
edit to `docs/rules.md`, `docs/architecture.md` or `src/rules/types.ts` (contracts).

| Request | Size today | Recipe |
|---|---|---|
| A map or battle | easy: 1 JSON + 2 lines in index.ts + its pool + its Spanish name | [Map](#map) |
| A story line or bark | easy: JSON only (and the Spanish line) | [Story](#story) |
| Copy (any player words) | easy: one JSON key | [Change a line of text](#copy) |
| A Spanish line | easy: one key in text.es.json or content.es.json | [Translate](#translate) |
| Rename a hero | one command | [Rename a hero](#rename-hero) |
| A rule number | easy: one number (+ docs/rules.md) | [Change a rule number](#ability) |
| An upgrade's number | easy: one constant in tuning.ts | [Change a rule number](#ability) step 2 |
| A third-star goal | one line in the map JSON | [Bonus goal](#bonus) |
| An unlock threshold | one number in unlocks.json | [Unlock threshold](#unlock) |
| A settings toggle | 4 files, about 15 lines | [Settings toggle](#settings-toggle) |
| A theme colour (threat red, a token) | one constant | [Theme colour](#colour) |
| An enemy variant (new numbers, an existing look) | units.json + text + es + where it stands | [Enemy](#enemy), "A variant" |
| Difficulty numbers | easy: one table row | [Difficulty](#difficulty) |
| A sound | easy to medium | [Sound](#sound) |
| An achievement | hub only; **the owner deploys** | [Achievement](#achievement) |
| An enemy | easy on an existing attack: 3 data + 2 code files; a new attack kind adds about 8 | [Enemy](#enemy) |
| A region | medium: 2 JSON + registry + story + maps | [Region](#region) |
| A weather card | large: about 25 files, many silent | [Weather](#weather) |
| A fourth hero | large: registry + content + model, portrait, ability | [Hero](#hero) |
| A change to the save's shape | small: 1 constant, 1 step, 1 test | [Save shape](#save-shape) |
| A HUD change (any button, chip, panel) | find the part, edit one file | [Where HUD things live](#hud-map) |
| An effect change (a spark, a flash, a death) | find the family, edit one file | [Where effects live](#fx-map) |
| A battle behaviour (taps, hint, tutorial, end of battle) | find the part, edit one file | [Where battle-scene things live](#battle-map) |

---

<a id="map"></a>
## A map or battle

Spot-checked by docs19 on a scratch branch (copy of Needles into the Gale Cliffs pool). Each
forgotten step failed as listed below. Once all steps were done, `src/content` and preview-truth
passed (177/178). The one failure left was the pinned pool list in step 4.

1. **[data] `src/content/data/maps/<region>/<id>.json`.** Copy a map from the same region (for
   example `gale-cliffs/needles.json`) and change it.
   - Keys: `id` (the file name), `name`, `region` (must match the folder), `kind: "battle"`,
     `rows`, `deploy`, `spawnZone`, `units`, `spawnSchedule`, `turnLimit`, `blurb`, `teaches`.
   - Optional: `enemyPool`, `deck` (a weather deck for this map only), `spawnCycle`, `spawnCap`,
     `starTurn`, `dev`.
   - `rows`: 8 strings of 8 tile codes from `gdwicrMh`. Ground `g`, deep water `d`, shallow `w`,
     ice `i`, chasm `c`, rock `r`, mountain `M`, house `h`. A map needs 2–5 houses.
   - `turnLimit` is 5 (or 4); `spawnSchedule` has `turnLimit - 1` entries.
   - The tile table is `docs/rules.md` §5.
   - The layout must differ from every other map: a straight copy fails `content/index.test.ts`
     "no two maps share a layout".
   - Catches: V (shape, sizes, deploy and spawn tiles standable) and `src/content/starts.test.ts`
     (no wright is in danger on deploy).
2. **[code] `src/content/index.ts`.** Add an `import x from './data/maps/<region>/<id>.json'` and
   a `{ path: '<region>/<id>.json', data: x }` entry in `rawEnglish().maps`. Catches: T
   (`src/content/maps-registered.test.ts` names any map file with no entry) and V (the pool says
   "not a map"). The list stays by hand: the e2e helpers and node scripts load content without
   Vite's glob import.
3. **[data] `src/content/data/regions.json`.** Add the id to the region's `mapPool`. A run draws
   `battles` maps from the pool by seed (`rules/run.ts` `regionMaps`). Catches: V (every non-dev
   map must be in a pool or be a boss map: "is in no map pool and is no boss map").
   - Reedwater's tutorial run ignores the shuffle: it plays `TUTORIAL_MAPS` in
     `src/scenes/flow.ts` (Millrace, Sluice, Reedbeds). Only edit that list to change a lesson.
   - The Daily Squall draws from every pool except Reedwater's. A new map there changes past
     days' maps: bump the cycle key (`squallwright-daily:v3:cycle:` in
     `src/game/daily/setup.ts` `cycleOrder`). The date seed (`squallwright-daily:v1:` in
     `src/rules/rng.ts`) only needs a bump when the day's other draws change.
4. **[data] `src/content/data/content.es.json` `maps.<id>`: `{ name, blurb }`** (and `lesson` if
   the map has one), in Spanish. Catches: T (`translations.test.ts` "translates every word
   field").
5. **Optional: [code] `src/content/regions.test.ts`.** The pool check reads the data (every
   battle map of the region is in its pool), so nothing to update. Add one invariant test for the
   map's idea there if it has one.
   - The daily cycle key in `src/game/daily/setup.ts` moves with the pool (regions2: v3), and the
     Daily #7 tests (`hint9.test.ts`, `readout.test.ts`) pin their pool to Needles.
   - Balance: `node scripts/kit-stats.ts 80 --battles --houses --bot=strong,casual <id>` for a
     lone-battle 3★ rate (strong ~40–55%), then a full `--houses` run.
6. Check it: `nice -n 5 pnpm exec vitest run --maxWorkers=3 src/content src/scenes`, then open
   `?scene=maps&map=<id>&hand=1`.

A **boss map** is the same, with `kind: "boss"` and the region's `bossMap` set to it.

The title's **Battles** list (`src/game/battles.ts` `battleList`) reads the pools and boss maps,
so a new map shows there by itself, locked until a player wins it in a run. Nothing to add.

<a id="story"></a>
## A story line or bark

1. **[data] `src/content/data/story.json`.**
   - `scenes.<id>.lines[]`: `{ who, text, mood? }`. Each scene has 2–4 lines (`arrive:`, `lost:`
     and `next-storm` 3 at most: `story.test.ts`), each at most 14 words and 80 characters.
   - **Spanish: `content.es.json` `story.scenes.<id>.lines[]` matches by position**, not by
     text. Add, drop or move the same line there in the same place, or every Spanish line after
     it shifts onto the wrong speaker. Catches: T (`translations.test.ts` "as many lines as the
     English" and "translates every word field").
   - A hero's name in a line is plain text; `scripts/rename-hero.mjs` keeps it in step.
   - `who` is one of `SPEAKERS` in `src/content/story.ts` (the three heroes, narrator, villager,
     drowned, dredger, anchor, choir, engine).
   - `mood` is neutral, happy or worried.
   - Barks: `barks.<trigger>.<hero>[]` (at least 2 lines each, at most 10 words). Only `allyHurt`
     may use `{name}`.
   - Catches: `validateStory` and `src/content/story.test.ts`.
2. A **new scene** also needs its id in `SCENE_IDS` (`src/content/story.ts`) and a rule for when it
   plays: `scenesBeforeBattle` / `scenesAfterBattle` in the same file. Catches: T for the id; none if
   it never plays.
   - Some ids already have a rule and only need the JSON (story21): `arrive:<region>` plays before
     a region's first battle (full party only), `lost:<region>` when a run is lost there (every
     story region must have one; V names a missing one).
   - Each break plays one scene, the first unseen candidate. To play one straight after another,
     add it to `STORY_FOLLOWS` (the ending is followed by `next-storm`).
   - Scene backdrops: `src/ui/backdrops.ts` `backdropFor` (falls back to `village`).
   - Portraits: `src/ui/portraits.ts`. A new speaker needs `SPEAKER_NAME`, `SPEAKER_COLOR` (TS) and
     a `DRAW` entry (T, `portraits.test.ts`).
3. `acts` (`{"1": "Act I ends", "3": "Act II ends"}`) is keyed by regions finished. Nothing
   checks it.

<a id="copy"></a>
## Change a line of text (any player-facing words)

Every word a player sees is in **`src/content/data/text.json`**, in sections, apart from the
exceptions listed under step 1. Game code reads it by key: `t('settings.reset')`, from
`src/content/copy.ts`. To reword something, edit the JSON. No code changes.

1. **Find the key.** `grep -rn "the words" src/content/data`. The section usually names the screen:

   | Section | Words |
   |---|---|
   | `title`, `settings`, `menus` | Title screen, settings sheet, Battles list, How to play button, idle nudge |
   | `flow`, `runView`, `run`, `screens`, `results`, `records` | Region map, run screens, results, record pages |
   | `lifetime` | Records page (lifetime counts, achievement how-to lines) |
   | `story` | Story card buttons and labels (the scene lines are in `story.json`) |
   | `words` | Threat sentences, chips, status words, hero roles, weather words, boss-fall lines |
   | `model`, `heroPanel`, `hint`, `cues`, `tutorial` | The prompt line, hero panel, Hint lines, tutorial cues |
   | `kit`, `readout`, `outcome`, `intro`, `portraits` | Kit card over the ability button, end-turn readout, preview outcome, first-sight cards, speaker names |
   | `units`, `weather`, `regions`, `howto`, `daily`, `levels`, `ui` | Inspect cards, region intros, How to play, Daily Squall, Battles list |
   | `stormwatch`, `boot`, `crash`, `share`, `install`, `system` | Hub linking, boot and fallback screens, the crash card, share text, install prompt, manifest |
   | `hud` | Battle HUD, by part (`hud.abil`, `hud.end`, `hud.insp`, `hud.weather`, `hud.pause`, `hud.dock`, `hud.undo`...; see [Where HUD things live](#hud-map)) |
   | `battle` | The battle scene's help line: refusals, "has moved", the peek-chip line |

   Not in text.json:
   - ability `name`, `action`, `effect` and `text`, and upgrades: `abilities.json` and `upgrades.json`;
   - story scenes and barks: `story.json` (see [Story](#story)).

   To find where a key is used: `grep -rn "'settings.reset'" src`.
2. **Edit the words.** The game fills the holes in braces, so keep them:
   - `{who}`, `{n}`: values the code passes (`t('hint.hitsFor', { n })`).
   - `{bolt.damage}`, `{bolt.range}` ("1 to 4"), `{bolt.maxRange}`, `{wren.hp}`, `{beetle.attack}`:
     rule numbers. They are filled from `abilities.json` and `units.json` when the content loads
     (see [Change a rule number](#ability)).
   - `{n, plural, one {# Drowned} other {# Drowned}}`: a plural, ICU style (`=0 {…}` works too).
     A JSON `{ "one": "…", "other": "…" }` object picked by `n` also works.
3. **Check it.** Run `pnpm exec vitest run src/content`. The validator checks:
   - lengths: cue ≤ 12 words and 75 chars, action 3–6 words, effect ≤ 100 chars, copy ≤ 140
     chars, free-form sections ≤ 320 chars;
   - sentence case;
   - balanced holes;
   - rule numbers that exist.

   No other test should care: specs and unit tests read words through the copy table
   (`copy('key')` / `t('key')`) or a `data-testid` (testkeys). If one fails on your new words, it
   pins English: make it read the key. `node scripts/scramble-copy.mjs` rewrites every line at
   once to prove it (see docs/testing.md, "Copy and taps in specs").

**A new line of text** (a new label or message):
1. Add a key to that screen's section in text.json, or add a new section. Any top-level key is
   accepted and checked as copy.
2. In the code, `import { t } from '<path>/content/copy'` and call `t('section.key', vars)`. Keys
   are typed from the JSON, so a typo fails `pnpm typecheck`. For a key built at run time, use
   `` tx(`kit.${id}.verb`) ``. It is not type-checked.

`pnpm check:copy` (`scripts/check-copy.mjs`) runs in `pnpm check` and both gates. It fails on a
sentence or label literal left in `src/ui`, `src/scenes`, `src/game` or `src/stormwatch`.
- A string that only looks like words (a font name, a CSS grid area) takes a
  `// copy-ok: <reason>` comment.
- Dev screens are allowlisted in the script's `ALLOW`.

<a id="translate"></a>
## Translate (a locale, a line, a fit fix)
**Design (i18n22).** English stays the source: `text.json` and the content JSON. Each locale adds
two overlay files in `src/content/data/`:
- `text.<l>.json`: the same shape as `text.json`, only the leaves it translates.
- `content.<l>.json`: `units`, `abilities`, `upgrades`, `regions`, `maps` (by id) and `story`.
  Hero and region proper names stay English.

`src/content/locale.ts` merges an overlay over English *before* validation and rule-number
filling, so `{bolt.damage}` holes stay identical in every language. A key with no translation
falls back to English, and the dev build warns once (`[i18n] text.es.json is missing N key(s)`).
Translations are validated for holes and shape. The English style rules (length, casing) are
skipped for them. Plurals use ICU in either file: `{n, plural, one {# casa} other {# casas}}`.

**Which locale.** The locale is fixed once per page load: `?lang=` first, then the saved
setting (`settings.lang`), then `navigator.language`, then English. `src/game/locale-boot.ts`
sets it, and `main.ts` imports that file first. It reads the setting through the settings store,
because `content/` may not touch storage. Code that reads copy earlier gets the URL and browser
choice from `activeLocale()`. Many modules read `t()` when
they load, so the language changes only on a reload. The Language row is in the title's
Settings, and in the pause Settings during a run battle only (fix23a: the run saves after every
move and the stores flush on pagehide, so Continue comes back to the same turn; the note says
so). A daily or a replay is not saved partway, so its pause sheet has no Language row. It saves
and reloads. `<html lang>` and
`<html data-locale>` follow the locale.

**Change one Spanish line.** Edit its key in `text.es.json` (UI words) or `content.es.json`
(units, abilities, upgrades, regions, maps, story). Keep every `{hole}` the English line has.
- Catches: T (`translations.test.ts`: the holes match, no unknown key, every word field
  translated; story scenes the same line count as the English).
- `src/ui/es23.test.ts`, `src/content/fix24a-copy.test.ts` and `src/ui/fix24a.test.ts` pin a few
  whole Spanish sentences for their grammar (articles, contractions). Reword one of those and
  its expected line changes with it; that is the test doing its job.
- Verify: `nice -n 5 pnpm exec vitest run --maxWorkers=3 src/content src/ui` and
  `node scripts/check-copy.mjs`; look at it with `?lang=es`.

**Add a locale.** Add it to `LOCALES` in `locale.ts`, add both overlay files and the
`settings.languages.<l>` name. `src/content/translations.test.ts` then fails on unknown keys or a
hole that differs from English.

**Pseudo-locale.** `?lang=xx` (dev) makes accented, ~40 % longer English at run time. Use it to
find layout that breaks on longer words. `tests/e2e/i18n22.spec.ts` checks these screens under
`es` and `xx`, at 390×844 and 844×390:
- title, settings, region map, battle HUD, result card, records and achievements, story card
- difficulty picker, the reward, upgrade and boss-reward picks, the won run
- a boss battle and the final battle, The End
- the daily card, the pause sheet and the how-to sheet

Set `I18N_SHOTS=<dir>` to write the Spanish 390×844 screenshots there.

**Rules for code.**
- Never test or regex English copy in code. Build the probe from the key instead (see
  `isMoveLine` and `model.litTarget` in `src/scenes/battle/peek.ts`).
- Never select in CSS by an English `aria-label`. Use a `data-act` attribute.
- `scripts/check-copy.mjs` (i18n2) flags two more kinds of string:
  - a single capitalised word in a player-facing sink: an `aria-label`, `title`, `alt` or
    `placeholder` attribute, a `text` or `label` property, or `.textContent`
  - words next to a template hole (`${n} of 3 stars`)

  Names that stay English (Squallwright, Discord) carry a `// copy-ok:` comment that says why.
- Tap and Click: `kitWhere`, `tapText()` (`src/ui/hud/copy.ts`) and `mouseWords()`
  (`src/ui/words.ts`) take the words from `model.tap` and `model.click` (es: "Toca" and
  "Haz clic en"). Don't swap English "Tap" with a regex.
- "the beetle": use `theUnit()` (`words.the`). Spanish leaves the article out.
- Hub achievement names are English on the hub. The Records page shows `words.ach.<id>`.
- The rules layer may name things in English (goal and aim strings). The UI words them from copy
  keys (`goalText` in `src/ui/words.ts`, `AIM_KEY` in `src/ui/hud/render.ts`).
- Fix an overflow with CSS (wrap, clamp), never by shortening English. Locale-only CSS is scoped
  `:root[data-locale]:not([data-locale="en"])` (see the i18n22 block in `src/ui/carnival.ts`).

<a id="ability"></a>
## Change a rule number (e.g. Bolt 3 → 4)

1. **[data] Change the number.** Abilities are in `src/content/data/abilities.json` (`damage`,
   `minRange`, `maxRange`). Units are in `units.json` (`hp`, `move`, `armor`, `attack.damage`).
   The rules read the number from here, and so does every line of copy that states it:
   - the ability's own `text`, `effect` and `action` use `{damage}`, `{range}` and `{maxRange}`;
   - text.json, `upgrades.json` and the ability need line use refs such as `{bolt.damage}`;
   - the kit card and the ability stats read the live numbers from the entry at run time,
     upgrades included.

   `src/content/copy.test.ts` ("changing Bolt damage in the data updates every Bolt string")
   proves it. A hole that names no number, such as `{bolt.dmg}`, fails validation.
2. **Rule tunables in TS** (D-082). The player-facing rule numbers that are not per-ability data
   live in `src/rules/tuning.ts` (re-exported from `rules/types.ts`): `GROUNDED_REACH`,
   `HEADWIND_IMPACT`, `SHATTER_BONUS`, `SPAWN_BLOCK_DAMAGE`, `SQUALL_DAMAGE`, `BOLT_SHOCK`,
   `BUMP_DROWNED`, `BUMP_HERO`. Change the number there; copy states them through
   `{rules.shatter}`, `{rules.spawnBlock}`, `{rules.squall}`, `{rules.boltShock}`,
   `{rules.bumpDrowned}`, `{rules.bumpHero}`, `{bolt.longReach}` and `{gust.headwind}`
   (`tuningRefs` in `content/validate.ts`), so every card follows. The upgrade numbers live there
   too (change27): `GALE_REACH` (`{gust.galeReach}`, the reach with Gale), `HOARFROST_BITE`
   (`{rime.hoarfrost}`), `SPLINTER_DAMAGE` (`{rules.splinter}`), `GLACIER_BITE`.
   - A new tunable: a constant in `tuning.ts` (`rules/types.ts` re-exports the whole file, so no
     edit there) and a ref in `tuningRefs` if a card states it.
   - Never type a rule number into card words: `src/content/rule-digits.test.ts` fails on a digit
     outside a `{hole}` in units, abilities and upgrades (English and Spanish).
   - Verify: `nice -n 5 pnpm exec vitest run --maxWorkers=3 src/content src/rules src/ui`. The one
     test meant to fail is `index.test.ts` "numbers match docs/rules.md": propose the rules.md
     line to the PM.
   Still elsewhere in TS, with literal copy to grep: `GLASS_MAX`, `MEND_WIN`, `MEND_CLEAN`,
   `MEND_CORE` (`rules/run.ts`); `BATTLE_TURNS` and the house limits (`content/validate.ts`).

   ⟳ registry (rule constants into data).
3. **Tests and fixtures.**
   - Run `pnpm test`. The situation fixtures (`src/rules/situations/`), golden runs
     (`src/game/daily/*.json`) and HUD tests name the cases that moved. Update the expected
     values, after checking each change is the one you meant.
   - `src/rules/preview-truth.test.ts` must stay green: previews must still equal results.
4. **Balance.** Run `pnpm balance -- 300` and `node scripts/kit-stats.ts --maps` (see its header).
   Compare against the targets in `design.md` "Targets".
5. **Docs.** Update `docs/rules.md` (PM-owned: propose the line) and the hero table in `design.md`.

<a id="difficulty"></a>
## Change difficulty numbers

Example: Tempest should also give regular Drowned +1 HP.

1. **[data, one edit] `src/rules/difficulty.ts`, the `DIFFICULTY` table.** One row per level:
   `easyWaves` (halve every wave, the Easy path), `waveBonus` (extra marks on each wave turn) and
   `drownedHp` (extra HP for regular Drowned). Keep the `squall` row all zeros: it is the tuned
   game. Nothing else holds these numbers.
2. **[data] The words, if the change shows.** `src/content/data/text.json`, section `difficulty`:
   each level's `name` (10 characters or fewer) and `line` (60 or fewer). A line that names what a
   level does ("Bigger waves") must still be true. ⟳ copykeys.
3. **Tests.** `pnpm exec vitest run src/rules/difficulty.test.ts` reads the table, so it follows
   the edit; it fails only if a level stops being gentler/harder than Squall.
4. **Balance.** `node scripts/kit-stats.ts 40 --houses --bot=strong,casual --difficulty=<id>`
   (also `scripts/balance.ts --difficulty=<id>`). Targets: Calm casual runs won 95% or more;
   Tempest strong 3 stars on regular battles about 20–30%; Squall unchanged.
5. **Docs.** The table in `docs/rules.md` R-14.7.
6. **When the player is asked** is not in the table: `pickThenNewRun` in `src/main.ts` (once,
   after a first run; flag `seenPicker` in `src/game/settings.ts`). In e2e, set a level through
   Settings (`set-difficulty-<id>`); `pickDifficulty(page)` only answers the sheet if it shows.

<a id="sound"></a>
## A sound

1. **[code] Define it in `src/audio/bank.ts`.**
   - Add an entry to the right group (ui, lightning, feel, forces, damage, cold, terrain,
     almanac, drowned, flow, bosses, stings, …). Use `sfx(spec, group?, maxVoices?)`, built from
     `./synth` (`oneShot`, `tone`, `noise`, `bell`, `hit`, filters, `swell`, `at`).
   - The name's prefix picks the bus: `ui.` → ui, `music.` → music, anything else → sfx.
   - Catches: T (`bank.test.ts`: valid spec, ≤ 6 s, no loop unless `amb.`).
2. **[code] Play it.** Use the first that fits:
   - **A rules event:** in `src/audio/cues.ts` `planCues`, call
     `add('<name>', { at, delay, gain, rate, pan })` in that event's `case`. A new `GameEvent`
     type is caught by TS (the `never` default). Add the event to the hand-kept `EVERY` list in
     `cues.test.ts`: every non-silent event must make a sound.
   - **Presentation:** add to `StingName` and call `sting(name)` (`src/audio/stings.ts`).
   - **A hit-stop blow:** `src/audio/blows.ts`.
   - **A UI sound:** call `sound(name)` from `src/audio/index.ts`.
3. List it in `src/audio/README.md`. Listen in the dev audio screen (`?scene=audio`).

**Music.** `src/audio/score.ts` `themeFor`:
- if a boss in `BOSS_THEMES` is on the board, its theme plays;
- otherwise the region's theme plays (`theme` in `src/content/registry.ts` `REGIONS`), falling
  back to the first region's.
- A new theme needs: a theme function, `THEME_IDS`, `THEMES`, and `BOSS_THEMES` if a boss unit
  plays it. A region's boss theme is its registry `bossTheme`.
- Catches: T (`score.test.ts` loops over `THEME_IDS`).

<a id="achievement"></a>
## An achievement

The rewards live in the **Stormwatch hub** (a separate repo, `stormwatch`), not in the game.
Changing a reward is a hub deploy, never a game release. **The owner does the hub deploy.**
Agents prepare the change and tests. The contract is [hub.md](hub.md).

**A rule over facts the game already sends** (hub only):
1. **Hub: `src/features/games/squallwright.ts` `rules`.**
   - Add `{ rule_id, on: 'battle_ended' | 'run_ended', when(p), grant: { kind, title, about, item_id? }, once }`.
   - Helpers: `won`, `bossFelled`, `felled(boss)`, `int(p, k)`.
   - Facts on `battle_ended`: won, turns, houses_lost, glass_left, kills, wrights_down,
     play_seconds, region?, boss?, daily?, daily_date?.
   - Facts on `run_ended`: won, regions_cleared, battles_won, glass_left, duration_ms,
     play_seconds, cores?.
2. **Hub: `src/features/games/new-games.test.ts`.** The "rewards are the names the game was
   promised" test pins every `rule_id` → title; add yours, plus a threshold case.
3. **Game, so dev, tests and the Records page match:**
   - `src/stormwatch/rewards.ts`: the achievement in `ACHIEVEMENTS` and its rule in `hubRewards`
     (the dev fake hub and the title's Records page both use them), and `fake.test.ts`;
   - its how-to line in `text.json` `lifetime.achievements` (T: `src/game/records.test.ts`);
   - the Rewards table in [hub.md](hub.md).
4. 👤 **The owner deploys the hub**: back up, `npm run hub:preflight`, then `npx convex deploy`
   with the deploy key (stormwatch `docs/deploy.md`). Rules fire on new events only, so past play
   does not earn it.

**A new fact** (a game release plus a hub deploy, the hub first):
1. Game, `src/stormwatch/payload.ts`: the field, a `LIMITS` bound, the facts builder (leave the
   key out when unset).
2. Game, `src/stormwatch/reporter.ts`: the emit sites.
3. Game tests: `payload.test.ts`, `reporter.test.ts`. Update [hub.md](hub.md).
4. Hub: add the field to the strict events schema **as optional**. An unknown key rejects the
   event, so 👤 deploy the hub first, then ship the game.

Never contact the real hub from a lane: dev and tests use the fake.

<a id="enemy"></a>
## An enemy (a new Drowned)

Traced by building two (enemies21, wave 21): the **Harpooner** (an existing kind, `line` with
`drag`) and the **Raker** (a new kind, `sweep`). After that lane, an enemy on an existing attack
kind is **4 files plus where it stands**. The intro card list, the e2e intro list, the dev
units board and the model tests now read the new kind on their own.

**Reusing an attack kind** (melee, sweep, lob, flood, pull, line, strikes):
1. **[data] `src/content/data/units.json`.** Copy a Drowned entry.
   - Keys: `id, name, side: "drowned", hp, move, size, armor, braced, flier, boss, drinksLightning, freezable, attack, abilities: [], nextPhase: null`.
   - Attack fields:
     - melee: `damage`
     - sweep: `damage` (size 1 only)
     - lob: `damage, minRange, maxRange`
     - flood: `size, reach, frost?`
     - pull: none
     - line: `length, damage, dig, drag?, both?` (`drag` on a non-boss is a hook: the words say
       "Hook", not "Chain")
     - strikes: `count, damage`
   - Edit the JSON as text. A script that re-dumps it rewrites the whole file, and Biome keeps
     the expanded objects.
   - Catches: V.
2. **[data] `text.json`.**
   - `units.<id>`: `{ fullName, title, lore, tip }` (lore and tip ≤ 140 chars).
   - `intro.unit.<id>`: `{ name, line }` (line ≤ 90 chars). This is the first-sight card. Every
     Drowned with intro words gets a card (`src/ui/intro-card.ts` reads `units.json`), and the e2e
     `INTRO_KINDS` reads the same keys.
   - Write numbers as holes, not digits: `{<id>.attack}` is the damage, and every other numeric
     attack field has its own name, e.g. `{harpooner.length}`, `{harpooner.drag}`
     (`src/content/template.ts` `ruleVars`).
   - Catches: V; `pnpm check:copy`.
3. **[data] Where it stands.** It needs all three, or nobody meets it:
   - a region's `enemyPool` in `regions.json` (waves);
   - a map's opening `units` (swap a beetle);
   - `reedwater/sandbox.json` `units` and `enemyPool` (the dev board with every regular Drowned).
     The sandbox is held to 9 Drowned plus spawns (`content/index.test.ts`, D-014); trim its
     `spawnSchedule` if needed.
   - Regions 2–3 make beetles `hardy` (4 HP). A new kind that stands in for a beetle there
     should be hardy too, or the region gets easier (enemies21 kit-stats). `hardy.test.ts` lists
     them.
   - Catches: V for a bad id; **none** if you forget.
4. **[code] Model: `src/render/units/drowned.ts`.** Add `buildX()` and `animateX()` (the
   Harpooner and Raker are the newest patterns). Then in `src/render/units/kinds.ts`:
   - add the id to `UNIT_KINDS` (`UnitKind` is derived from it);
   - set `UNIT_SCALE` (small Drowned are 1.14–1.45);
   - add a `buildKinds()` entry (TS).
   - `kinds.test.ts` then holds it to a small Drowned's size (T): lower than wide, |x|,|z| ≤ 0.55,
     minY ≥ −0.04, and shorter than every boss (keep maxY × scale under about 0.86).
   - The dev units board (`?scene=units`) places it in row 6 by itself (optional `SPOTS`).
5. Optional: death voice pitch in `src/audio/cues.ts` `VOICE_RATE`. The attack sound comes from
   its kind (`ATTACK_SOUND`).
6. Tests and docs:
   - a rules test on the real content (`src/rules/enemies21.test.ts` is the pattern);
   - an e2e that meets it (`tests/e2e/enemies21.spec.ts`: card, then threat marks via
     `__swMarks.census`);
   - `node scripts/kit-stats.ts --houses --bot=strong,casual` before and after;
   - `docs/rules.md` R-11.1 (PM) and the Drowned table in `design.md`.

**A variant** (change27: new numbers and words, an existing look, e.g. "a tougher beetle") skips
step 4: give it `"looksLike": "<a Drowned id>"` in units.json and it draws with that model (its
voice pitch defaults to 1). Steps 1–3 as above, plus its Spanish in `content.es.json`
`units.<id>` (T: "translates every word field"). Catches: T (`render/units/models.test.ts` fails
on any unit with no model and no `looksLike`: such a unit is invisible on the board); V
(`looksLike` must name a Drowned with a model of its own).

**A new attack kind** adds these steps, **in this order** (the union turns on the TS checks):
1. `src/rules/types.ts`: `Intent` and `AttackDef` unions (PM-owned contract: propose it).
2. `src/content/validate.ts`: `ATTACK_KEYS` (typed by `AttackDef['kind']`, so TS), plus
   `ATTACK_OPTIONAL` and a case in `checkUnit` (none: a missing case passes any numbers).
3. `src/rules/drowned.ts`: `intentTiles`, `optionsAt`, `attackUnit` (TS). Review `optionValue`
   (generic scoring, none: a house +10, a hero +6, another Drowned −10 per tile).
4. `src/render/intents.ts` `INTENTS` (TS; drop tiles off the board with `board.kind(x, y)`);
   `src/ui/words.ts` `intentWords` (TS; words in text.json `words.intent`. `attackOutcome` +
   `hitParts` name what it will hit); `src/audio/cues.ts` `ATTACK_SOUND` (TS) and the melee
   sound delay next to it (none).
5. Feel, all none: `src/fx/contact.ts` `attackLead` and the `src/render/playback.ts` `windUp`
   lunge (a blow that lunges needs both, or the hit lands before the lunge).
6. Rules tests (tiles, edges, houses, frozen, the AI's aim). A situation fixture in
   `src/rules/situations/` is optional. `preview-truth.test.ts` only samples it once a real map
   or pool spawns the unit.
7. `docs/rules.md` R-11.2 and R-11.4 (PM).
8. Dev scenes, the fake rules and the test content list kinds by hand. They don't need the new
   kind; TS says so if one does.

**A new boss** also needs:
- `boss: true` plus a `dive`/`exploit` in units.json;
- per-boss mechanics in `src/rules/bosses.ts`;
- situation fixtures in `src/rules/situations/boss-fixtures.ts`;
- `src/game/controller/assist.ts` `BossRule`;
- `src/ui/hint.ts` rule cases;
- the weak-spot line: a case in `src/ui/hud/copy.ts` (`bossWeakSpot`), words in text.json `hud.boss`;
- `BIG_KINDS`/`BOSS_KINDS`/`REGION_BOSS_KINDS` in `kinds.ts`, with the model in
  `render/units/bosses.ts`;
- a speaker and portrait (Story step 2);
- `BOSSES` in `audio/cues.ts`;
- `BOSS_THEMES` in `audio/score.ts`.

<a id="rename-hero"></a>
## Rename a hero

The name is set once, `units.json` `<id>.name`; `registry.ts` `HEROES` reads it, so every card,
bark and HUD line that names a hero follows. Prose that says the name (story lines, upgrade text,
map blurbs, in every language) is rewritten by one command:

```
node scripts/rename-hero.mjs osric Oren --dry   # what would change
node scripts/rename-hero.mjs osric Oren         # do it: whole words, every word file
nice -n 5 pnpm exec vitest run --maxWorkers=3
```

The id (`osric`) never changes: saves and code key off it. Tests read names from `HEROES` (unit)
or `heroName(id)` (e2e helpers), so none should break; trialled for all three heroes. Look at
the story and How to play screens if the name is much longer (the i18n22 e2e checks fits).
Code comments still say the old name; that is harmless.

<a id="bonus"></a>
## A third-star goal (bonus)

One line in the map JSON: `"bonus": { "kind": "<kind>", "n": <count> }` (`quick` takes
`"turn"`, `noHurt` takes nothing). The kinds are `BONUS_KINDS` in `src/rules/bonus.ts`:
multiKill, quick, noHurt, weatherKill, fallKill, bumpKill, crushKill, shatterKill, chainKill,
feedKill. The words come from text.json by kind, so no copy to write.
- Catches: V (`checkBonus` in `content/validate.ts`: the count fits, a fall needs a drop on the
  board, a quick turn is after the last wave and inside the limit).
- `fallKill` maps are each checked for a usable drop (`src/scenes/fix26a.test.ts`, from data).
- Verify: `nice -n 5 pnpm exec vitest run --maxWorkers=3 src/content src/scenes src/rules`, then
  play it at `?scene=maps&map=<id>&hand=1`.

<a id="unlock"></a>
## An unlock threshold

`src/content/data/unlocks.json` `unlocks[].stars` (low first). Records and the toasts read it.
- Catches: `src/content/unlocks.test.ts` (order, ids).
- `tests/e2e/unlocks21.spec.ts` seeds stars against these numbers. Its first test, "the seeds fit
  the thresholds", says which seed a change moved out of step; re-count that seed.
- Verify: `nice -n 5 pnpm exec vitest run --maxWorkers=3 src/content src/game` and
  `NODE_ENV=development node scripts/e2e-lock.mjs run -- pnpm exec playwright test --workers=2 tests/e2e/unlocks21.spec.ts`.

<a id="settings-toggle"></a>
## A settings toggle (an on/off row)

1. **[code] `src/game/settings.ts`.** Add the field to `Settings` (optional, `name?: boolean`:
   older slots lack it), and its name to `SETTING_FLAGS` so the slot guard accepts it. A default
   other than off goes in `DEFAULT_SETTINGS`. If it changes the page, apply it in
   `applySettings`. Catches: T (`settings.test.ts` "turns down a wrong type in every field" fails
   on a field the guard does not check).
2. **[data] `text.json` `settings.<name>`** (and a `…Note` line if it needs one), and the same keys
   in `text.es.json`. Catches: T (translations coverage), `node scripts/check-copy.mjs`.
3. **[code] `src/ui/settings.ts`.** The word in `SETTINGS_WORDS`, then a `switchRow(doc, W.<name>,
   'set-<name>', () => s.<name> === true, (v) => set({ <name>: v }))` in the list (the haptics
   row is the pattern; `segmented` for a choice of more than two).
4. Verify: `nice -n 5 pnpm exec vitest run --maxWorkers=3 src/game/settings.test.ts src/ui` and
   the settings e2e: `NODE_ENV=development node scripts/e2e-lock.mjs run -- pnpm exec playwright test --workers=2 tests/e2e/settings20.spec.ts`.
   The slot's version stays 1 (an optional field is not a shape change).

<a id="colour"></a>
## A theme colour

- **The threat red and its dark partner**: `THREAT_STD` in `src/game/a11y/cb.ts` (`mark`,
  `stripe`), the one place they are written. The HUD tokens, palette, look, floaters, overlays
  and CSS read it (`${THREAT_STD.mark}` in CSS). The colour-blind set is `THREAT_CB` beside it.
  Catches: T (`src/game/a11y/threat-source.test.ts` fails on a typed copy elsewhere).
- **Other HUD colours**: `HUD` in `src/game/hud-tokens.ts` (CSS vars `--sw-*` come from it);
  `hud-tokens.test.ts` holds contrast at 4.5:1.
- **Board and scene colours**: `PALETTE` in `src/game/palette.ts` (and `look.ts` for the looks);
  a hero's colour is `registry.ts` `HEROES.<id>.color`.
- Verify: `nice -n 5 pnpm exec vitest run --maxWorkers=3 src/game src/ui src/render`, then look
  at a battle in both colour modes (Settings, Colour-blind).

<a id="region"></a>
## A region (before the Bay)

Region identity (music, bot order, hub boss, achievement) is one entry in
`src/content/registry.ts` `REGIONS` (wave 19 registry). `registry.test.ts` checks it against the
content.

1. **[data] `regions.json`.** Add an entry before `drowned-bay`; the key order is the offer order.
   - Fields: `id, name, order: "free", battles, blurb, mapPool, bossMap, hardy?, enemyPool, deck`.
   - Catches: V. `regions.test.ts` keeps the Bay last.
2. **[code] `src/content/registry.ts`.** Add the id to `STORY_REGION_IDS` (before `drowned-bay`,
   same order as regions.json) and an entry to `REGIONS`:
   `{ theme, bossTheme, hubBoss, achievement, botOrder }`.
   - `theme`/`bossTheme`: a theme id from `audio/score.ts` (reuse one, or see Music in
     [Sound](#sound)). `hubBoss`: the boss UNIT on the boss map. `achievement`: the hub's reward
     for that boss, or null. `botOrder`: where `pnpm balance`'s bot takes it.
   - Catches: TS (the `satisfies` and `STORY_REGION_IDS`), T (`registry.test.ts`: order, themes,
     boss unit; `payload.test.ts`).
   - This feeds the music, the bot's `REGION_ORDER`, `stormwatch/payload.ts` `REGION_BOSSES`,
     the dev mirror of the hub rewards (`stormwatch/fake.ts`) and the record pages.
3. **Maps:** follow [Map](#map) for each pool map and the boss map, in `maps/<region>/`.
4. **[data] `text.json`:**
   - `regions.<id>`: `{ intro, boss, at: { x 0–100, y 0–64 } }`. The region map draws the marker
     and river from `at`.
   - Today's positions: reedwater 22,22; gale-cliffs 54,12; rime-fens 80,26; drowned-bay 50,50.
   - Add one more `records` page: the count must equal `STORY_REGION_IDS.length` (V).
5. **[code+data] Story:** `'meet:<id>'` and `'boss:<id>'` in `SCENE_IDS`
   (`src/content/story.ts`), and both scenes in `story.json` (T). Revisit `acts`. story21: a
   `lost:<id>` scene too (its id in `SCENE_IDS`; V fails without it), and optionally an
   `arrive:<id>` scene (JSON only).
6. **Hub (👤 the owner deploys):** `LIMITS.regionsCleared` (+1) in `src/stormwatch/payload.ts`;
   the hub's `SQUALLWRIGHT_BOSS_OF` and its test.
   - **Deploy order is a trap either way:** hub first flags old clients' won runs
     (`won_without_every_region`); game first gets `regions_cleared` rejected. Ship them close
     together.
7. Optional: a backdrop in `src/ui/backdrops.ts` (falls back silently).
8. Tests that still pin the region list: regions, story, validate, bot, payload, reporter, score,
   music, hardy, words, peek, intro-campaign, bossfall, story-card, `scenes/run/testing.ts`.
   ⟳ testkeys.
9. Docs: `docs/rules.md` R-0.7 and R-9.6 (PM); `design.md` "Run and story".

<a id="weather"></a>
## A weather card

The biggest silent-failure risk: several `switch`es with no default and a `void` return pass
`tsc` and the tests, yet draw nothing. Check the result on the dev board (`?scene=board`).

1. **[code]** `WEATHER_KINDS` in `src/rules/types.ts` (PM contract; the `WeatherKind` union
   derives from it), and a `WEATHER` entry in `src/content/registry.ts`
   (`{ label, icon, stinger }`: the "Now:" flash name, the glyph, the arrival sound) (TS, T
   `registry.test.ts`).
2. **[data]** `text.json` `weather.<kind>`: `{ name, text, tip }` (V).
3. **[code] Rules, none:** `src/rules/almanac.ts` `roll()` and `weatherStep()`. New events go in
   the `GameEvent` union, `audio/cues.ts` `planCues` (TS), `rules/test/applier.ts`, and
   `cues.test.ts` `EVERY`.
4. **[code] TS-checked tables:**
   - `ui/glyphs.ts` `ICONS` (the registry's `icon`), and a `weather.<kind>` sound in `bank.ts`
     if the `stinger` is new;
   - `fx/storm.ts` `SKY`;
   - `ui/words.ts` `weatherEffect` and `weatherShort` (words in text.json `words.effect`, `words.short`).
5. **[code] Silent fallbacks, none:**
   - `ui/words.ts` band words (only rain, gust and frost are banded);
   - `ui/hud/copy.ts` `chipBand` and `ui/hud/inspect.ts` `hitsTile`;
   - `render/overlays.ts` `band()`;
   - `fx/overlays.ts` `setCard`;
   - `fx/index.ts` `weather()`;
   - `fx/durations.ts`;
   - `fx/storm.ts` particles;
   - `audio/mix.ts` ambience;
   - `game/tutorial/cues.ts` `cardTiles`;
   - `ui/intro-card.ts` `weather:<kind>` (words in text.json `intro`);
   - the dev screens.
   - ⟳ registry (one weather table).
6. **[data]** Put it in a region `deck` or a map `deck`.
7. Tests with kind lists: `fx/storm`, `fx/durations`, `audio/mix`, `ui/words`, `intro-card`.
   Damage from a new source also touches `rules/lightning.ts`, `rules/damage.ts` and the
   `render/playback.ts` `deathCause`.
8. Docs: `docs/rules.md` §9 and R-0.7 (PM).

<a id="hero"></a>
## A fourth hero

Still the largest request, but hero identity is now one table: `src/content/registry.ts`
`HEROES` (wave 19 registry). Names, colours (HUD tokens, palette, overlays, portraits, CSS
`[data-wright]` rules), the bot's loops, the hero lists, the barks' speakers and the tutorial's
`{hero}` words all read it. What is left is content, a model, a portrait and the ability.

**Decide first** where the hero joins. The party grows by one hero per Reedwater battle
(`rules/run.ts` `growParty`), so a 4th hero would join at the boss fight, and its `join:` scene
would replace `meet:reedwater`.

1. **[code] Contract (PM):** add the id to `WRIGHT_IDS` in `src/rules/types.ts` (`WrightId`
   derives from it). A new ability also goes in `AbilityId`; new upgrades in `UpgradeId`
   (and `DamageSource`/`Cause` if needed). This turns on every TS check below.
2. **[code] `src/content/registry.ts` `HEROES`:** `{ name, ability, lesson, color: { base, ui,
   pale }, ready? }`. Pick colours far from the others in hue and in grey (D-040; red is threat
   only). Catches: TS, T (`registry.test.ts`: name and ability match units.json, colours apart).
3. **[data] Content (V):** `units.json` (`side: "wright"`, `attack: { kind: "none" }`,
   `abilities: [<id>]`); `abilities.json`; exactly 2 upgrades in `upgrades.json`; `text.json`
   `units.<hero>`. "Three heroes" wording: `text.json` (ending, `run.lost`, `words`,
   `system.manifestDescription`). Raise the validator's minimum deploy tiles to 4, and give every map's
   `deploy` a 4th slot.
4. **[code] A new ability:** one entry in `ABILITY_HANDLERS` (`rules/abilities.ts`: `targets` and
   `apply`; TS), plus `content/types.ts` `ABILITY_IDS`. Per-ability presentation: `audio/cues.ts`
   the `cast` case and `CAST_LEAD` (= `fx/durations.ts` `WINDUP`, T); cast fx in `fx/contact.ts`
   and `fx/index.ts`; `ui/glyphs.ts` `abilityIcon`; `ui/hint.ts` `VERB` and `ABILITY` (words in text.json `hint.verb`, `hint.ability`); the
   `.sw-abtn[data-ability]` colour in `ui/carnival.ts`. A hero that reuses an ability skips this.
5. **[code] Model and portrait (TS):** `render/units/wrights.ts` (build + animate) and
   `render/units/kinds.ts` (`UNIT_SCALE`, a `buildKinds()` entry); the stand-in in
   `render/stand-ins.ts`; `ui/portraits.ts` `DRAW` + a drawing; the title diorama
   (`scenes/title-art/diorama.ts`).
6. **[data+code] Story:** `'join:<hero>'` in `SCENE_IDS` (`content/story.ts`), the scene and
   barks in `story.json` (T); `ui/backdrops.ts`. The boss-fall lines are text.json
   `words.bossFall`; `ui/words.ts` `BOSS_FALL_WHO` names who speaks.
7. **[code] Tutorial (only if it gets a lesson):** a `practice(...)` and `heroLesson(...)` pair
   in `game/tutorial/cues.ts`, the lesson's cue ids in `content/types.ts` `TUTORIAL_IDS`, and the
   `Lesson` type.
8. **Daily:** the hero list reshuffles every daily; update the goldens (`game/daily/*.json`).
9. **Stormwatch:** `LIMITS.wrightsDown` in `stormwatch/payload.ts`, and the hub's bound
   (👤 hub deploy).
10. **HUD layout risk:** the top bar is sized for 3 portraits at 390 px (D-050). Check it.
11. Tests: `grep -rln hesper src tests` for test lists of the three heroes (⟳ testkeys).

<a id="save-shape"></a>
## A change to the save's shape

The run slot holds `{ version, state }` (`src/game/controller/save.ts`). A save the build can't
use is never a crash: it is copied to the `run-backup` slot, the slot starts fresh and the title
shows a one-line note (crash20). So a shape change without a migration loses players' runs
quietly. To keep them:

1. **[code] Bump `SAVE_VERSION`** in `src/game/controller/save.ts`.
2. **[code] Add the step** `SAVE_MIGRATIONS[<old>] = (d) => ({ version: <old> + 1, state: … })`.
   `migrate()` runs the steps in order on a copy; a step that throws or skips a version drops the
   save as above.
3. **[code] A test** in `src/game/controller/save-guard.test.ts` with a real old save (copy one
   from `localStorage['thunderclap:squallwright:run']` before you change the shape).
   - Catches: T (`save-guard.test.ts` pins `SAVE_MIGRATIONS` to the versions it knows).

The best-stars record (`battles` slot, `src/game/battles.ts`) and the lifetime record (`records`
slot, `src/game/records.ts`, `RECORDS_MIGRATIONS`) are versioned the same way: bump
`BATTLES_VERSION` (or `RECORDS_VERSION`), add a migration step and a case in its test. A
new progress slot of any kind goes in `PROGRESS_SLOTS` (`src/game/settings.ts`) so Reset progress
clears it. The star unlocks slot (`unlocks`, `src/game/unlocks.ts`, `UNLOCKS_MIGRATIONS`) holds only the
chosen hero colours and the revealed set; what is earned is always derived from the battles
record's star total against `content/data/unlocks.json` (thresholds, extra upgrades, tint schemes;
validated by `content/unlocks.ts`). A new unlock is a row there (an extra upgrade also needs
`"extra": true` in upgrades.json, its rule, an R-4.5 row and a `t()` name) plus a test.

**Error screens** (`src/game/crash/`): a scene that throws shows "Something went wrong" with
Reload and Back to title; a stale deploy shows "New version available". To try them on the dev
server: `__swCrash.throwError()`, `__swCrash.reject()`, or
`window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))`.

<a id="hud-map"></a>
## Where HUD things live

`src/ui/hud.ts` is a short composer: it keeps the public API (`createHud`, `HudLayer`, the
exported helpers), so importers never change. The parts are in `src/ui/hud/`, one file each, and
every file opens with a comment saying what it owns. The CSS is `src/ui/styles.ts` (order matters
for the cascade); the layout places are `src/ui/layout.ts` (`HUD_PLACES`, `HUD_FORMS`). The words
are in text.json `hud`, one subsection per part (`hud.end`, `hud.insp`...): reword there, not here.

| On screen / behaviour | File |
|---|---|
| Weather chip, town chip (storm-glass), turn readout, mute and pause buttons | `hud/top-bar.ts` |
| Hero portraits (the dock), their HP, state and tap to pick | `hud/dock.ts` |
| Ability buttons, Move, Cancel, Confirm, kit strip / ability card, hero panel | `hud/abilities.ts` |
| An ability's live numbers (damage, reach, upgrades) | `hud/ability-stats.ts` |
| Undo, Restart turn, Hint | `hud/controls.ts` |
| End turn: two-tap confirm, forecast line, Skip and double-tap guards | `hud/end-turn.ts` |
| The readout / help line (caption lane) | `hud/readout.ts` |
| Turn, phase, boss and win banners; the Drowned-turn strip; banner timings | `hud/banner.ts`, `hud/timing.ts` |
| Inspect card (tap a tile or unit) | `hud/inspect.ts` |
| Where floats sit over the board, tile tip, `safeInsets` | `hud/floats.ts` |
| Pause sheet | `hud/pause.ts` |
| Result panel (won / lost, retry) | `hud/result.ts` |
| Weather card sheet, closing panels | `hud/panels.ts` |
| What the buttons read from the battle (can act, can undo, who is idle) | `hud/reads.ts`, `hud/rules-read.ts` |
| `render()` and the tutorial highlight | `hud/render.ts` |
| The API the battle calls (`sync`, `play`, `update`, setters) | `hud/layer.ts` |
| HUD state, shared nodes and cross-part functions | `hud/state.ts`, `hud/core.ts` |
| Chip band words, "Click"/"Tap", boss weak spot (logic; the words are text.json `hud.*`) | `hud/copy.ts` |
| Public types (`HudLayer`, `HudOptions`, `HudExtra`) | `hud/types.ts` |

How the parts talk: they share one `HudCore` object (`hud/core.ts`). A value one part sets and
another reads is `hud.<name>`; a node or function used by one file only stays local to it. To
share something new, add it to `HudCore` under the section of the file that sets it. The
`mountX(hud)` calls in `hud.ts` run once, in a fixed order (widgets are built before
`hud/place.ts` adds them to the layout), so a part may call another part's function from an
event or render, never while it is being built.

<a id="fx-map"></a>
## Where effects live

`src/fx/index.ts` is a short composer: it keeps the public API (`createFx`, `createFxLayer`,
`FxDebug`, `retainedCore`, `effectScale`, `fxDuration`, `groupDuration`), so importers never
change. The layer's parts are in `src/fx/play/`, one effect family each, and every file opens
with a comment saying what it owns. The drawables they drive are the files beside `index.ts`
(`bolts.ts`, `arcs.ts`, `particles.ts`, `marks.ts`, `overlays.ts`, `storm.ts`, `lights.ts`).

| Effect / behaviour | File |
|---|---|
| Which event plays which effect (`playOne`) | `play/dispatch.ts` |
| Hero wind-up, sky dim, the ability's shape at impact | `play/cast.ts` |
| Bolt, squall and Engine strikes, chain arcs, Siphon | `play/bolt.ts` |
| Gust wedge, hurls, push slides, edge slams, bumps, Anchor pull | `play/gust.ts` |
| Freeze, thaw, shatter bursts, tile changes | `play/rime.ts` |
| House hits, Drowned attacks, damage bursts, eaten | `play/hits.ts` |
| Falls and deaths (shatter, sunk, boss, coins) | `play/deaths.ts` |
| Weather cards on the board | `play/weather.ts` |
| Boss phase and surfacing | `play/boss.ts` |
| Sparks, puffs, droplets, rings, splashes, shards, smoke | `play/emitters.ts` |
| `sync`, `play`, `update`, `render` (lights, flash, gloom), `dispose`, `debug` | `play/layer.ts` |
| Setup: drawables, batches and pre-warm, effect scale, reduced motion, cue clock | `play/state.ts` |
| Effect budgets (scale by view) and caps | `budget.ts`; pool sizes in `play/state.ts` |
| The sky-flash governor (WCAG 2.3.1) | `flash.ts` |
| How long a group of effects takes | `durations.ts`, `contact.ts` |

How the parts talk: they share one `FxCore` object (`play/core.ts`). Objects made once at setup
(`spec`, `jit`, `marks`, `wx`, `at`, ...) are copied into locals at the top of each `mountX(fx)`;
values that change (`scale`, `clock`, `units`, `hurlNow`, ...) are read and written as
`fx.<name>`; a function another family calls is `fx.<name>(...)`. To share something new, add it
to `FxCore` under the file that sets it. The `mountX(fx)` calls in `index.ts` run once, in order,
so a part may call another part's function from an event or a frame, never while it is built.

<a id="battle-map"></a>
## Where battle-scene things live

`src/scenes/battle.ts` is a short composer. It keeps the public API (`createBattleScene`, the
`Battle*` types, `drownedPace`, `dailyPlayed`, `openTutorialStore`, `savedRunLabel`...), so
importers never change. The parts are in `src/scenes/battle/`, one file each, and every file opens
with a comment saying what it owns. The pure input model (what a tap means) is still
`scenes/battle-model.ts`; the scene's collaborators (render, fx, HUD, audio, the controller) are
built through `scenes/battle-deps.ts`. The words are in text.json `battle` and `tutorial`.

| Behaviour | File |
|---|---|
| Board taps: pick, move, aim, confirm, the double-tap guard, a tap held through playback | `battle/input.ts` |
| Hover, gestures, Escape/back, the inspect card, which pointer is in use | `battle/input.ts` |
| What each HUD button does (`onIntent`, `onExtra`), opening the pause sheet | `battle/intents.ts` |
| Mirroring the pick on the board and HUD, the help line, the command, the end-turn forecast | `battle/selection.ts` |
| `dispatch`, the settle after playback, Drowned-turn pace and hold, the bot, `update`/`render` | `battle/playback.ts` |
| The Hint: plan, two-tap reveal, ghost and arrow, step 2 of a hinted move | `battle/hint.ts` |
| Peek chips over the picked hero's targets and the line that points at them | `battle/peek.ts` |
| The tutorial's cues and highlights, its words and store; when intro cards open | `battle/tutorial.ts` |
| Barks after an action; the "Now: weather" ribbon | `battle/story.ts` |
| Edge chevrons for corners the crop hides (the board itself never moves) | `battle/camera.ts` |
| The first state: resume, run battle, daily, situation; restart state; Continue label | `battle/save.ts` |
| Win hold, boss fall, result panel, retry, the daily result, leaving the scene | `battle/end.ts` |
| `enter`/`exit` (building and tearing down layers, queue, tutorial, barks), the probe, CSS | `battle/scene.ts` |
| Shared state: content, rules, layers, selection, paused/ended, the input lock | `battle/state.ts`, `battle/core.ts` |
| Public types (`BattleOptions`, `BattleProbe`, `BattleScene`, `BattleEndInfo`) | `battle/types.ts` |

How the parts talk: they share one `BattleCore` object (`battle/core.ts`). A value one part sets
and another reads is `scene.<name>`; a value or function used by one file only stays local to it.
To share something new, add it to `BattleCore` under the section of the file that sets it. The
`mountX(scene)` calls in `battle.ts` run once per scene, in a fixed order (state first, `scene.ts`
last). The layers and the controller are made in `enter()`, so a part may use them from an event,
a frame or `enter()`, never while it is being mounted.

A new trigger (a story beat, an enemy hook) goes in the part that owns the moment: after an action
plays is `onSettled` (`playback.ts`), a battle's start is `enterScene` (`scene.ts`), its end is
`battleOver` (`end.ts`).
