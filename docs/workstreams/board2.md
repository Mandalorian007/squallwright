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
