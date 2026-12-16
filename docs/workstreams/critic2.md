# critic2 · Branch: ws/critic2 · Base: main 631a9bf · Port: 5439

You are the critic2 lane of Squallwright. It is a phone-first, Into-the-Breach-style weather-tactics game on WebGPU, shipped to GitHub Pages.

- Worktree: `.claude/worktrees/critic2`, branch ws/critic2, off main at 631a9bf.
- Follow docs/workstreams/_common.md. Dev port: 5439.
- NODE_ENV=development for the dev server.

Read first:
- CLAUDE.md
- docs/design.md
- docs/workstreams/critic.md: the first critic pass, with findings and a scorecard
- DECISIONS D-020..D-026

Save this brief as the top of a new docs/workstreams/critic2.md, with your findings below it.

**Goal:** a cold, honest critique of the game as a player would meet it on a phone. Real runs are now wired in: title (with the new backdrop), region map, battles, reward, core, record pages, and the end screens.
- Play by hand in headed Chrome with WebGPU, using touch emulation at 844×390 and 390×844, and check 667×375 and 1280×720.
- Play at least: the Millrace tutorial; a full Reedwater, including the new Dredger boss; one battle in each other region; the Anchor (blowhole) and Choir (still-pool) boss fights (`?scene=maps&map=` or dev routes); and the Daily Squall.
- Use the bot (`?bot=1`) only to get past filler.

**1. Re-check every first-pass finding.** Mark each one fixed, partly fixed or still open, with a screenshot.

**2. New findings.** Rank them P0/P1/P2.
- **P0 means the board lied:** a preview differed from the result, or a threat wasn't shown.
- Check especially that the new bosses' telegraphs are readable: the Anchor's chain and drag, the Choir's frost flood, and the Dredger's dig line.
- Note that some boss visuals are still in flight in other lanes (units2: boss models; board3: drag and frost overlays; fx2: boss effects). Judge what's on main, and say what's missing.

**3. Pacing.** Phones mean short sessions. Time a battle, a region, and a full run estimate by hand. Note where a player would quit.

**4. Scorecard.** Same categories as the first pass, so we can compare.

**5. Top 10.** End with the 10 changes that would most improve a first-time player's first 10 minutes.

**Owns:** your doc, plus screenshots in docs/design/screens/local/critic2/ (git-ignored). Change no code.

Commit the doc on ws/critic2. Never touch main. Hand back a concise report: top P0/P1s, scorecard, top 10.

**Added mid-task by the PM:** the playtester's first look says the game feels unintuitive. Make that the top lens: judge every screen as a first-time player who has read nothing, and rank the confusion points from blocking to minor. Give each one the screen, what a new player would expect, and a fix idea, and put the ranked list first. A new clarity lane will take the list.

---

## Critique

All screenshots are under `docs/design/screens/local/critic2/` and are referred to here by file name.

**What I played:**
- A real run from Continue, by hand at 844×390 with touch:
  - Reedwater in full: Sluice, Weir, then the Dredger at the mill-dam, won with the glass at 7→2.
  - The region result, the record page and the core pick.
  - Gale Cliffs' sea-wall up to turn 4.
- The Anchor (`blowhole`) and the Choir (`still-pool`) via `?scene=maps&map=`. That dev scene always runs the bot, so I watched turns 1–2 and read the telegraphs, but did not play them by hand.
- A fresh profile from the title: Start → region map → Millrace, at 844×390, 390×844 and 667×375.
- The Daily Squall at 1280×720 with a mouse.
- **Not covered:** a hand-played Rime Fens battle beyond the still-pool watch, the-eye (P1-7) and the Bay.

**How I drove input:** taps went through Playwright touch at the probe's `screenOf()` points. Where tap-picking was broken (C1), I committed the move through `__sw.battle.dispatch` and say so.

**Console:** only the known engine warning `warm … vertex count of 0`, all session. No softlocks.

### Ranked confusion list (first-time player, has read nothing)

Ranked from blocking down to minor. "Blocking" means a new player cannot do what they are trying to do, or quits.

| # | Severity | Screen | What a new player expects | What happens | Fix idea |
|---|---|---|---|---|---|
| C1 | Blocking | Battle: tapping a move or target tile | Tapping a lit tile moves there, or aims there. | Tall wright models cover about 2 tiles behind them, and the tap selects the wright in front instead. Mill-dam: tapping (2,5) for Hesper selected Osric, (3,5) selected Hesper, (1,5) selected Wren. With Bolt armed, a tap on (2,4) or (1,3) selected Osric, even 10 px above the tile centre. In a default deploy Osric at (1,6) could not be selected at all. (`57-844-hesper-move-tap.png`, `70a-844-bolt-armed.png`) | When a move or ability is armed, picking prefers legal tiles over units. Otherwise pick units only by their own tile footprint (tile-first picking), and use the model mesh only as a fallback when the tap hits no tile. |
| C2 | Blocking | Battle: ability button after a move | "Tap Bolt, then tap the target." | After a move the first ability auto-arms (`auto:true`). Tapping its button, which is what a new player does, disarms it, and the next tile tap opens an inspect card. The player thinks the ability is broken. (`59-844-osric-auto-armed.png`, `30-844-osric-autoarmed.png`) | Tapping an armed ability keeps it armed; only Cancel or X disarms. Give the button a clear "Aiming…" pressed state. |
| C3 | Blocking | Battle: an unmoved wright | "Select Wren, tap the enemy to bolt it." | With an unmoved wright a tile tap means move. Nothing says you must tap the ability first to act without moving, and the lit move tiles make the board look like "move only". (`08-844-tap-wren.png`) | When a wright is selected, the cue says "Tap a lit tile to move, or Bolt to act from here". Pulse the ability button once. |
| C4 | High | Region map, on the very first Start | A tutorial, or straight into a first fight. | A fresh Start opens the Lowmere region map: four regions, "3 battles · boss: …", Almanac icons with bare counts (×4 ×3 ×2 …) and no names, and "Set out". The tutorial battle (Millrace) only starts after Set out, and the title calls it "Replay the tutorial". (`95-844-fresh-start.png`) | On a fresh save, Start goes straight into Millrace and shows the region map after it. Name the Almanac icons ("Rain ×4"). |
| C5 | High | Battle turn 1: orange marks | Orange means "something hits here". | There are two orange marks: crosshair rings (Drowned strikes) and concentric rings (spawn marks). The cue says "Orange marks show where each Drowned will strike", which is true of only one of them. (`98-844-fresh-turn1.png`) | Make spawn marks a different shape (a rising-water circle with an up arrow) and say "Rings with an arrow are where new Drowned rise". |
| C6 | High | Tutorial cues | Cues that wait until I've read them, or done the thing. | The Millrace cue line at the top changes on a timer while the player is still looking at the board. Three runs of the same turn 1 showed three different cues (`96`, `98`, `99-667x375-sel.png`, `99-390x844-sel.png`). The turn-2 banner "YOUR MOVE" draws over the cue (`28-844-turn2.png`). | Advance cues on the action they describe (selected a wright, moved, aimed, ended turn), with a "Next" tap as a fallback. Never draw the turn banner over a cue. |
| C7 | High | Battle: several Drowned hit one house | "One ring, one hit." | Two Drowned on the same house draw one ring, while the readout says 2 houses hit (or 4 glass lost). Repro: mill-dam turn 3, two spitters on (7,6); sea-wall turn 1, two beetles on (1,3). (`66-844-boss-t3.png`, `79-844-gale-t1.png`) | Put a count badge on the ring ("×2"). Name the counted hits in the "If you end now" readout ("2 hits on one house"). |
| C8 | High | Boss battles: which one is the boss | The boss is big and unmistakable. | The Dredger, the Anchor and each Choir singer all render as the same small white dome with two eyes. That is the generic Drowned look: in `70a` the Dredger and a beetle are hard to tell apart, and only a 5-pip bar marks the boss. (`55-844-boss-t1.png`, `91-844-blowhole-a.png`, `93-844-stillpool-a.png`) units2 has not landed on main. | units2 boss models. Until then, a boss name plate, or a larger signal ring under the boss. |
| C9 | High | Boss telegraphs: what the boss does | The board shows the result: water appears here, I get dragged there. | **Dredger:** the dig line is an orange dashed path, and nothing on the board says those tiles become water; only the inspect text does (`56-844-dredger-inspect.png`). **Anchor:** a thin white-and-red dashed bar points from the Anchor, with no end mark and no "pulled to here" tile (`91-844-blowhole-a.png`). **Choir:** 2×2 orange dashed squares, with nothing to say they flood or freeze (`93-844-stillpool-a.png`). The board3 drag and frost overlays and the fx2 effects are not on main. | Draw the result: rising-water tiles for the dig and flood (rime-blue edging for frost), and a ghost of the dragged unit at its end tile with a chain arrow. |
| C10 | Medium | Board: unit hidden behind a house or wright | I can see every enemy. | A beetle at (1,5) was invisible behind a house on mill-dam turn 3. The Gust preview overlay hides beetles, and beetles standing in water read as white debris. (`66-844-boss-t3.png`, `67-844-gust-beetle-preview.png`) | An x-ray outline for occluded units (first-pass P2-4). |
| C11 | Medium | Almanac card | "Row 4" and "Column 2" are things I can find. | The board shows no row or column labels. The words carry compass directions ("slide 1 east", "the tile east of it", "tiles south of it") while the board is a diamond on screen. "FOG · 0 spawn marks · Hides a spawn mark" contradicts itself (`93-844-stillpool-c.png`). | Drop the coordinates from the card and say "the marked row". Highlight the band when the card is tapped. Use screen words (up-right) or arrows. For Fog with no target, say "Nothing to hide this turn". |
| C12 | Medium | Weather bands | Rain, frost and squall look different. | Rain and frost both draw as white or pale vertical stripes; rain stripes run off the board into the void (`79-844-gale-t1.png`). Squall marks are white glowing `<\|\|\|>` icons (`62-844-boss-t2.png`). Fog is big translucent teal blocks that read as cold. | Rain: a wet sheen on the tiles plus falling drops in the band. Frost: rime-blue frost creep. Squall: a charge-coloured bolt glyph. Fog: grey and matte. White stays off the glow list. |
| C13 | Medium | Previews: telegraph rings don't react | If my action saves the house, its ring goes away or changes. | The readout says "no longer lost, 3 houses hit" or "still 1 house hit", but the board's rings stay as they were during the preview. The player has to read the text panel to see the effect. (`58-844-dredger-gust-preview.png`, `60-844-dredger-gust-preview.png`) | During a preview, dim the rings that the action averts and draw new hits as outlined. |
| C14 | Medium | Shellback (and other immovable units) | Gust pushes everything in the cone. | The Shellback is braced and can't be pushed. The Gust preview shows nothing to say so, and Osric took 1 from bumping into it during a weather gust. Its inspect card does explain: "Can't be pushed and takes 1 less damage. Freeze it." (`84-844-gale-gust-shellback.png`, `86-844-shellback-inspect.png`) | A small "won't move" stop mark on braced units in the push preview. |
| C15 | Medium | Portrait 390×844 | The whole board fits. | The board now fills the width, but its right corner (a house and its ring) is clipped off-screen at turn 1. (`99-390x844-sel.png`) | Fit the board's bounding diamond to the free rect, not its width. |
| C16 | Minor | "Stillwater" | Undo. | "Stillwater: rewind this turn" is in the aria label, but the visible button says only "Stillwater 1 left". | Label it "Rewind turn" with "Stillwater" as the flavour line. |
| C17 | Minor | Upgrade core screen | Pips mean something I can read. | The header shows unexplained pips ("●●◇◇1"). (`75-844-core.png`) | Label them ("Cores 2 of 4"). |
| C18 | Minor | Boss-win panel | Numbers agree with the HUD. | The HUD shows glass 2/7 while the panel says 3/7 (the mend). "Houses saved 1/3" while the houses still look lit. (`72-844-dredger-dead.png`, `73-844-region-result.png`) | Show the mend as "2 → 3 (mended)". Darken lost houses. |
| C19 | Minor | Turn counter in boss fights | A limit, like "1/5". | A bare "1" with no limit and no explanation. (`91-844-blowhole-a.png`) | "Turn 1 · until the boss falls". |
| C20 | Minor | Desktop at 1280×720 | Mouse words. | "Tap a wright to act" and "Tap for more" with a mouse. The board takes about half the width. (`100b-1280-daily-hover.png`) | "Click" on pointer devices. Fit the board on desktop too. |

### Re-check of the first pass

| ID | Status | Evidence | Note |
|---|---|---|---|
| P1-1 Tapping a tile behind a wright selects that wright | **Still open, worse** | `57-844-hesper-move-tap.png`, `70a-844-bolt-armed.png` | Now hits move and target taps too, not just selection. See C1. |
| P1-2 Selection readout contradicts the forecast | **Fixed** | `58-844-dredger-gust-preview.png` | Readouts are now scoped to the action ("no longer lost, 3 houses hit"). |
| P1-3 Land and water don't separate | **Partly fixed** | `55-844-boss-t1.png`, `98-844-fresh-turn1.png` | Moss land and dark water now read. Fog and frost tints muddy it again (C12). |
| P1-4 Move and deploy ranges are glowing white crosses | **Partly fixed** | `96-844-fresh-first-battle.png`, `99-390x844-sel.png` | Now outlines instead of crosses, but still white and glowing. |
| P1-5 Banners and HUD cover board corners | **Partly fixed** | `28-844-turn2.png` | The banner has moved to the top band, but it draws over the tutorial cue. |
| P1-6 Cancel overflows at 844×390 | **Fixed** | `45-844-b2-draft-preview.png` | Fits, including with the Draft panel open. |
| P1-7 Maelstrom doesn't read as a boss | **Not re-checked** | none | the-eye not played. The same root cause shows in every boss (C8). |
| P1-8 Spitter lob has no arc | **Fixed** | `66-844-boss-t3.png` | The arc is drawn. |
| P2-1 Deploy copy promises unlit tiles | **Fixed** | `96-844-fresh-first-battle.png` | The deploy tiles are lit at once. |
| P2-2 No move ghost | **Still open** | `20-844-osric-move-preview.png` | |
| P2-3 Draft preview lacks a landing tile | **Partly fixed** | `45-844-b2-draft-preview.png`, `80-844-gale-draft-preview.png` | The arrow and readout are clear. The end tile is still not marked as a ghost. |
| P2-4 Occlusion | **Still open** | `66-844-boss-t3.png`, `67-844-gust-beetle-preview.png` | See C10. |
| P2-5 Boss targeted through its neighbours | **Not verified** | `70-844-bolt-dredger-preview.png` | Bolting the Dredger worked from a legal tile in line. I did not test a tap on the body itself. |
| P2-6 Compass words | **Still open** | `86-844-shellback-inspect.png` | "Hits the tile east of it." See C11. |
| P2-7 Ambient rain with no Rain card | **Partly fixed** | `93-844-stillpool-a.png` | Sparser on Calm and Frost, but still present. |
| P2-8 Glass pips lamp orange | **Fixed** | any battle shot | Rime blue. |
| P2-9 Title plain text | **Fixed** | `94-844-title-fresh.png` | The diorama backdrop is in. |
| P2-10 Portrait wastes half the screen | **Partly fixed** | `99-390x844-sel.png` | Now too big: the right corner is clipped (C15). There is still about 200 px of empty sky above the board. |
| P2-11 Board small at 1× | **Still open on desktop** | `100b-1280-daily-hover.png` | Fine at 844×390 and 667×375. At 1280×720 the board is about half the width. |
| P2-12 Chasm reads as board edge | **Still open** | `79-844-gale-t1.png` | Sea-wall gaps read only as missing tiles. |
| P2-13 Pacing | **Partly fixed** | timings below | The telegraph phase now has SKIP. The Drowned phase is unchanged at about 2–3 s, and boss turns take about 4 s. |

### P0

**None found.** Every "If you end now" forecast matched the resolved result, and `mismatches()` stayed empty in every hand-played turn:
- Sluice turns 1–5 and Weir, all turns.
- Mill-dam:
  - 1 house hit: glass 7→6, and Osric took 1 as forecast.
  - 2 houses hit: 6→4.
  - 2 houses hit: 4→2.
- Sea-wall turns 1–3.

The bosses' threats are all shown in some form (rings, dashed paths and bars), so none is hidden. C7 and C9 come close, though: the threat is there, but its size or effect is only in text.

### P1 (new or worsened)

Each P1 below maps to a confusion item above, which has the repro and fix.
- **P1-A. Tap-picking takes tiles away from the player (C1).**
  - Owner: input/controller.
  - This is the worst problem in the build: a new player can't move where they tap.
- **P1-B. Tapping an armed ability disarms it (C2).**
  - Owner: HUD/controller.
- **P1-C. No cue for acting without moving (C3).**
  - Owner: tutorial/HUD words.
- **P1-D. Fresh Start opens the region map before the tutorial (C4).**
  - Owner: run-flow.
- **P1-E. Stacked hits on one house show one ring (C7).**
  - Owner: board/fx intent.
  - This is close to a P0: the count is shown only in the readout.
- **P1-F. Bosses have no silhouette (C8).**
  - Owner: units2, in flight.
- **P1-G. Boss effects (dig, drag, flood and frost) show their path but not their result (C9).**
  - Owner: board3 and fx2, in flight.
- **P1-H. Tutorial cues advance on a timer, and the banner covers them (C6).**
  - Owner: tutorial.
- **P1-I. Two kinds of orange marks, with one explanation (C5).**
  - Owner: board/words.

### P2 (new)

- **C10–C20** above.
- **Default deploy packs all three wrights side by side and overlapping** (`54-844-boss-deploy.png`, `96-844-fresh-first-battle.png`), which makes C1 worse.
  - Fix: spread the default deploy across the lit tiles.
- **Difficulty curve:**
  - Weir (battle 2) had 3 Drowned and was trivial.
  - The Dredger then took the glass from 7 to 2 by hand.
  - This spike is where a first run dies.
  - Owner: content/regions.
- **Daily Squall uses the Millrace layout** (`100b-1280-daily-hover.png`), so "daily" feels like the tutorial again. This may be seed-dependent; worth checking.

### Pacing (by hand, 844×390)

| Segment | Time | Note |
|---|---|---|
| Begin intro | about 1.8 s | |
| End turn (two taps) to your next move | 2.1–2.7 s normal, about 4 s boss | Telegraph SKIP helps. |
| Battle (5 turns) | 5–8 min by hand | Sluice took about 7 min because of C1 and C2 mis-taps. |
| Boss battle | 6–8 min | The Dredger fell on turn 4, since killing the boss wins. |
| Region (3 battles plus result, record page and core) | 20–25 min | The record page and core screens add about 1 min. |
| Full run (about 10 battles plus the Bay) | 70–90 min | Too long for a sitting. Resume works, and "Saved. A good place to stop." on the region result is the right beat. |

**Where a player would quit:**
1. In the first minute, the first time a tile tap selects the wrong wright (C1), or Bolt seems to do nothing (C2).
2. Before the first battle, on a region map they can't read yet (C4).
3. On the Dredger, when the glass drains from 7 to 2 with no clear picture of why (C7 and C9).
4. Between regions, a little: the result, record and core screens are three taps of reading before the next fight.

### Scorecard

| Area | 1st | Now | One line |
|---|---|---|---|
| Legibility (preview = result) | 5 | 5 | No disagreement in any played turn, and the action-scoped readouts are excellent. Boss effects and stacked hits are shown only in words (C7, C9). |
| Phone | 3 | 2 | Targets are ≥ 44 px and the layouts fit. Tap-picking now steals move and aim taps too, and portrait clips the board. |
| Feel and pacing | 4 | 3 | Turns are quick and SKIP helps. The difficulty spikes from Weir to the Dredger, a run is 70–90 min, and fighting mis-taps adds minutes per battle. |
| Art | 2 | 3 | Moss land, the title diorama, spitter arcs and rime pips are in. Bosses are generic domes, weather is white stripes, and fog reads cold. |
| First-time clarity | 3 | 2 | The playtester is right: the region map comes before the tutorial, cues advance on a timer, the ability button toggles, there are two kinds of orange marks, and coordinates name nothing on the board. |
| Bugs | 4 | 4 | No console errors and no softlocks. Resume and Stillwater work. C1 is an input bug, scored under Phone. |
| Performance | 4 | 4 | No visible hitches in headed play at any viewport. Not measured. |

### Top 10: a first-time player's first 10 minutes

1. **Tile-first picking when anything is armed (C1).** Every move and aim tap must land where the finger is.
2. **Tapping an armed ability keeps it armed, with a visible "Aiming" state (C2).**
3. **On a fresh save, Start drops straight into Millrace (C4).** Show the region map after the tutorial.
4. **Cues advance on actions, not a timer, and the turn banner never covers them (C6).**
5. **The selection cue says "tap a lit tile to move, or Bolt to act from here" (C3).**
6. **Separate spawn marks from strike marks by shape, and fix the cue (C5).**
7. **"×2" badges on stacked hits, and dim averted rings during previews (C7, C13).**
8. **Land units2 boss models and the board3 result overlays** (water from the dig and flood, a drag ghost), so a boss reads at a glance (C8, C9).
9. **Plain words:** no "Row 4" or compass words, "Rewind turn" for Stillwater, and fix "Fog · 0 spawn marks" (C11, C16).
10. **Spread the default deploy and add the x-ray outline for occluded units (P2, C10).** This also removes half the C1 cases.

## Log

- Played the build at 631a9bf: Reedwater in full by hand, Gale sea-wall to turn 4, the Anchor and the Choir watched via `?scene=maps` (that dev scene is always bot-driven), the fresh-profile title → Millrace, and the Daily at 1280×720 with a mouse.
- Viewports: 844×390, 390×844, 667×375, 1280×720.
- No code changed.
- **Request (to the PM):** `?scene=maps` forces `bot: true`, so a critic can't hand-play the Anchor or the Choir without reaching them in a run. A `&hand=1` switch would help the next pass.
