# critic · Branch: ws/critic · Base: main 841774c · Port: 5428
Owns: `docs/workstreams/critic.md` only. Screenshots go to `docs/design/screens/local/critic/` (git-ignored). **Write no game code.**

**Why:** before the user plays, someone has to play the build cold, the way a first-time phone player would, and say plainly what is broken, unclear or ugly.

**Goal:** a ranked critique of the current build against `docs/design.md`.

**Items**
1. Play with headed Playwright on WebGPU. Use touch at 844×390 and 667×375 landscape and 390×844 portrait, plus desktop 1280×720 with a mouse.
2. The real path: title, then New run/Start, then Millrace, tapping like a human. Use `?bot=1` only to fast-forward.
3. Situations 1–9 via `?situation=N`: does the board show the solution?
4. Take screenshots at every meaningful moment and read them cold.
5. Judge:
   - legibility (any preview/result disagreement is P0, with repro steps);
   - phone;
   - feel and pacing;
   - art (the three-lights law, silhouettes, the Maelstrom's size);
   - first-time clarity;
   - bugs (console errors, softlocks, Escape and undo);
   - performance (note hitches only; the perf lane owns measurement).

**Deliverable:** this file, containing:
- a scorecard (1–5 per area);
- findings ranked P0, P1 and P2, each with repro steps, screenshot path, likely owner and a concrete fix;
- the top 5 "fix before the user plays" items.

Commit on ws/critic only and never touch main. Hand back the top 10 findings.

---

## Critique

All screenshots are under `docs/design/screens/local/critic/` and are referred to by file name.

### Scorecard

| Area | Score | One line |
|---|---|---|
| Legibility (preview = result) | 5 | No disagreement found in 9 situations, plus good and bad lines and a full real-path battle. `mismatches()` stayed empty. |
| Phone | 3 | Tap targets are all ≥ 44 px. A wright behind another can't be picked by its tile, banners and HUD cover board corners, and portrait wastes half the screen. |
| Feel and pacing | 4 | Battles are short and the "If you end now" forecast is excellent. Drowned playback of 2.3–3.3 s plus about 1.5 s banners each turn adds up. |
| Art | 2 | Land tops read deep teal, not moss, so land and water barely separate. White glows everywhere. The Maelstrom is a small flat disc. The title has no art. |
| First-time clarity | 3 | Selection readouts describe only the single action, the deploy copy promises lit tiles that aren't there, compass words don't match iso arrows, and the spitter's lob has no arc. |
| Bugs | 4 | No console errors (only the known engine `warm … vertex count of 0` warning), no softlocks. Undo, Stillwater, resume and the Escape ladder all work. |
| Performance | 4 | No visible hitches in headed play. Not measured (the perf lane owns that). |

### P0

None. Every best line in situations 1–8 dispatched legally and landed on the spec's rated outcome. Every "If you end now" forecast matched the resolved result, including these bad lines:
- S3: bolt, 2 houses hit, glass 5→3.
- S4: gust the row, 1 house hit.
- S6: bolt, 1 house hit, Hesper −2.
- S7: shove down, "battle is lost", glass 2→0.
- S8: do nothing, Osric down plus 1 house.

The friendly-fire preview is honest too: arming Wren's bolt on the S2 river reads "Kills 3 · houses safe · Hesper takes 2" before commit (`sit2-844-bolt-river-preview.png`).

### P1

**P1-1. Tapping a wright's tile selects the wright standing in front of it.**
- Repro: 844×390 touch, real path, Millrace deploy with default positions. Tap the centre of Wren's tile (2,5). Osric at (3,6) gets selected. Reproduced twice.
- Screenshots: `07-844-tap-empty.png`, `08-844-wren-selected.png`.
- Owner: controller picking (tile→unit resolution), `src/scenes/battle.ts` / controller.
- Fix: when a tap lands inside a tile's top diamond, resolve to the unit *on that tile* first. Use the unit's billboard or silhouette only for taps outside any occupied tile's diamond. Alternatively, rank candidates by distance from the tap to the unit's foot point, not by draw order.

**P1-2. Selection readout contradicts the end-turn forecast.**
- Repro: real path turn 1. Select Wren, arm Bolt and hover a beetle. The banner reads "Kills 1 · houses safe" while the forecast under End turn reads "If you end now: 2 houses hit".
- Screenshots: `11-844-bolt-preview-beetle.png`, `22-844-wren-move-preview.png`.
- Owner: HUD preview readout, `src/ui/hud.ts` / words.
- Fix: scope the wording to the action, e.g. "This bolt: kills 1, no house hit". Or show the end-turn delta: "Kills 1 · houses hit 2 → 1".

**P1-3. Land and water don't separate, and land isn't moss.**
- Repro: any board. Land tops sample about `#004033` / `#0d4131` (deep teal), far from Moss `#56704f`. Water reads as dark holes, not lower blue-green water.
- Screenshots: `06-844-turn1-start.png`, `v-1280x720-04-turn1.png`.
- Owner: board materials and lighting (board lane, `src/render`/board).
- Fix: drive the land-top albedo toward `#56704f` with the `#6f8c64` highlight, and keep Tide `#1c4e51` darker and visibly lower. Check the tonemap/exposure isn't pulling greens into teal. Sample screenshots against the palette in a test.

**P1-4. Move and deploy ranges are glowing white X crosses.**
- An X reads as "forbidden", not "you can go here". White glow on every reachable tile also crowds the three-lights law (charge is for lightning and focus).
- Repro: select any wright in deploy or turn 1.
- Screenshots: `03-844-deploy-select-osric.png`, `21-844-wren-move-range.png`.
- Owner: board overlays (fx/board).
- Fix: use a soft, unlit tile-top tint or a thin non-emissive outline for reachable tiles. Keep charge glow for the hovered or chosen tile only, and use a dot or diamond rather than an X.

**P1-5. Banners and side HUD cover board corners.**
- "YOUR MOVE" and "TELEGRAPH" sit over the north corner (a house and beetles) for about 1.5 s per turn.
- The camera's 1.5× auto-zoom after selection pushes the west corner under the left HUD and the east corner under the right HUD.
- Repro: 844×390, any turn start, then select a wright.
- Screenshots: `19-844-drowned-turn-1.png`, `30-844-turn3-start.png`, `32-844-turn4-start.png`.
- Owner: HUD banner placement (`src/ui`), camera framing (battle scene).
- Fix: place banners in the empty sky band above the board's top vertex, or make them a thin strip that never overlaps the board's screen bounds. Clamp the zoomed camera so the board's bounding box stays inside the HUD-free rect.

**P1-6. The ability panel's Cancel overflows the viewport at 844×390.**
- Cancel sits at y=359 with height 44, so it goes about 13 px past the bottom. It fits at 667×375 and 1280×720.
- Repro: 844×390, select Osric, arm Draft.
- Screenshots: `15-844-draft-armed.png`, `16-844-draft-preview.png`.
- Owner: HUD layout (`src/ui/hud.ts`).
- Fix: anchor the ability column to the bottom safe area, or shrink the Almanac card at heights ≤ 400. Add an `exposeOverflows` assertion at 844×390 with an ability armed.

**P1-7. The Maelstrom doesn't read as a boss.**
- It is a flat dark disc about one tile across, low to the board. At a glance it is smaller than a house, and there is no toothed eye silhouette (design: "Maelstrom (a toothed eye)").
- Repro: `?scene=maps&map=the-eye`, or `?scene=battle&situation=8`.
- Screenshots: `boss-1280-the-eye.png`, `sit8-844-start.png`.
- Owner: units/Drowned models.
- Fix: raise it into a vortex funnel at least 2× house height, with a ring of teeth and the eye glow `#86f5e8` at the centre, plus a slow spin. Players should find the boss before anything else.

**P1-8. The spitter's lob telegraph has no arc.**
- The intent shows as scattered orange embers floating mid-air, and you can't tell which tile it lands on until you look for the orange tile.
- Repro: `?scene=battle&situation=5` or `7`.
- Screenshots: `sit5-844-start.png`, `sit7-844-start.png`.
- Owner: fx intent rendering.
- Fix: draw a dashed signal-orange parabola from the nozzle to the target tile, ending in the standard orange tile hit marker.

### P2

**P2-1. The deploy copy promises lit tiles that aren't lit.**
- "Place your wrights on the lit tiles" shows before any wright is selected, and no tiles are lit until one is.
- Screenshots: `02-844-after-start.png`, `05-844-deploy-moved.png`.
- Owner: HUD/words.
- Fix: show the deploy tiles at once, or change the copy to "Tap a wright, then a lit tile".

**P2-2. The move preview has no ghost at the destination.**
- Only faint pillars show, with no ghost of the wright where it will stand.
- Screenshots: `22-844-wren-move-preview.png`.
- Owner: fx/board.
- Fix: draw a translucent, unlit silhouette of the wright on the target tile.

**P2-3. The Draft preview shows an arrow but not the landing tile.**
- The preview reads "Moves 1", but the tile the unit ends on isn't marked until commit.
- Screenshots: `16-844-draft-preview.png`, `17-844-after-draft.png`.
- Fix: mark the end tile (and any bump) like a push.

**P2-4. Houses and other wrights occlude units.**
- Houses hide beetles (S3 B1, S7), and Hesper hides Wren.
- Screenshots: `sit3-844-start.png`, `sit7-844-start.png`, `28-844-rime-done.png`.
- Fix: an x-ray outline for occluded units, or fade occluders when a unit behind is hovered or threatened.

**P2-5. The boss is targeted through its neighbours, not its body.**
- In S8, bolt tile (2,2) under the Maelstrom isn't legal; the legal tiles are (1,3) to (4,3). A first-time player taps the boss and nothing happens.
- Owner: controller.
- Fix: map a tap on the boss body to the nearest legal tile, or explain it in the inspect card.

**P2-6. Compass words don't match the screen.**
- "Units slide 1 south" sits next to arrows pointing down-left in iso.
- Owner: words.
- Fix: say "toward the bottom-left", or drop the direction from the words and let the arrow speak.

**P2-7. Ambient rain falls with no Rain card in play.**
- Screenshots: `v-390x844-04-turn1.png` (Almanac: Calm).
- This muddles the Rain forecast, and weather streaks and gust arrows are white too.
- Fix: tie rain density to the weather card. Keep calm turns dry or nearly so.

**P2-8. Storm-glass pips are lamp orange.**
- The design gives Rime `#a8e1ff` to "frost and the storm-glass".
- Fix: rime pips. Lamp stays for houses only.

**P2-9. The title screen is plain text on a flat field.**
- Screenshots: `01-844-title.png`, `v-1280x720-01-title.png`.
- Fix: a slow-orbiting diorama island with lit houses behind the title.

**P2-10. Portrait wastes half the screen.**
- At 390×844 the board is about 340 px wide, with roughly 300 px of empty sky above it.
- Screenshots: `v-390x844-04-turn1.png`.
- Fix: zoom portrait to fit the board's width and centre it in the free band.

**P2-11. The board is small at 1× zoom.**
- At 844×390 there is lots of empty space before the first selection.
- Screenshot: `14-844-continued.png`.
- Fix: fit the board to the HUD-free rect at the start of a battle.

**P2-12. The chasm reads as a board edge.**
- S4.
- Screenshot: `sit4-844-start.png`.
- Fix: draw the chasm walls dropping into dark sea, with a lip on both sides.

**P2-13. Pacing.**
- Drowned playback measured 3.3, 2.75, 2.75 and 2.3 s per turn, Begin to first turn took about 2.1 s, and the banners hold about 1.5 s each.
- Fix: shorten the banners to about 0.8 s, and overlap the Telegraph banner with the first intent reveal.

### What works

- The "If you end now: …" forecast. It counts weather and is always right.
- The bolt chain preview, with damage pips.
- Undo and Stillwater.
- Exact resume on reload, with "Continue · The Reedwater, battle 1 of 3".
- The auto-arm after a move.
- The Escape ladder on desktop: ability, then unit, then pause, then unpause.
- All tap targets are ≥ 44 px at every viewport.

### Top 5: fix before the user plays

1. P1-1: tapping a tile selects the wright on that tile.
2. P1-3: land reads as moss and separates from the water.
3. P1-2: action readouts don't contradict the forecast.
4. P1-5 and P1-6: nothing covers the board or falls off-screen at 844×390.
5. P1-7: a Maelstrom that reads as a boss.

---

## Log

- Played the real path at 844×390 touch: title, Start, Millrace deploy, then a full battle won (glass 7/7, 6 kills, 0 damage). Continue leads to the next Reedwater battle. The region-map, reward and upgrade screens are not on the real path yet; Start goes straight to battle.
- Ran situations 1–8 with best and bad lines through the dev probe, and compared each forecast with its result: all matched. S9 was opened (`sit9-844-start.png`) but the upgrade flow was not exercised.
- 667×375, 390×844 and 1280×720 passes: deploy, turn 1, Bolt armed. No overflowing elements at those sizes, and no buttons under 44 px.
- Desktop: hover and the Escape ladder checked. Boss: `?scene=maps&map=the-eye`.
- Console: only the known engine `warm … vertex count of 0` warning.
- Environment note: the dev server restarted once on its own and later died mid-session. This is not a game bug.
- The dedicated `?bot=1` battle-length timing pass was skipped. Pacing numbers come from hand play.
