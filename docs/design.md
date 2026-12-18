# Squallwright: design

This is the written design after the casual redesign (D-032). It follows [vision-casual.md](vision-casual.md), and if the two ever disagree, the vision wins. The pre-redesign design is in git at the `pre-casual` tag. The original design board, with the animated key art and model sheets, is at https://claude.ai/artifact/HohLzNG3rVZumga9fhpRkq. Parts of that board are out of date now. The situations are in [situations.md](situations.md).

> Into the Breach's soul, with Heroes of the Storm's welcome. Three heroes aim the storm to keep the Drowned off the houses. A battle is a 3-minute puzzle you can't really fail. A run is a 25-minute evening.

**Tags:** Turn-based tactics · 3-minute battles · 25-minute runs · portrait-first · Thunderclap · WebGPU · browser · Daily Squall via Stormwatch

---

## At a glance

| | |
|---|---|
| **Genre** | Turn-based tactics in the Into the Breach mold: every enemy attack is shown before you act. |
| **Board** | 8×8 isometric battles. Portrait phone is the layout we judge, and landscape still works. |
| **Squad** | Three fixed wrights: Wren, Osric and Hesper. They start on sensible tiles, with no deploy step. |
| **Weather** | The weather chip shows next turn's weather. It hits after your turn and before the Drowned attack. |
| **Lightning** | Lightning never hurts wrights. It still hurts houses, so a careless bolt still costs. |
| **Hearts** | 10 hearts for the whole run. Each house hit costs one. A win heals +2, and a win with no house hit heals +3. |
| **Losing** | A lost battle offers **Try again** as often as you like, from that battle's start. The run ends only if you give up. |
| **Run** | Three regions in any order, one battle and a boss each, then the Drowned Bay. 7 fights in about 25 minutes, saved between battles. |
| **Engine** | Deterministic, seeded TypeScript rules engine, separate from rendering. |

---

## How a turn works

- **You see every attack.** Red badges and hatched tiles show where each Drowned will strike, and the weather chip shows what the storm does next.
- **Position beats damage.** Push, zap and freeze. The Drowned hit each other, fall into chasms, and get dragged into chains.
- **Guard the houses.** Hearts fall when houses are hit. Kills don't heal anything.
- **Weather is a third side.** Rain, gusts and frost hit everyone. Read the chip and it works for you.
- **No wrong moves.** Undo takes back anything this turn, step by step. **Restart turn** has no limit. **Hint** outlines a good next action whenever you want one.

### Turn order

The weather hits **before** the Drowned attack, so a gust or a freeze can break an attack you couldn't stop yourself.

1. **Heads up:** the Drowned show their attacks with red badges.
2. **Weather:** the chip shows what hits next and where.
3. **Your turn:** each wright gets one move and one ability, in any order.
4. **Weather:** rain, gust or frost (squall in the Bay) *(the key step)*.
5. **The Drowned move:** bosses first, then the rest.
6. **More Drowned:** new ones rise where marked.

### The weather

| Weather | What it does | Best play |
|---|---|---|
| Rain | Rows turn wet for 2 turns, and wet ground carries lightning | Bolt a soggy crowd |
| Gust | Everything on the striped tiles slides one tile, except heavy ones | Line the Drowned up over a chasm |
| Frost | Water freezes, and anything standing in it is frozen | Push the Drowned into the river first |
| Squall (the Bay only) | Lightning hits the marked tiles and runs through water | Shove the Drowned onto the marks |

Fog and Calm are gone (D-032).

### Tiles and bumps

- **Water and wet ground** carry lightning.
- **Ice** is walkable. It slides units and breaks chains.
- **Chasms:** anything pushed in falls to the sea, except bosses and fliers.
- **Bumps:** a pushed unit that hits something hurts both. A bump into a house hits the house.

### Playing on a phone

- **Portrait first.** From top to bottom:
  - hearts, the weather chip and pause
  - the full-width board
  - one help bubble
  - three round hero buttons
  - ability chips
  - Undo, Hint and a gold End turn
- **Forgiving taps.** A tap picks the nearest tile centre, and units take priority over the tile they stand on.
- **Tap to preview, tap again to do it.** A mis-tap never costs a move, and Undo covers the rest.
- **Ready glow.** Heroes who still have a move or an ability pulse softly.
- **Icons over text,** and every control at least 44 px.

---

## The three wrights

Each wright carries one bright instrument and has one job. Every wright ability deals +1 damage over the pre-casual numbers. The exact numbers are in `src/content/data/abilities.json`.

### Wren Tallow: Stormcaller (yellow `#ffcf33`)

The guild's last lightning-hand. Her copper rod came out of the Engine itself, which is why it never quite stops humming.

- **Bolt:** strikes a tile in a straight line. The bolt runs through water and wet ground and zaps every Drowned on the way. It never hurts your wrights.

### Osric Vane: Galewright (mint `#38d39f`)

A sailmaker before the guild took him. He fights with a bellows-fan the size of a door, and he doesn't apologise for anything he pushes off a cliff.

- **Gust:** hits the first unit in a line, then pushes it. He has one ability now. Draft is gone (D-032).

### Hesper Rime: Frostwarden (ice `#5ab8ff`)

She kept the fen lanterns until the fens froze over. Her cold slows the tide, and the tide has noticed.

- **Rime:** hurts and freezes the first Drowned in a line, or turns water to ice. A frozen Drowned skips its attack. If you push it, it slides and shatters.

Upgrades are picked after each win and last for the rest of the run (`upgrades.json`).

---

## The Drowned

Bay-floor things that the Engine stirred up. Every attack shows its red badge before you act, and they hurt each other as readily as they hurt you.

| Enemy | What it does | Counter |
|---|---|---|
| **Brine beetle** | Attacks the tile next to it. | Push it, so the hit lands on nothing. |
| **Spitter** | Spits at a fixed tile, over anything in the way. | Kill it. Pushing it won't move its aim. |
| **Shellback** | Heavy, so pushes don't move it. Takes 1 less damage. | Freeze it, then shatter it. |
| **Tidecaller** | Floods a patch of ground each turn. | Its floods are your lightning paths. |
| **The Maelstrom** | Acts first and swallows everything next to it. | Let it eat its own. |

Each region boss has **one** rule you can read, and it is tuned so a novice wins at least 90% of the time. Siphons and mire are out of play.

---

## The valley

The Lowmere is a valley of mill towns and reed fens that sits below the bay. For three hundred years the Tidewall kept it dry.

The Wrights' Guild learned to write weather the way shipwrights build hulls. Eleven years ago they finished the Tempest Engine, which was built to hold every storm away from the valley at once. It worked. Then it cracked the Tidewall from underneath, and the bay began to turn.

Now the Drowned come up with every tide. They are bay-floor things wearing wreck-plate and barnacle, and warm light draws them in. The guild is down to three wrights who can still read the sky. They can't stop the storm. They can only aim it.

> **Where the run is heading.** The Maelstrom is the Engine's eye, still turning on the floor of the bay. To close it, the wrights have to break the only machine that lets them write weather at all.

### The route

You can play regions 1 to 3 in any order: one battle, then the region boss. The Bay is always last.

1. **Reedwater:** rivers, reed beds and rain. Brine beetles and Spitters. *Boss: the Dredger.*
2. **Gale Cliffs:** chasms and wind on the old sea wall. Shellbacks. *Boss: the Anchor.*
3. **Rime Fens:** ice and frost where Hesper kept her lanterns. Tidecallers. *Boss: the Choir.*
4. **The Drowned Bay:** squalls, the Maelstrom, then the Engine.

### Stars, not fail states

Every won battle earns stars:

| Stars | You get them for |
|---|---|
| ★ | winning |
| ★★ | winning with at most 1 house hit |
| ★★★ | winning with no house hit |

The run screen and the Daily Squall share grid both show stars.

A loss is warm and never blames the player. The panel says **So close!** and gives the cause in one line with a tip, for example: "The Drowned got 3 houses on turn 2. Tip: End turn warns you first." Then it offers **Try again**, which restarts the battle with the hearts you had at its start, as often as you like. **Give up the run** is there too. Retries send nothing to Stormwatch. Only the final outcome of a battle counts, and `run_ended` fires only when the run really ends.

### The first battle

A first run opens on **Millrace**, the Reedwater map built to teach. Its first turn threatens one house only. The tutorial is at most five short lines:

1. Tap a hero.
2. Tap a lit tile to move.
3. Tap an ability, then a target.
4. Red badges show where the Drowned strike, so guard the houses.
5. Tap End turn.

It names Undo once and Hint once. Losing Millrace never ends the run. Winning it once finishes the tutorial. **How to play** is one screen of six icon rows, and you can open it from the title and from pause.

### Words

Use plain words in sentence case: **Weather** (not Almanac), **Hearts** (not storm-glass), **attack** (not telegraph). Names stay: wrights (called heroes in the tutorial and buttons), the Drowned, and the regions. The copy is short and warm. All of it lives in `src/content/data/text.json` and `src/ui/words.ts`.

---

## Look: Storm Carnival

- **A bright twilight toy diorama:**
  - saturated grass, warm block sides and red roofs
  - a gradient sky instead of a black void
  - the board fills the portrait screen
- **Loud hero colours:** Wren yellow, Osric mint, Hesper ice. The Drowned stay murky teal and violet, so heroes and enemies never share a hue.
- **Threat by shape and number.** Attack tiles are hatched, and a diamond badge shows the damage. It is colour-blind safe.
- **Glow means act or react.** Glow and saturation go only on heroes, threats, houses and the one primary button. Scenery stays calmer than the actors. This replaces the old "three lights only" law.
- **Chunky UI:**
  - navy panels with a 14 px radius and 3 px outlines
  - pressable buttons with a lip
  - one gold primary button per screen
  - a 14 px text floor and 44 to 56 px hero numerals
- **Juice:**
  - floating damage numbers
  - "SUNK!" and "SAVED!" callouts
  - a turn ribbon
  - a selection hop
  - stars and confetti on a win

The palette tokens live in `src/game/palette.ts`.

### Type

- **Big Shoulders Display:** titles, numbers and unit names. Condensed, like harbour signage.
- **Instrument Sans:** body text, tips and help bubbles.

---

## The engine

> **Required.** The rules run on a high-performance, deterministic TypeScript engine, separate from rendering. A state plus an action gives a new state and a list of events, driven by a seed.

- **Seeded:** the same seed always plays out the same way, so maps, storms and daily runs can be generated and replayed from a seed.
- **Testable:** every rule is checked headless. The situations in [situations.md](situations.md) are its first test cases.
- **Previews, Undo and Hint come free:**
  - Run the engine on a copy of the state to preview a move.
  - Keep past states to undo.
  - Ask the strong bot for a hint.
- **Data-driven:** maps, enemies, abilities and the weather deck are JSON, not code.
- **Checked by bots:** `pnpm balance` holds the targets. The novice bot finishes at least 90% of runs, and every boss falls to it at least 90% of the time.
