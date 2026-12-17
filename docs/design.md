# Squallwright: design

Copied from the design board artifact (Squallwright tab only; the "Game ideas" tab was left out):
https://claude.ai/artifact/HohLzNG3rVZumga9fhpRkq

The artifact has the animated key art, model sheets, tile specimens and the playable situations. This file has the written design. The situations are in [situations.md](situations.md).

> Weather tactics in the Into the Breach mold. Three wrights hold back the Drowned by aiming the storm, while the valley's storm-glass falls with every house that's hit.

**Tags:** Turn-based tactics · 5-minute battles · 40-minute runs · Thunderclap · WebGPU · browser · Daily storm via Stormwatch

---

## At a glance

| | |
|---|---|
| **Genre** | Turn-based tactics in the Into the Breach mold: every enemy move is shown before you act. |
| **Board** | 8×8 isometric battles, landscape-first on phones. |
| **Squad** | Three fixed wrights: Wren, Osric and Hesper. No unlocks for now. |
| **Weather** | The Almanac shows next turn's weather, which resolves before the Drowned attack. |
| **Friendly fire** | On from the start. The Grounded upgrade turns it off for your lightning. |
| **Health** | The storm-glass: 7 marks for the whole run. Every house hit drops it one. |
| **Run** | Three regions in any order, three battles and a boss each, then the Drowned Bay. |
| **Engine** | Deterministic, seeded TypeScript rules engine, separate from rendering. |

---

## How a turn works

- **You see everything.** Every attack, spawn and next turn's weather is shown before you act.
- **Moving beats damage.** Push, pull, freeze and redirect. Enemies hit each other, fall, or get dragged into a chain.
- **Hold the glass.** Houses feed the barometer, your health for the whole run. Kills don't.
- **Weather is a third side.** Rain, gusts and frost hit everyone. Read the Almanac and it works for you.

### Turn order

Weather resolves **before** enemies attack, so a forecast gust or freeze can break an attack you couldn't stop yourself.

1. **Telegraph:** the Drowned mark targets in orange
2. **Almanac:** next weather posts its tiles
3. **Your move:** each wright moves and acts once
4. **Weather:** rain, gust, frost or squall *(the key step)*
5. **The Drowned act:** bosses first, then the rest
6. **Surface:** new Drowned rise where marked

### The Almanac deck

| Weather | What it does | Best play |
|---|---|---|
| Rain | Rows turn wet for 2 turns; wet ground conducts | Bolt a soaked crowd |
| Gust | Every unbraced unit slides one tile | Line enemies up over a chasm |
| Frost | Water freezes; anything standing in it is frozen | Pull enemies into the river first |
| Squall | Lightning hits marked tiles for 2 | Shove enemies onto the marks |
| Fog | Hides one spawn point, the only info you lose | Keep a wright in reserve |
| Calm | Nothing, but the next card hits twice as wide | Set up for next turn |

### Tiles and collisions

- **Water, wet ground:** conduct lightning. Ground enemies pushed into water are mired for a turn.
- **Ice:** walkable, slides units, and breaks chains, including your own.
- **Chasm:** anything pushed in falls to the sea, except bosses and fliers.
- **Bumps:** a pushed unit hitting anything deals 1 to both. A bump into a house hits the house. *(Superseded by "Osric's kills (osric9)" in DECISIONS.md: a bump deals 2 to a Drowned and 1 to a wright or a boss.)*

### Playing on a phone

A full 8×8 isometric board in portrait leaves tiles about 45 px wide and 22 tall, which is too small to tap reliably. The rules for mobile:

- **Landscape first** on phones, with the storm-glass and Almanac docked at the sides. Portrait still works, with the HUD in slim strips above and below the board.
- **Zoom around the action:** selecting a wright zooms to about 1.5× around it; pinch and drag work anywhere, and a tap on empty sea zooms back out.
- **Forgiving taps:** a tap picks the nearest tile center, and units take priority over the tile they stand on.
- **Two taps for everything:** the first tap previews, the second confirms, so a mis-tap never costs a move.
- **Hold to see through:** holding anywhere fades units and houses so tiles behind them are visible.
- **Icons over text on the board,** and every HUD control at least 44 px.

---

## The last three wrights

Each wright carries one glowing instrument and casts with a distinct pose.

### Wren Tallow: Stormcaller (color `#f2d98c`)

The guild's last lightning-hand. Her copper rod was pulled from the Engine itself, which is why it never quite stops humming.

- **Bolt:** strikes a tile up to 4 away in a line for 2. Chains through water and wet ground, and hits everyone on the chain.
- **Upgrades:** Arc (chains jump a gap) · Grounded (wrights immune to her chains)
- **Model notes:** copper rod from the Engine, crowned with charge · oilskin sou'wester with brass storm goggles · charge jar on her back, cabled to the rod · mustard oilskin coat, her color at a glance

### Osric Vane: Galewright (color `#cfeee2`)

A sailmaker before the guild took him. Fights with a bellows-fan the size of a door and doesn't apologize for anything he pushes off a cliff.

- **Gust · Draft:** push every unit in a 3-tile line one tile, or pull one unit a tile toward him. *(Superseded by squad8 and osric9: Gust hits the first unit for 1 before it pushes; Draft deals 1 to a Drowned before it pulls, a wright is pulled unhurt, and it reaches 2–4.)*
- **Upgrades:** Squall (push two tiles) · Crosswind (also push to the sides)
- **Model notes:** sailcloth fan in a brass ring that blurs to a disc when he casts · barrel chest and rope sash, the widest wright · scarf streams with the wind · rolled sleeves, anchor tattoo, sailmaker's apron

### Hesper Rime: Frostwarden (color `#a8e1ff`)

Kept the fen lanterns until the fens froze over. Her cold slows the tide, and the tide has noticed.

- **Rime:** freeze a unit (skips its attack, can't be hurt) or turn water to ice (walkable, breaks chains). *(Superseded by "Every wright kills (squad8)" in DECISIONS.md: Rime reaches the first unit or water 1–3 tiles away in a line (1–4 since osric9), and a Drowned takes 2, then freezes. Frozen units slide when pushed.)*
- **Upgrades:** Shatter (frozen enemies take +2) · Glacier (Rime covers two tiles) *(Superseded by squad8: shatter is baseline, and Splinter replaces the Shatter upgrade.)*
- **Model notes:** crook and fen lantern, the highest light on the board · curled hood, the tallest silhouette · fur collar, veil and glowing eyes · layered slate-blue cloak with an icicle hem

---

## The Drowned

Bay-floor things the Engine stirred up. They telegraph every attack in signal orange, and they hurt each other as readily as they hurt you.

| Enemy | Lore | Mechanics | Counter |
|---|---|---|---|
| **Brine beetle** | Scavengers wearing wreck-plate. They go for whatever is warm. | Hits one adjacent tile. 2 HP. | Push it so the hit lands on nothing. |
| **Spitter** | Packs its sac with silt and lobs it over walls. | Lobs over units at a fixed tile. 2 HP. | Kill it; moving it won't change its aim. |
| **Shellback** | An old one, grown into a hull. Braces like an anchor. | Can't be pushed, takes 1 less damage. 3 HP. | Freeze it, then shatter. |
| **Siphon** | The Engine's lightning made them, and now they eat it. | Chains stop on it and feed it. 2 HP. | Gust it out of the water first. |
| **Tidecaller** | Sings water up out of dry ground. | Floods a 2×2 each turn. 2 HP. | Its floods are your chain paths. |
| **The Maelstrom** | The Engine's eye, still turning. | Acts first and pulls every adjacent unit into its mouth. 8 HP. | Let it eat its own. |

Model-sheet reads: beetle (pincers, eye stalks) · spitter (bile sac and nozzle) · shellback (a hull with legs) · siphon (floats, glows when fed) · tidecaller (rises from its puddle) · Maelstrom (a toothed eye).

---

## The valley under the glass

The Lowmere is a valley of mill towns and reed fens that sits below the level of the bay. For three hundred years the Tidewall kept it dry, and every town kept a storm-glass in its square: a brass barometer taller than a house. When the glass falls, the sea is coming.

The Wrights' Guild learned to write weather the way shipwrights build hulls. Eleven years ago they finished the Tempest Engine, built to hold every storm away from the valley at once. It worked. Then it cracked the Tidewall from underneath, and the bay began to turn.

Now the Drowned come up with every tide: bay-floor things wearing wreck-plate and barnacle, drawn to warm light. The guild is down to three wrights who can still read the Almanac. They can't stop the storm. They can only aim it.

> **Where the run is heading.** The Maelstrom is the Tempest Engine's eye, still turning on the floor of the bay. To close it, the wrights have to break the only machine that lets them write weather at all.

### Every rule has a reason

| Rule | In-world reason |
|---|---|
| Barometer | The valley's storm-glass. Each house is a lit window, and every hit drops the glass. |
| Forecast | The Almanac. Wrights read the sky one turn ahead, so you do too. |
| Friendly fire | Weather doesn't pick sides. The guild's oldest rule. |
| Calm rewind | Stillwater: the guild may rewrite one hour per storm, never more. |
| Upgrades | Charge cores, pieces of the Engine that wash up after each battle. |
| Daily Squall | The Stormwatch log. Every wright on the server faces the same storm that day. |

### The route

Regions 1–3 can be played in any order, like Into the Breach's islands: three battles, then a region boss. The Bay is always last. **This week's prototype is the Reedwater plus the Maelstrom.**

1. **Reedwater:** rivers, reed beds and rain. The first towns to flood. *Brine beetles, Spitters · boss: the Dredger, which digs new channels each turn.*
2. **Gale Cliffs:** chasms and wind on the old sea wall. Everything that isn't braced moves. *Shellbacks · boss: the Anchor, a Shellback grown so huge it never moves, so you move everything else.*
3. **Rime Fens:** ice and frost where the Frostwarden kept her lanterns. *Siphons, Tidecallers · boss: the Choir, Tidecallers linked into one flood.*
4. **The Drowned Bay:** the Maelstrom, and the Engine turning underneath it. *Everything · final: the Maelstrom, then the Engine.*

### The first battle

A first-timer's run opens on **Millrace**, the Reedwater map built to teach (D-023, D-030a). Its first turn threatens one house only (the mill); the other two beetles start in far corners. The tutorial's notes walk that battle, and it cannot end the run: lost, it says why and offers **Try this battle again** as often as it takes. Winning it once finishes the tutorial; "Replay the tutorial" appears on the title only after a player has met it.

In any standard run, losing the **first battle** offers *Try this battle again* once per run (or *End the run*). The retry restarts that battle from its start: full glass, the same map and spawns. The offer is spent when it is shown, so quitting or reloading does not earn a second one. A retried battle reports only its final outcome to Stormwatch, and `run_ended` is sent only when the run really ends.

Every loss panel states its cause in one line, with the habit that prevents it: "3 houses were hit on turn 2. End turn shows the count before you commit." or "The last wright went down on turn 4. Each Drowned's mark shows who it will hit."

### Story beats

1. The guild hall floods in the opening cutscene. The wrights escape with the Almanac and nothing else.
2. Each region boss drops a charge core and a page from the guild's records. Read in order, the pages show the guild knew what the Engine was doing.
3. In the Bay, the Maelstrom is beaten in two phases: first the eye, then the Engine itself as a board-wide hazard.
4. Breaking the Engine ends the run. Wrights lose the ability to write weather, and the epilogue shows the valley rebuilding the wall by hand. The next run starts with the guild re-forming around the same three wrights.

---

## Visual identity: slate, lamplight and storm

Every board is a small island of wet slate blocks sitting on a black sea, lit only by house lamps and lightning. It reads like Into the Breach at a glance, but the light sources tell the story.

- **A diorama, not a map.** Isometric stone blocks with thick sides. Water sits lower than land, and chasms are gaps straight down to the sea.
- **Three lights only.** Lamp for the houses you protect, charge for your lightning, signal for enemy threats. Rime blue for cold. Nothing else glows.
- **Orange means incoming.** Signal orange is only ever an enemy hit on a tile. Weather shows as streaks and hatching, never a fill, so it can't hide a threat.

### Palette

| Name | Hex | Role |
|---|---|---|
| Deep sea | `#0c1819` | The ground everything sits on |
| Slate | `#283536` | Block sides, UI panels |
| Moss | `#56704f` | Land tops |
| Tide | `#1c4e51` | Water; sits lower than land |
| Bone | `#ddd2b3` | Drowned shells |
| Whitewash | `#e6e0cf` | Houses |
| Lamp | `#ffc56b` | Lit windows: what you protect |
| Charge | `#fff1c2` | Your lightning and focus |
| Signal | `#ff6a2b` | Enemy intent only |
| Rime | `#a8e1ff` | Frost and the storm-glass |

Supporting colors used in the prototype renderer: block side right `#1f2a2b`, block side left `#283536`, moss highlight `#6f8c64`, wet ground `#46624f`, ice `#c4e6f3`, Drowned body `#22302f`, Drowned eye glow `#86f5e8`, gale `#d3efe4`, roof `#46525c`, outline `#091213`.

### Tiles

| Tile | Role |
|---|---|
| Moss | Land |
| River | Conducts |
| Wet ground | Conducts for 2 turns |
| Ice | Slides, breaks chains |
| Rock | Blocks; bump 1 |
| House | Lit: the glass holds |
| House hit | The glass drops 1 |

### Silhouette test

Wrights are tall and vertical, each carrying one glowing instrument. The Drowned are low, wide and shelled. Both must stay readable as flat silhouettes.

### Type

- **Big Shoulders Display:** titles, numbers, unit names. Condensed, like harbor signage. (e.g. "Glass 5 / 7")
- **Instrument Sans:** body text, tooltips, the Almanac.

---

## The engine

> **Required.** The rules run on a high-performance, deterministic TypeScript engine, separate from rendering: a state plus an action gives a new state and a list of events, driven by a seed.

- **Seeded:** the same seed always plays out the same way, so maps, storms and daily runs can be generated and replayed from a seed.
- **Testable:** every rule is checked headless; the situations in [situations.md](situations.md) are its first test cases.
- **Previews and undo for free:** run the engine on a copy of the state to preview a move, and keep past states to undo.
- **Data-driven:** maps, enemies, abilities and the Almanac deck are JSON, not code.
