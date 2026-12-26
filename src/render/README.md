# src/render/

This folder draws the board: the diorama, the camera, the models, and every mark that sits on a tile. `overlays.ts` draws the 3D marks. `overlays-dom.ts` draws the DOM badges and chips above them. `health.ts` draws the HP plates, and `terrain.ts` draws the island.

## Board marker style (board13)

The board should read like a calm diagram. Before you add a mark, check it against these rules.

### Three value bands

1. **Ground: the darkest, quietest band.** The grass is pulled most of the way to a dark slate (`GROUND_CALM`, `CALM_T` in `terrain.ts`), and its two checker tones sit close together. Wet ground and water tiles are one flat, darker, cooler tint (matte, no gloss, no ripple, no outline). A water tile reads by its shape, a sunken slab. Weather tiles stay inside this band: the rain band is a flat wash, frost a pale wash with one dim flake, a gust one still arrow per tile. The storm wall round the board is near invisible at rest and lights only when a unit slams into it (`WALL_REST` in `fx/overlays.ts`). Rocks and hills sit a step under the units.
2. **Telegraphs and selection: the most saturated colour.** These are the enemy's target tiles, the picked hero, and the target a player has armed. Nothing else gets full saturation.
3. **Units: the brightest values.** The heroes, the Drowned (pale violet, `drownedBody` `#ab98cf`) and the bosses (the Dredger's iron, plate and deck are pale weathered tones) are the lightest shapes on the board, with ink outlines.

Weather in the air (`fx/storm.ts`) is a faint veil: no splash rings on the tiles, no leaves across units, every layer at low alpha in a dimmed colour, so nothing falling is brighter than mid-value over a tile.

Run `node scripts/grayscale-check.mjs --url http://localhost:<port>/ --out <dir>` against a dev server (add `--map mill-dam` for the Dredger). It writes colour and grayscale screenshots of idle, every selection and aim, mid enemy turn, and later turns. In the grayscale copies, the ground should be the darkest band, the tile highlights mid-value, and the units the lightest.

### One meaning per colour

| Colour | Means | Never used for |
| --- | --- | --- |
| red / orange (`C.signal`, `C.sigFlat`, `#e0442a` badges, `--sc-threat`) | enemy danger: a threatened tile, the attacker's line, a spawn, and the harm the enemy does (hearts lost, a hit house) | weather, your own moves, banners, decoration (the house roofs stay red on purpose: the houses are what the enemy is coming for, and the palette law in `game/palette.test.ts` keeps them that way) |
| cool white `MOVE_HEX` (`#f4f6ff`): inset frame on a dark keyline, a centre dot on empty tiles | where your hero can walk | the wind stripes (those are `HEX.gale` tan-mint, quiet) |
| hero colour (`AIM_HERO`: Wren gold, Osric teal, Hesper blue) | that hero only: their model, portrait, kit card, ability reach, target and preview | enemy marks, the board's edge, buttons, stars, tags |
| gold (`#ffd23f`, `#ffcf33`) | Wren, and only Wren | the CTA (that is cream), stars, headings |
| cream pill (`--sc-gold` / `--sc-gold-bg`, `#f3e3bd` with dark ink) | the one primary action (END TURN, START, Continue) and the selection ring | anything on the board |
| cream / bone text (`--sc-cream`, `--sc-text`) | neutral words, stars, NEW tags, headings, the turn banners | danger |
| violet `boss` (`#a259ff`) | the boss mark | heroes, threats |

Why the CTA is cream and not gold (calm15): Wren's hero yellow and the old gold button were the same hue. Moving Wren to amber-orange would collide with the enemy's orange threat, so the CTA gave up its hue instead. A bright cream pill with dark ink is still the highest-contrast control on screen.

### Marks per tile and per unit

- An enemy threat is the exact tile (signal hatch and frame), a line from the attacker to that tile, and one badge. A number on the badge means damage on that tile. A house hit shows a house icon instead of a number. Never add a diamond to an empty tile.
- A unit carries its HP pips and at most one icon or tag. Anything more goes to the long-press inspect card (`battle.ts`, `inspect`).
- An empty valid target is a thin hairline in the hero colour (`thinFrame`). Only a tile with a unit on it gets the full frame and ring. Lanes are a hairline at `LANE_DIM`.
- Outcome chips are capped (`MAX_CHIPS` in `overlays.ts`), and so are peek chips (`MAX_CHIPS` in `ui/peek-chips.ts`). Chips step around threat badges and never cover them.
- **Only one thing pulses.** The selected hero's ripple pulses, and only when that hero is not aiming. Threats, spawns, ready rings and lob arcs stay steady. Don't add a new loop animation for a resting state. An animation that plays once for an event is fine.

### Spawn markers (for battles / new enemies)

Reuse `spawns()` in `overlays.ts`. Don't draw a new style. A spawn marker is a small diamond in signal fill with a `frame` edge (scale 0.62, rotated by `YAW`). Above it sits a still stack of three chevrons in signal colour with a dark edge. Add a DOM label through `badgesOut` (`kind: 'spawn'`), not a 3D text mesh. A new kind of incoming threat should use the same diamond in signal colour and change only the label.

### Preview API (for preview work)

`Overlays.setPreview(p)` builds the marks once from the preview's own events, so the preview matches the result. A preview drawer reads these:

- `landings: PushLanding[]`: every unit the preview pushes, from where it stands to where it ends up, and whether it dies there. The board puts a ghost of the unit (or a skull chip) on the landing tile.
- `slamStubs: number[]`: flat `x, y, dx, dy` entries, one per unit that slams into something.
- `pvCast` / `pvFrom` (private): the cast event and where the caster stands. Gust's flight path and Rime's lance draw from these.

Push and flight marks belong to the **targeted unit only**. Don't draw a push chevron on every tile in range.
