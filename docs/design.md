# Squallwright: design

The one current design doc. It merges the old `design.md` and `vision-casual.md` (both in
[archive/](archive/)) with every decision through D-053. When this file and the code disagree, the
code and [rules.md](rules.md) win; when this file and [DECISIONS.md](DECISIONS.md) disagree, the
later decision wins. How to change things: [cookbook.md](cookbook.md).

> Into the Breach's soul, with Heroes of the Storm's welcome. Three heroes aim the storm to keep
> the Drowned off the houses. A battle is a few minutes' puzzle you can't really fail; a run is an
> evening.

**Tags:** turn-based tactics · portrait phone first · story-led · procedural art and audio ·
Thunderclap engine · WebGPU · browser · GitHub Pages · Daily Squall · Stormwatch achievements

---

## At a glance

| | |
|---|---|
| **Genre** | Turn-based tactics in the Into the Breach mold: every enemy attack and spawn is shown before you act, and previews always match the result (D-039). |
| **Board** | 8×8 isometric diorama. Portrait phone is the layout we judge; landscape still works. The battle camera never moves (D-049). |
| **Heroes** | Wren (Bolt), Osric (Gust), Hesper (Rime). Placed automatically; no deploy step. |
| **Turn** | Each hero gets one move and one ability, in any order. Undo anything this turn; Restart turn is unlimited. |
| **Weather** | Rain, Gust and Frost (Squall only in the Bay). The weather widget shows now and next. Weather hits after your turn and before the Drowned act. |
| **Hearts** | 10 for the whole run. Each house hit costs one. A win heals +2, a clean win (no house hit) +3. |
| **Losing** | A lost battle offers **Try again** (and **Try again on Easy**) as often as you like. The run ends only if you give up. |
| **Run** | 9 battles: the Reedwater (3 battles + the Dredger), Gale Cliffs (1 + the Anchor), Rime Fens (1 + the Choir), then the Eye in the Drowned Bay (D-041). The Cliffs and Fens battle is drawn by the run's seed from a pool of 8 and 7 maps, so replays see different boards (regions2). |
| **Stars** | 1 for the win, +1 per goal met (regular: no house hit, win by turn N; boss: no house hit, no hero down). |
| **Extras** | The Daily Squall (one seeded battle per UTC day, offline), story scenes with portraits, upgrades between regions, Stormwatch achievements via Discord link. |

## The soul (never cut)

1. Every enemy attack and spawn is shown before you commit.
2. Previews always match the result. `src/rules/preview-truth.test.ts` is a contract (D-039).
3. Position beats damage: hurls, slams, freezes, chains, Drowned hitting each other, weather as a
   third side.
4. Protect the houses, not the kill count.
5. Three distinct heroes with real trade-offs (D-048).
6. Short battles on a clock; deterministic and seeded.
7. Clarity is a veto (D-037): a new mark, chip or banner must replace something, not add a layer.

## How a battle goes

1. **The calm turn** (D-044, R-10.1b). The battle opens with the regular Drowned as spawn marks
   only. Heroes move and act freely; nobody telegraphs; the one cream button reads **READY**. At its
   end the weather resolves and the marks rise. Bosses stand on the board from the start, with no
   intent on the calm turn.
2. **Each later turn:** the Drowned show their attacks (crimson chevrons and risk pips); the
   widget shows the weather; you move and act; the weather hits; the Drowned act (bosses first);
   new Drowned rise where marked.
3. **Length** (D-035, D-044, D-053): regular battles are 5 turns (Millrace 4) with telegraphed
   waves (`spawnSchedule` `[0, 1, 2, 0]`, `[0, 1, 1, 0]` or `[0, 1, 0, 0]`). The shore is clear only
   when no Drowned stands and no wave is still coming.
4. **Bosses** dive at half health and call Drowned; sink them and the boss rises (D-038). The Eye
   does not dive: it is the Maelstrom, then the Engine. Each boss has one weak spot named in its
   card. A boss win always mends 3.
5. **Easy** (after a loss, never in the tutorial) halves every wave for that battle.

## The three heroes

Exact numbers live in `src/content/data/abilities.json` and [rules.md](rules.md) §0.

| Hero | Colour | Ability | What it does |
|---|---|---|---|
| **Wren Tallow**, Stormcaller | gold `#ffcf33` | **Bolt** | Zaps a tile 1–4 away in a line for 3. Lightning runs through water and wet ground to everyone in it. Other heroes it reaches take 1 (D-048); Wren is exempt. |
| **Osric Vane**, Galewright | teal `#38d39f` | **Gust** (hurl) | Hurls the first unit 1–3 ahead until it slams into something: 3 to it and 3 to what it hits. A hero is only nudged 1 tile. |
| **Hesper Rime**, Frostwarden | blue `#5ab8ff` | **Rime** | Freezes the first unit 1–4 ahead. A Drowned takes 2 and skips its attack; the next hit shatters it for +2. A hero is frozen and shielded (takes 0) but its turn ends. Only the Anchor among bosses can be targeted. |

**Upgrades** (`upgrades.json`, one pick after each region boss, three on offer, or mend +2):
Arc, Long reach (`grounded`: Bolt reaches 6), Headwind (slam 4), Crosswind, Splinter, Glacier.

## The Drowned

Stats in `src/content/data/units.json`; cards in `text.json` `units`.

| Enemy | HP | Attack | Counter |
|---|---|---|---|
| Brine beetle | 3 (4 "hardy" in regions 2–3) | bites the next tile | hurl it so the bite lands on nothing |
| Spitter | 3 | lobs 2–4 tiles over walls; its aim stays put | kill it |
| Shellback | 3, armor 2 | heavy bite (2) | freeze, then hit: a shatter ignores armor |
| Tidecaller | 2 | floods a patch of ground | floods carry your Bolt |
| Harpooner | 3 (4 "hardy" on the cliffs) | hooks the first thing 3 tiles out and drags it 1 closer | push it off the line |
| Raker | 3 (4 "hardy" in the fens) | rakes the 3 tiles in a row it faces | don't stand side by side in front of it |
| Dredger (Reedwater boss) | 16 | digs a line | any Bolt that reaches it jams it |
| Anchor (Gale Cliffs boss) | 22 | throws its chain both ways, drags | Rime freezes its chain |
| Choir (Rime Fens boss) | 3 singers × 7 | frost floods around them | shared pool |
| Maelstrom → Engine (the Eye) | 10 + 10 | pulls / strikes 3 tiles | feed it Drowned; Bolt on the river |

The Siphon and Draft still exist in data and code but are out of play (D-032).

## The run and the story

**Route** (`regions.json`, R-14.1). Regions 1–3 are `order: "free"`; the Bay is `last`. A first
run plays the Reedwater as the tutorial (D-041, D-043, D-047):

| Battle | Map | New idea |
|---|---|---|
| 1 | Millrace | Wren alone: move, Bolt, red marks, End turn |
| 2 | Sluice | Osric joins: the throw (a practice beetle on the calm turn) |
| 3 | Reedbeds | Hesper joins: the freeze (a practice beetle) |
| 4 | Mill Dam | the Dredger; wind arrives |

After that, every battle fields all three heroes. Frost and the spitter come in region 2.
Peek chips say "Kills" in Act I and show damage ("−3") after it (depth18).

**Story** (D-036, D-042, D-052; words in `src/content/data/story.json`). A prologue (Wren),
join cards for Osric and Hesper, a meet scene before each region boss, a scene after each boss,
one before the Eye, and an ending with **The End**. Lines are 14 words or fewer, one per tap,
Skip always top right, shown once per save and never in the Daily. Ten speakers with code-drawn
SVG portraits and three moods (`src/ui/portraits.ts`). In battle, one-line barks fire on kill,
triple, saved and ally hurt.

**The valley.** The Lowmere sits below the bay, kept dry for three hundred years by the Tidewall.
The Wrights' Guild built the Tempest Engine to hold every storm away at once; it cracked the
Tidewall from underneath, and the Drowned came up with the tide. Three wrights are left. They
can't stop the storm. They can only aim it.

## Guidance

- **Every prompt is true** (D-046): a guide line never points at a move that hits our house or
  does nothing. `src/scenes/guide-truth.ts` checks it. The hero comes first; 10 words or fewer.
- **Hint teaches, never arms** (D-041): tap 1 rings the hero, tap 2 shows where. The player
  still taps the target and Confirm.
- **How to play** is reachable from the title and pause.

## Look

The look is called "Stormlit" (look7) on top of the "Storm Carnival" redesign (D-032): a toy
diorama at twilight, calm scenery, bright actors.

- **Three value bands** (D-037): ground quiet and mid-dark, units bright with outlines,
  telegraphs and selection the only saturated marks. Passes `scripts/grayscale-check.mjs`.
- **One meaning per colour** (D-040, D-051): crimson (`#e8323c`, edge `#a3151f`) is threat only;
  cream is the one call to action; gold is Wren's; teal Osric's; blue Hesper's; violet the
  Drowned family; cyan/white frames where a hero can walk.
- **At most 2 marks per tile** (D-051, `scripts/mark-count.mjs`); about 9 meaningful marks on
  screen.
- **HUD** (D-050): a 2-row top bar, one weather widget (now and next), one dock, one cream
  primary button, chips beside their target. Colour table: `src/render/README.md`.
- **Type:** Big Shoulders Display (titles, numbers) and Instrument Sans (body), bundled from
  `@fontsource`.
- **All art and audio are procedural code**: no image, model or audio files.

## Words

Plain words, sentence case, short. Player words: **hearts** (the rules say glass), **weather**
(the rules say Almanac), **attack** (telegraph), **heroes** (the code says wrights). Names stay:
the Drowned, the regions, the bosses. Copy lives in `text.json`, `story.json` and
`src/ui/words.ts`, with some strings still in UI code (see [cookbook.md](cookbook.md#copy)).

## Targets (checked by bots, not by hand)

| Measure | Target | Tool |
|---|---|---|
| Casual-bot run completion | ≥ 90% (measured ~89.5–92%) | `pnpm balance`, `scripts/kit-stats.ts` |
| Each tutorial map, casual bot | wins in 3–5 turns ≥ 90% | `node scripts/tutorial-stats.ts` |
| Hint player, regular battle | about 3 turns, no turn-1 wins | `kit-stats --bot=hint` |
| Hint player, boss | about 3.5 turns | `kit-stats --bot=hint` |
| Strong bot 3 stars, regions 2–3 | ~60% / ~72% (D-053) | `kit-stats --houses` |

## The engine

The rules are a pure, deterministic TypeScript engine in `src/rules/` (no DOM, GPU or
`Math.random`): `applyAction(state, action) → { state, events }`, seeded. Previews, undo, the
forecast and the Hint all run the same code on a copy of the state. Maps, units, abilities,
upgrades, regions, weather decks, text and story are JSON under `src/content/data/`, validated
on load by `src/content/validate.ts`. Contracts: [architecture.md](architecture.md).

## Backlog that touches the design

From the production audit (wave 19+): a settings screen, credits and privacy page, a difficulty
choice (Story / Normal / Stormy), level select and replay, deeper regions 2–3, more Drowned,
localization, cloud save and a Discord Activity. See [PLAN.md](PLAN.md).
