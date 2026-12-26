# content (wave 1) · Branch: ws/content · Base: main d3adc6a · Port: none
Owns: `src/content/**`.
Contracts: C6 (the `Content` types in `src/rules/types.ts`; propose changes under Requests). Decisions: D-011.
**Why:** the design says maps, enemies, abilities and the Almanac deck are data, and Reedwater is the prototype region.

**Goal:** all the game data for M1 and M2's Reedwater, as JSON in `src/content/data/` with a typed loader (`src/content/index.ts` exporting `loadContent(): Content`) that validates every file and fails loudly.

**Items**
1. **Units:** the 3 wrights (Wren, Osric and Hesper) and the 6 Drowned, with every number from `docs/rules.md` (R-11 and others).
2. **Abilities and upgrades:** every ability and upgrade in rules.md, with player-facing copy in the design's voice (plain, short, sentence case).
3. **The Reedwater region:** 5 battle maps on the 8×8 board plus the Maelstrom boss map, the region deck (P-20), the enemy pool, and spawn tables per battle.
   - Each map teaches something, in the spirit of "Every rule has a reason": water channels for chains, a chasm edge, houses worth protecting, rock to bump into.
   - Battle 1 must teach the Bolt and the push without any text.
4. **Situation maps:** the nine situation boards are fixtures in rules, so you don't need to copy them. Do add a `sandbox` map that has every tile type.
5. **Validator:**
   - IDs are unique and every reference resolves.
   - Maps are 8×8 with the legal tile codes, have between 2 and 5 houses, and every spawn tile is legal.
   - Abilities reference real targets.
   - Write a test for every rule, including failure cases.
6. **Map stats:** a test that prints, for each map, its counts of houses, water, chasm and rock. Use it to keep the maps distinct from each other.

**Done when:** `pnpm check` and `pnpm build` pass, the loader validates everything, and everything is committed.

**Hand back:** the `## Log` plus a reply giving branch, hash, test counts and a one-line description of what each map teaches.

## Log

### What landed (branch ws/content)
- `src/content/data/`: 10 units (3 wrights, 5 regular Drowned, Maelstrom and Engine), 4 abilities, 6 upgrades, the Reedwater region, unit and weather copy (`text.json`), and 7 maps in `maps/reedwater/`: 5 battle maps, the Maelstrom map `the-eye` (kind `final`), and a dev-only `sandbox`.
- `src/content/validate.ts`: a validator that collects every problem with its path (for example `maps/reedwater/millrace.json.rows[0]: has "m" at x=4`) and throws one `ContentError`. Unknown fields are errors, so typos fail loudly. Copy is checked too: sentence case, ending in a full stop, at most 140 characters, no dashes.
- `src/content/index.ts`: a typed loader that uses static JSON imports (no fetch).
- Tests: `validate.test.ts` has 50 tests, with at least one failing case for every rule. `index.test.ts` has 16 tests: numbers against rules.md, `setupForMap`, an invariant for each map's lesson, and the map-stats table.
- D-013 and D-014 are applied. Reedwater has `battles: 2`, and the pool of 5 maps is what the seed draws from. Osric's upgrade is named Headwind. Battles are kept small, with at most 9 Drowned in total (starting plus spawned), and the test enforces that. Millrace is the tutorial, shaped after situation 1.

### How to see it
There is no screen yet, because this is data. Run `pnpm exec vitest run src/content --silent=false` to print the map-stats table. Call `loadContent()` from any lane, and use `setupForMap(loadContent(), 'sandbox', { seed })` for a test board.

### Contracts exposed (`@game/content`)
- `loadContent(): ContentPack`. It is cached, and it throws `ContentError` on bad data.
- `interface ContentPack extends Content { maps: Record<MapId, MapEntry>; text: ContentText }`
- `interface MapEntry extends MapDef { blurb: string; teaches: string; enemyPool?: PoolEntry[]; deck?: DeckEntry[]; dev?: boolean }`
- `setupForMap(content: ContentPack, mapId: MapId, opts: { seed: string; glass?: number; glassMax?: number; upgrades?: UpgradeId[] }): BattleSetup`. `glassMax` defaults to 7 and `glass` defaults to `glassMax`. The map's own `deck` and `enemyPool` pass through as the BattleSetup overrides. An unknown map throws `RangeError`.
- `validateContent(raw: RawContent): ContentPack`, `rawContent(): RawContent`, and `class ContentError extends Error { issues: readonly string[] }`.
- `mapStats(map: MapEntry): MapStats`, which counts houses, water, wet, ice, chasm, rock (r+M), ground, deploy, spawnZone, drowned and spawns.
- `FIRST_MAP = 'millrace'`, `SANDBOX_MAP = 'sandbox'`, and `text.units[id] = { fullName, title, lore, tip }`, `text.weather[kind] = { name, text, tip }`.

### What each map teaches
- **millrace** (map 1, the tutorial): the mill is reachable only through the water race, so Bolt the beetle that wades in. The farm sits on the chasm edge, so push its beetle off. A wright standing on a spawn mark blocks the spawn for 1 HP. Beetles only, 2 to start plus 4 spawned.
- **reedbeds:** mud bands make wet ground. Bolt chains through it, and wet ground dries. Spitters appear.
- **sluice:** ice lanes run into a chasm, so pushed units slide, and ice breaks chains. The first Shellback appears.
- **the-cut:** two chasm cuts and a deck heavy on gusts, so wind and pushes are the tools. Shellbacks are braced.
- **weir:** 5 houses among rock, so the lesson is triage and bumping into rock. Siphon and Tidecaller appear.
- **the-eye:** the Maelstrom stands on water in the centre with a house in each corner. It has no turn limit, and its second phase is the Engine.
- **sandbox** (dev only): every tile type and every regular Drowned.

### Verified vs assumed
- Verified: the content validates, every rule has a failing test, the numbers match rules.md, and `pnpm check` (104 tests) and `pnpm build` pass after `git merge main` (3bb9b91).
- Assumed: how the maps play. rules-core is not merged, so no battle was simulated. The 5-minute target (D-014) is approximated by unit counts only. The millrace lessons depend on the AI choosing the house it can reach (+10). Check them in the first hand play.

### Proposed decisions
- P-C1: per-map `enemyPool` and `deck` overrides (millrace uses beetles only and a gentle deck). These already exist in `BattleSetup`.
- P-C2: for now the Maelstrom is Reedwater's `bossMap` (kind `final`) as the M2 stand-in, until the Bay region exists.

### Open issues
- Nothing in `UnitDef` says "can't be frozen", so the Engine relies on rules-core keying on its id.
- The upgrade id is still `squall`, because it is in the `UpgradeId` contract. Only the displayed name is Headwind.

### Requests (PM)
1. In `src/rules/types.ts`, rename `UpgradeId` `'squall'` to `'headwind'` (D-013). Content will follow with a one-line data change.
2. Add a `freezable?: boolean` (or `unfreezable`) flag to `UnitDef` for the Engine.
3. Consider adding `enemyPool?`, `deck?` and `blurb?` to `MapDef` so that `MapEntry` collapses into it.
