# kit11: every wright gets a kill they can feel

Status: design and rules prototype on `ws/kit11`. The classic kit is still the default. The new
kit is a content patch (`src/content/kit11.ts`) that the rules read through `AbilityDef.style`.


> **Note (docs19, 2026-12-26):** `src/content/kit11.ts` and the `--kit11` flag of `scripts/kit-stats.ts` are deleted. The shipped pack already held these values, and kit17 (D-048) has since replaced the lance: Rime freezes.
Owner: design lane. Next: the build lane, then the render lane (see the end).

## The problem

The user has said it twice in playtests: only Wren's Bolt feels good. Osric and Hesper "don't
feel right" and "feel like a waste". An earlier balance pass raised their kill numbers and the
feeling stayed. So this is a problem of feel and agency, not of numbers.

## Diagnosis

Measured with `node scripts/kit-stats.ts 30`: full real runs, 210 battles per bot, no undo. The
script reads each ability use's own events.

Classic kit, strong bot (novice and casual bots are within a few points):

| Ability | Fight | Uses | Dmg/use | Kill % | Hits ≥2 % | Dud % | Drowned tiles moved/use | Bumps/use | Hits a wright % |
|---|---|---|---|---|---|---|---|---|---|
| Bolt | regular | 197 | 3.39 | 96% | 8% | 0% | 0 | 0 | 0% |
| Bolt | boss | 333 | 3.86 | 53% | 15% | 0% | 0 | 0 | 0% |
| Gust | regular | 170 | 2.01 | 44% | 0% | 1% | 0.60 | 0.02 | 1% |
| Gust | boss | 218 | 2.18 | 36% | 3% | 1% | 0.03 | 0.04 | 17% |
| Rime | regular | 127 | 2.86 | 94% | 1% | 3% | 0 | 0 | 6% |
| Rime | boss | 233 | 2.19 | 12% | 0% | 25% | 0 | 0 | 28% |

Kill share by ability use: Bolt 57%, Gust 22%, Rime 21%.

Why Bolt feels good and the other two don't:

1. **Bolt is never a dud.** It has 0% duds, up to 16 targets at range 1–4, and 3 damage. Every
   regular Drowned has 3 HP, so in a regular fight it kills 96% of the time, and 8–15% of uses
   hit two or more Drowned through a chain. You aim it, it lands, something dies, often with a
   bonus.
2. **Gust's identity never happens.** Its fantasy is "collisions", but it bumps something on 2–4%
   of uses. A Drowned moves 0.6 tiles per use in regular fights and almost none in boss fights,
   because bosses and Shellbacks resist pushes. Its 2 damage never kills a 3 HP unit on its own,
   so it kills only what is already hurt (44%). It is melee only, with a 1-tile reach. In
   practice it is a weaker Bolt that makes Osric walk into danger.
3. **Rime's freeze is invisible.** In regular fights its 3 damage kills the target 94% of the
   time, so the freeze and shatter that define Hesper never show. It is a blue Bolt with a worse
   aim: water steals the line and wrights block it.
4. **Rime fails where it should shine.** Bosses are 4 of the 7 fights. There Rime kills 12% of
   the time, does nothing to a Drowned 25% of the time (it ices water) and lands on a wright 28%
   of the time (the bot freezes its own wrights as shields). Two bosses can't be frozen, and a
   frozen boss breaks Wren's chains. Her payoff (shatter +2) goes to whoever hits next, so she
   sets up and never cashes in.
5. **Bosses are the turns that count, and only Bolt matters in them.** Bosses resist Osric, and
   Hesper's freeze is either illegal on them or works against Wren.

## The new kits

Design goals: each wright gets a distinct kill fantasy that works every turn. Each payoff is
certain and shown in the preview. Each use makes visible motion or impact. Each wright has a
reason to exist in boss fights.

| Wright | Fantasy | One use | Where they are the best |
|---|---|---|---|
| Wren, **Bolt** (unchanged) | "Chain it" | Strike for 3 at 1–4. It chains through water and wet ground. | Crowds in water, at long range |
| Osric, **Gust → the hurl** | "Billiards" | The first unit 1–3 ahead **flies** until it slams into something. The slam deals 3 to it and 3 to what it hits. | Two-for-ones, chasms, enemies lined up |
| Hesper, **Rime → the lance** | "Execute" | The first Drowned 1–4 ahead freezes and **shatters at once** for 5. The Drowned behind it on the line freeze. | Bosses, Shellbacks, locking a row down |

The ability ids stay `gust` and `rime`, and so do the names: the vision's "Wren strikes, Osric
pushes, Hesper freezes" still holds. Only what one use does changes.

### Rules text (R-section style; this replaces the Gust and Rime rows of R-0.5 / R-4.4)

**R-4.4k Gust (kit11, `style: 'hurl'`).** *Target:* in each direction, the **first unit** 1–3
tiles away (`gust.maxRange` 3). Terrain, water and empty tiles don't stop the search. *Effect:*

- A **wright** there is pushed 1 tile in d (`forcedMove(U, d, 1, gust)`): an ordinary push with
  ordinary bumps, so Gust still rescues.
- **Any other unit** is **hurled** in d (R-6.7) with impact `gust.damage` (3).
- **Crosswind** then pushes the unit beside Osric on each side 1 tile outward, as before.

**R-6.7 Hurl** (`force.ts:hurl`). The unit moves tile by tile in d with **no step limit** until
something stops it. Every stop is a **slam**. A slam deals `impact` to a Drowned (a boss too)
and 1 to a wright.

1. **Can't be moved** (braced or boss): `pushResisted`, then the unit takes its slam where it
   stands (`damage(U, impact, gust)`; armor applies).
2. **Next tile is off the board:** `pushEdge`, then the unit takes its slam ("the storm wall").
3. **Next tile holds a unit V:**
   - V is a phase-1 Maelstrom: U is **eaten**.
   - Otherwise `bump`; U takes its slam, then V takes its slam. V doesn't move.
4. **Next tile is rock or mountain:** `bump`; U takes its slam.
5. **Next tile is a house:** `bump`; U takes its slam, then the house is **hit** (one heart).
6. **Otherwise U enters the tile** (`push`, cause `gust`). Ice and water don't stop it. On a
   **chasm**, a non-flier **falls**.

A frozen Drowned that takes a slam shatters (+2, R-5). A hurled unit never pushes another one
(R-6.1 holds): it slams.

**R-4.4k Rime (kit11, `style: 'lance'`).** *Target:* in each direction, the **first Drowned**
1–4 tiles away (`rime.maxRange` 4). Wrights, water and terrain don't stop the lance or count as
targets. Rime no longer freezes wrights or water. *Effect*, in order:

1. The target is **frozen** (`freeze`, cause rime), unless it is frozen already. This happens
   even if it is unfreezable (the Engine, the Anchor), because the next step thaws it at once.
2. `damage(target, rime.damage, rime)`, which is 3, so it **shatters** (R-5): 3 + 2 = **5**,
   then it thaws. A boss's phase change works as usual. **Splinter** fires on every lance.
3. **The wake:** each other Drowned on the line, from the target out to 4 tiles from Hesper, is
   **frozen** if it is freezable and not frozen already. A frozen Drowned skips its attack
   (R-8.1), and the next hit on it shatters for +2. **Glacier:** each wake Drowned first takes
   1 (`damage(V, 1, rime)`; one that is already frozen shatters for 3).

### Numbers, upgrades and enemies

| Thing | Classic | kit11 |
|---|---|---|
| Gust | Adjacent tile. Hits the first unit for 2, then pushes 3 tiles 1 step. | First unit 1–3 away. It is hurled and slams for 3, and so does whatever it hits. |
| Rime | First unit or water 1–4 away. A Drowned takes 3, then freezes. | First Drowned 1–4 away. It shatters for 5, and the Drowned behind it freeze. |
| **Headwind** (Osric) | Push 2 tiles | **Slam 4** (`HEADWIND_IMPACT`). A Shellback slammed in place sinks (4 − 1 armor = 3). |
| **Crosswind** (Osric) | Flanks pushed 1 tile outward | Unchanged |
| **Glacier** (Hesper) | Also freezes the tile behind the target | **The wake takes 1** before it freezes (`GLACIER_BITE`) |
| **Splinter** (Hesper) | Shards on a shatter | Unchanged, but it now fires on **every** lance |
| **Arc**, **Long reach** (Wren) | — | Unchanged |

**Shellback** (braced, armor 1):

| Hit | Classic | kit11 |
|---|---|---|
| Bolt | 2 | 2 |
| Gust | immune to the push, 1 from the hit | slam in place for 2; 3 with Headwind, which kills it |
| Rime | 2 | 5 − 1 = **4**, a kill |

Hesper becomes the Shellback answer, and Osric becomes a second one with Headwind.

**Bosses** take 3 from a slam in place and 3 when a hurled Drowned hits them (classic bump: 1).
They take 5 from a lance. The lance thaws at once, so it never leaves a boss frozen to block
Wren's chain. Only the wake can freeze a boss: a freezable one standing behind the target.

**Siphon** (not spawned in casual): it can be hurled, because it is a flier and doesn't fall. A
lance on it is plain damage plus shatter.

### Weather

- **Frost** still freezes units on water, so a Frost row now sets up slams and bolts for +2.
- **Gust weather** still pushes 1 tile with 2-damage bumps. Only Osric hurls.
- **Rain** doesn't affect the new kits: Bolt keeps the wet-ground game.
- **Ice tiles** no longer matter to Gust, which already flies freely. Rime no longer makes ice:
  only the Frost card and the Choir do. This removes Rime's worst anti-synergy, icing the water
  Wren's chain needs.

## Preview and telegraph needs (preview = result)

The rules preview is exact already: `previewAction` runs the same resolve. The UI must *show*
that preview:

- **Gust:**
  - Target brackets on up to 4 tiles: the first unit in each line within 3.
  - On hover or aim, draw a **flight arrow** from the unit to the tile it stops on, with an
    **impact burst** at the stop.
  - Show a damage number over each unit that takes a slam, plus the "Kills" badge, a
    "Hits house" badge for a house slam and a "Falls" skull for a chasm.
  - Mark the board edge as a wall that hurts (see render). Otherwise an edge slam reads as a
    surprise.
- **Rime:**
  - Target brackets on up to 4 tiles: the first Drowned in each line.
  - On aim, draw the **lance line** out to its full reach of 4.
  - Show a big "5" and a kill badge on the target, and a snowflake badge on each wake unit.
  - Each wake unit's **attack telegraph greys out** with "skips". This is the house-saving
    payoff, and it must be visible before the player commits.
- **The Hint** (`assist.ts`) needs no change; it scores the preview.

## Render, fx and audio needs (for the render lane)

| Ability | Motion | Impact | Words | Audio |
|---|---|---|---|---|
| Gust hurl | Osric braces and throws. The unit **flies** fast (about 50–70 ms per tile, eased in), tumbles and leaves a mint wind trail. Ice and water spray as it passes. | A camera kick scaled by the slam count, a dust ring and both units recoiling. At the edge, a **storm-wall** flash along the board rim (needs a visible rim). A house slam: roof shake plus the existing hit fx. A chasm: the existing fall. | A slam kill shows **"SLAMMED!"**. A two-unit collision shows **"CAROM!"** (or "2 FOR 1!"). A chasm shows the existing "FELL!". | A whoosh rising with the distance, then a heavy thud, with a second thud on a collision. |
| Rime lance | An ice beam pierces the line to its full reach (one beat). The target is **encased**, holds for about 120 ms, then bursts. Wake units grow a frost crust. | A crystal shard burst with a big "5". A Splinter fires shard projectiles at the neighbours. The Engine and the Anchor get the same encase-then-burst. | **"SHATTERED!"** on a kill and "FROZEN" over each wake unit. | A crystalline charge, then glass breaking, with a soft frost sizzle per wake unit. |
| Bolt | Unchanged | Unchanged | Unchanged | Unchanged |

Both new abilities also need new ability-chip icons and copy, and a tutorial line each: "Osric
throws enemies into things", "Hesper shatters the first enemy and freezes the rest of the line".

## Sim numbers: before and after

`node scripts/kit-stats.ts 30` (classic) against `node scripts/kit-stats.ts 30 --kit11`. Full
real runs, 30 seeds, 210 battles per bot.

Per ability use, strong bot (regular fights / boss fights):

| | Dmg/use | Kill % | Hits ≥2 % | Dud % | Drowned tiles moved/use | Bumps/use | Hits a wright % |
|---|---|---|---|---|---|---|---|
| Bolt, before | 3.39 / 3.86 | 96 / 53 | 8 / 15 | 0 / 0 | 0 | 0 | 0 / 0 |
| Bolt, after | 3.42 / 4.00 | 97 / 35 | 6 / 21 | 0 / 0 | 0 | 0 | 0 / 0 |
| Gust, before | 2.01 / 2.18 | 44 / 36 | 0 / 3 | 1 / 1 | 0.60 / 0.03 | 0.02 / 0.04 | 1 / 17 |
| **Gust, after** | 2.68 / **3.53** | **97 / 54** | 1 / **23** | 2 / 2 | **1.30** / 0.19 | 0.05 / 0.23 | 4 / 8 |
| Rime, before | 2.86 / 2.19 | 94 / 12 | 1 / 0 | 3 / 25 | 0 | 0 | 6 / 28 |
| **Rime, after** | **4.92 / 4.69** | **100 / 44** | 2 / 0 | **0 / 0** | 0 | 0 | **0 / 0** |

Gust's regular-fight damage looks low because chasm falls kill without dealing damage. Boss-fight
"Hits ≥2" for Gust is a Drowned thrown into the boss.

Kill share by ability use:

| Bot | Before (Bolt / Gust / Rime) | After |
|---|---|---|
| strong | 57 / 22 / 21 | **38 / 29 / 32** |
| novice | 56 / 19 / 25 | **37 / 29 / 34** |
| casual | 57 / 16 / 27 | **40 / 28 / 31** |

Runs and length:

| Bot | Runs won, before → after | Regular turns/battle | Boss turns/battle |
|---|---|---|---|
| strong | 30/30 → 30/30 | 3.02 → **2.43** | 3.02 → **2.04** |
| novice | 28/30 → 30/30 | 3.09 → **2.68** | 3.41 → **2.52** |
| casual | 27/30 → 30/30 | 3.23 → **2.84** | 3.65 → **2.73** |

**The wrights are now about 40% deadlier, so fights end too fast** (the casual target is 3–5
turns). Length tuning sweeps (kit11, regular maps' `spawnSchedule` set for every map, boss HP
raised by about 30%):

| Patch | Strong regular / boss turns | Novice regular / boss turns |
|---|---|---|
| none | 2.43 / 2.04 | 2.68 / 2.52 |
| Rime damage 2 (lance 4) | 2.43 / 2.05 | 2.57 / 2.55 |
| Boss HP: Dredger 16, Anchor 18, singer 9, Maelstrom 8, Engine 8 | 2.39 / 2.16 | 2.48 / 2.93 |
| Boss HP + Rime 2 | 2.41 / 2.42 | 2.48 / 3.15 |
| Boss HP + spawns `[1,1,0,0]` | 2.72 / 2.19 | 2.96 / 2.88 |
| **Boss HP + spawns `[2,1,0,0]`** | **3.11 / 2.18** | **3.33 / 3.01** |

Recommendation: keep the kit numbers (a big "5" and a sure slam are the feel we want). Get the
length back with content: more Drowned per regular fight (`[2,1,0,0]`), and boss HP about +30%
or a bit more. Every run was won in all of these sweeps. The balance lane should re-run
`pnpm balance` and the boss-length table (R-0.14).

## Open risks

- **Edge slams are the most common Gust kill.** In regular fights about 85% of hurls end at the
  board edge: 0.05 bumps per use, falls on 9% of uses, and a kill on 97%. Board-edge collisions
  are what make every hurl pay off, so they need a readable "storm wall" on the board rim.
  Without one, players may feel the edge kill is arbitrary. The other option, an edge that does
  no damage, would turn most hurls back into duds.
- **Billiards collisions are rarer than the fantasy implies:** 0.05 bumps per use in regular
  fights and 0.23 in boss fights. Enemies seldom line up. Levers if playtests want more:
  - Spawns that come in pairs.
  - Making Headwind a "follow-through" (the unit that was hit is hurled on) instead of +1 slam.
  - The bot already takes double kills whenever they exist.
- **Battles are too short until content is retuned** (see above). Don't ship kit11 without that
  pass.
- **Rime loses utility:** no more icing water and no more shielding a wright by freezing it. The
  bot used the shield on 28% of boss-fight Rimes. Casual players rarely find it, but the hard mode
  may want it back.
- **Wake freezes still block Bolt chains** (frozen tiles don't conduct). They are deliberate and
  visible, and the lance thaws its own target, but expect the odd "why didn't it chain" moment.
  The chain preview already shows it.
- **Situation fixtures and copy:** situations 4 and 5, the dev scenes and many render/words
  tests assume the classic Gust and Rime. An early fold of the patch into the JSON failed 51 tests,
  mostly copy, situation lines and fx timing. With the patch kept separate, `pnpm check` is
  green.
- **Headwind as +1 slam is plain.** It is the simplest to read, but it may want a showier
  effect.

## What is on the branch

- `src/rules/force.ts`: `hurl()` (R-6.7).
- `src/rules/abilities.ts`: `style`-gated targets and resolve for the hurl and the lance;
  `HEADWIND_IMPACT`, `GLACIER_BITE`.
- `src/rules/types.ts`: `AbilityDef.style?: 'hurl' | 'lance'`. `src/content/validate.ts`
  accepts it.
- `src/content/kit11.ts`: `KIT11_ABILITIES`, `KIT11_UPGRADES`, `withKit11(pack)`.
- `src/rules/kit11.test.ts`: 16 rules tests (targets, every slam case, preview = result, the
  lance, Glacier, Splinter, slam on a frozen wake unit).
- `scripts/kit-stats.ts`: the per-ability report above (`--kit11`, `BALANCE_PATCH`,
  `KIT_SPAWN`).
