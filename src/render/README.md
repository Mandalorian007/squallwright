# src/render/

This folder draws the board: the diorama, the camera, the models, and every mark that sits on a tile. `overlays.ts` draws the 3D marks. `overlays-dom.ts` draws the DOM badges and chips above them. `health.ts` draws the HP plates, and `terrain.ts` draws the island.

## Board marker style (board13)

The board should read like a calm diagram. Before you add a mark, check it against these rules.

### Three value bands

1. **Ground: quiet and mid-dark.** The grass is calmed toward a slate green (`GROUND_CALM` in `terrain.ts`). Its two checker tones sit close together. Weather tiles (wind stripes, washes) stay inside this band, so keep them low-alpha and matte.
2. **Units: bright, with outlines.** The units and their HP pips are the brightest things that stand on a tile.
3. **Telegraphs and selection: the most saturated colour.** These are enemy target tiles, the picked hero, and the target a player has armed. Nothing else gets full saturation.

Run `node scripts/grayscale-check.mjs --url http://localhost:<port>/ --out <dir>` against a dev server. It writes colour and grayscale screenshots of idle, every selection and every aim. In the grayscale copies, the ground should be the darkest band and the targets the brightest.

### One meaning per colour

| Colour | Means | Never used for |
| --- | --- | --- |
| red / orange (`C.signal`, `C.sigFlat`, `#e0442a` badges) | enemy danger: a threatened tile, the attacker's line, a spawn | weather, your own moves, decoration |
| cyan `MOVE_HEX` (`#4fe0f0`) | where your hero can walk | the wind stripes (those are `HEX.gale` tan-mint, quiet) |
| hero colour (`AIM_HERO`: Wren gold, Osric teal, Hesper blue) | your ability's reach and target | enemy marks |
| gold / cream | houses, the objective | danger (a house under threat gets a red *house* badge) |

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
