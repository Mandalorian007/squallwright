# Workstream: board2 (the board's known gaps)

**Branch** `ws/board2`, cut from main at 841774c. **Dev port** 5429. Follow `_common.md`.

**Read first:** `board.md`, DECISIONS D-021 and D-023, `src/game/view.ts`, `src/render/**`,
`docs/design.md`, `docs/research/engine.md`.

## Goal: close the board's known gaps
1. **`highlight(tiles | null, unit | null)` (D-023).** Draw a charge outline on the given
   tiles and unit for tutorial cues. Add it to view.ts `RenderLayer` as optional (`highlight?`;
   this edit is approved) and implement it in `createRender`.
2. **Deploy tiles.** Mark the lit tiles with a pale charge outline or a gentle pulse, without
   breaking the three-lights law.
3. **Big units.** The Maelstrom and any size-2 unit render across the full footprint with a
   boss silhouette. Check the-eye, blowhole and still-pool via `?scene=maps&map=<id>`.
4. **House windows.** Dim a house's windows when a preview hits it.
5. **Banner clearance.** The TELEGRAPH and "Drowned act" banners cover the board's north
   corner. Prefer a camera safe-rect inset; otherwise write a precise request to the hud lane.
6. **Portrait.** Tiles were 21 px tall at 390×844. Evaluate keeping the 1.5× select zoom or a
   better portrait framing, and justify it with screenshots.
7. **GPU cost.** Bring GPU p50 at phone viewports toward 2.1 ms with cheap wins (DPR cap, AO
   setting). Measure before and after.

**Owns:** `src/render/**` (units included), `src/scenes/dev/fx.ts`, `src/scenes/dev/board*`,
`view.ts` (the `highlight?` addition only), `tests/e2e/board*`, this doc. hud2 edits `src/ui`
concurrently; an integrate lane edits `src/scenes/battle.ts` and calls `render.highlight?.(...)`.

**Verify:** headed screenshots at 844×390, 667×375, 390×844 and 1280×720, read cold.
**Gate:** `pnpm check`, `pnpm build`, and the battle and board e2e under the lock. Commit on
`ws/board2` only.

## Log

### 2026-12-15: all seven items landed

**What landed**
- **Cue (`highlight`)**: `src/render/overlays.ts` `cue()`, drawn last. Each cue tile gets a
  pale charge fill, a charge frame and charge brackets that breathe outward. The unit gets a
  frame on its footprint plus brackets at 1.18–1.26× so they show past the model's feet.
  Emissive pulses between `GLOW.chargeSoft` and `GLOW.charge` (5 rad/s). It survives sync and
  play; `highlight(null, null)` clears it. Charge is the focus light, so the law holds.
- **Deploy marks**: `overlays.deploy()`, drawn first. During `phase: 'deploy'` each
  `battle.deploy` tile gets a faint charge fill and a pale charge frame breathing at 2.2 rad/s.
  The marks dim to 55% under a placed wright and clear on the `step` event that leaves deploy
  (`model.ts`, `playback.ts`).
- **Big units** (`src/render/units/drowned.ts`, `kinds.ts`, `index.ts`):
  - The Maelstrom was rebuilt to fill its 2×2: a whirl tide skirt (r 0.94) with foam, a
    collar, and a crown of six bone ribs that open on windup and clench on release.
  - New model kind `engine` (`ModelKind = UnitKind | 'engine'`, `BIG_KINDS`): the Maelstrom's
    phase 2 as a machine, with an iron drum, buttress fins, a turning brass gear ring, a copper
    core with an eye, and three copper pylons with eye-glow tips.
  - `bossPhase` swaps the model in place (syncModels re-adds a unit when its kind changes).
  - Footprint centring uses the unit size.
  - Tests: maelstrom 2156 tris / 7 groups; engine 2660 / 10. A new kinds test requires
    bosses to be wider than 1.8 and taller than any small Drowned.
- **House windows** (`terrain.ts`): windows a preview would put out (`previewHits`, fed from
  `showPreview`'s houses) tint most of the way to dark and blink faintly (7 rad/s). The
  house's lamp light drops with them. No per-frame allocation (scratch Float32Array).
- **Banner clearance** (`camera.ts`, `index.ts`): the camera takes a `topBand`: free-rect
  top + margin (6 phone, 12 desktop/tablet) + `BANNER_H` 66 + 4. The fit keeps the land's
  north tip below it, shrinking the zoom only as much as needed and spending spare height
  below. At 844×390 the north tip moved from about 92 to about 105 CSS px, clear of the
  banner's bottom (about 100). The cost is about 5% tile width there (62 to 59 px).
- **Portrait** (`camera.ts`): pitch eases from 30° to 45° as the fit rect goes from 1.05 to
  1.5 times taller than wide, with a 3% side margin. At 390×844 the tile goes from 42×21 to
  about 46×32 px, and the whole board stays visible. Kept: the 1.5× select zoom (proposal 1)
  stacks on this for precise taps. Screens: `390x844-deploy.png`, `e2e-390x844-*.png`.
- **GPU** (`index.ts` `budget()`): on every form factor but desktop, the scene renders at
  1.5 device px per CSS px (`renderer.setResolution({ scale: 1.5 / min(2, dpr) })`) and AO
  takes 6 samples (default 12). This changes on resize only and is restored on dispose. It
  was A/B'd live in one page (`__board.quality`, `__board.resolution`); GPU p50 in ms
  (headed, Metal, same session):

  | viewport | before | AO 6 | DPR 1.5 | both (shipped) |
  |---|---|---|---|---|
  | 844×390 @2 | 3.29 | 3.15 | 2.15 | 2.06 |
  | 667×375 @2 | 2.60 | 2.49 | 1.71 | 1.65 |
  | 390×844 @2 | 3.27 | 3.13 | 2.09 | 2.01 |
  | 1280×720 @1 | 2.43 | 2.33 | 1.59 (not shipped) | — |

  This session's baseline ran about 0.5 ms above board.md's numbers (machine load), so
  compare within a row. All four viewports hit 2.1 ms or under at phone DPR. Also tried
  `compositeAtScene` plus 6 bloom levels: only 0.04 ms more, not shipped.

**How to see it**
- `?scene=board&clean&fixture` has the `deploy` and `cue` buttons. `__board.deploy()`,
  `__board.cue(true)`, `__board.preview(true)` (windows), `__board.play('bossPhase')` (engine).
- Perf probes: `__board.probe.start()` / `.stop()`, `__board.quality({...})`,
  `__board.resolution(s)`, `__board.scale()`.
- `?scene=maps&map=the-eye|blowhole|still-pool` shows the Maelstrom in play.

**Contracts exposed**
- `RenderLayer.highlight?(tiles: readonly { x: number; y: number }[] | null, unit: UnitId | null): void`
  (view.ts). It is required on `BoardView`.
- `MODEL_KINDS`, `BIG_KINDS`, `type ModelKind` from `src/render/units`.

**Verified**
- Headed screenshots, read cold: cue (844×390 zoomed; e2e at all four), deploy (844, 390),
  engine, Maelstrom on the-eye and blowhole maps with the WEATHER/ALMANAC banners clear of the
  north corner, windows dimming under a preview, and the scene at 1.5 DPR (no visible
  softening at phone density).
- GPU table above.
- Gate: `pnpm check` (499 unit tests), `pnpm build`, and the battle plus board e2e (22 passed).

**Assumed / not verified**
- still-pool was shot but not read. The engine was seen in the fixture only, not after a real
  phase-2 fight.
- Banner height is hard-coded (`BANNER_H = 66`) from hud.ts's current CSS. If hud2 changes
  the banner, the band drifts.
- The tablet form factor gets the phone budget. No tablet viewport was measured.

**Proposed decisions**
- The board renders at 1.5 device px per CSS px on phones and tablets (6 AO samples). Desktop
  stays at full resolution.
- Portrait framing: pitch 45° in tall rects (eased from 30°) instead of zoom alone.

**Open issues**
- Desktop 1280×720 sits at about 2.4 ms in this session (no budget there by choice).
- `kinds.test.ts` caps parts at 12 groups; the engine uses 10.

**Requests**
- **hud lane:** expose the step banner's bottom edge (e.g. `ui.layout.bannerRect` or a
  `bannerBottom` number) so the camera band stops hard-coding `BANNER_H = 66` in
  `src/render/index.ts`.
- **units dev scene owner (`src/scenes/dev/units.ts`):** add `engine` to the gallery (iterate
  `MODEL_KINDS` instead of `UNIT_KINDS`).
- **PM:** `src/game/engine.ts` still says `maxDpr: 2` for the shell. The board's budget sits
  on top of that through `renderer.setResolution`, so no shell change is needed, but note it
  in D-021's perf line if you keep it.

### 2026-12-15 (later): critic and a11y follow-ups

Main merged at fef6b93, then again at 1530674. All shots below are 844×390 touch at DPR 2 on the dev server, headed WebGPU.

**Landed**
- **Root cause of the "glowing white X" (critic P1-4).** `transformGeometry` takes a row-major 3×4 matrix, with the translation in the 4th column. `assets.ts` wrote `bar`, `stroke`, `flat`, the ring and the peak column-major, so:
  - every frame and bracket bar collapsed onto the tile centre and drew as a "+" (an X on screen);
  - burst and hatch strokes stacked at the centre;
  - mountains sat half under the board.
  All are now row-major. Frames, brackets, hatch, rings and mountains draw as designed. `units/build.ts` already used the right format.
- **Legal tiles (P1-4).**
  - Reach tiles are an unlit whitewash frame and tint.
  - Ability targets are an unlit charge tint with a small bone diamond.
  - Deploy tiles are an unlit tint with a bone frame.
  - Only the hovered legal tile glows (charge brackets).
  - Shot: reach tiles now show as square outlines.
- **Land reads as moss (P1-3).** `T.dry` and `T.dryEdge` are pre-warmed constants against the blue-green moon and ambient.
  - Sampled ground: #556e4e, #4f694a and #48674c, against moss #56704f (was #004335).
  - Water stays #001128 to #00252e, so land and water separate.
  - Wet ground samples about #2c3d1e, well apart from moss. That covers R3's optional "darken wet".
- **Taps pick the tapped tile's unit (P1-1).** In `index.ts pick()`, a ray that lands on a tile's top with a visible unit on it returns that unit before any other column is considered.
  - Verified on the real path (`?scene=battle`, Millrace deploy): Osric moved to (3,6), then a tap on Wren's (2,5) selects Wren.
  - With the new block disabled, the same tap selects nothing.
  - Taps on (3,5) and (4,5), and 8–10 px above tile centres, also select the right wright.
- **Select zoom stays inside the HUD-free rect (P1-5, camera half).**
  - `BoardCamera.focusCap()`: on each axis the HUD hems in (side rails in landscape, strips in portrait), the auto-focus zoom stops where the board's box still fits.
  - `clampPan` keeps a board that fits inside the rect.
  - Pinch can still zoom past the cap.
  - At 844×390 the selected board spans CSS x ≈ 222–690, inside the rails. Portrait still zooms 1.5× (no HUD at the sides).
  - The banner half of P1-5 was the camera `topBand` from the first log.
- **Lob arc (P1-8).** A dashed signal parabola from the spitter to the target tile: 3-dot dashes, 5-dot period, creeping toward the target. The apex is lowered so the fall reads past a roof. It ends on the tile's dashed frame. Shots: s5 and s6.
- **a11y R1.**
  1. A threatened house gets a signal target over its roof: a ring of radius 0.25 with four ticks, upright and turned to the camera's yaw, with a darker outline-colour edge behind it.
  2. The signal fill under a house is dropped; the frame stays.
  3. Intent frames are dashed (`assets.dashFrame`: dash 1/6, gap 1/12, open corners).
  4. Spawn rings have a centre diamond.
  5. Chain previews are a zigzag (`assets.zigzag`, 8 legs, amplitude 0.045, about 3 px).
- **a11y R4.** Under `prefersReducedMotion()` (subscribed with `onReducedMotion`), the camera snaps to its goals (`cam.snap`) and house shake is 0 (`terrain.motion`). The hit flash stays.
- **Perf.**
  - The units `render` and `update` loops use indexed loops in place of `for…of`.
  - Heap sampling (256 B interval, s6, 4 s): units `render` went from 5.3 to under 0.8 KB a frame, and `step` is 1.9 KB.
  - Units total is about 2.7 KB a frame (perf lane measured 14–20 KB). Battle total is 30.1 → 25.2 KB a frame.

**Not done**
- Critic P1-6 (a cutaway or fade for units behind houses and wrights).
- R3's ripple alpha: the ripples are fx2's (`src/fx/overlays.ts`).

**Requests**
- **fx2:**
  - Wet ripple alpha ≥ 35% or size ≥ 40% of the tile (a11y R3).
  - `Math.hypot` in `src/fx/draw.ts:92,95`, `arcs.ts:74` and `particles.ts:210` runs per frame. It is about 2.8 KB a frame of the battle's allocations; `Math.sqrt(dx*dx + …)` does not allocate.
- **a11y:** re-run `cvd-battle-s3.png`. The threatened houses now carry the target glyph.
