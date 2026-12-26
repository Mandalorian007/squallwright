# look7: Stormlit is the look, and the weather is in the air

Lane of wave 7 (`_vibe7.md`). PM picked artdir7's look a) "Stormlit" as the one look.

## What changed
- `src/game/look.ts` holds only Stormlit and `LOOK` is always it. The `?look=` switch and looks b/c (and
  their bundle weight) are gone. Render, terrain and title read `LOOK` without null fallbacks; the old
  D-032 post/light constants and the old flat sea paint are deleted.
- artdir7's dim-phone fix: lower sea lifted (`sea #22606c → #276c79`, `deep #1d4f5c → #235c6a`),
  vignette 0.32 → 0.27 (~15%). The sky's warm horizon glow was muddying the clouds brown; horizon
  cooled (`#6f9696`), glow 0.22 → 0.14, cloud contrast up.
- Grass deeper and wetter (`#2f7d5c → #26705c`, alt `#246a55`): under the warm key it was reading as
  toy green. Heroes, threat diamonds and gold targets remain the most saturated things on screen.
- `lamp` keeps the base `#ffc56b` (Stormlit's `#ffb347` failed the signal/lamp deuteranopia floors in
  `palette.test.ts`). `deepSea` keeps the base `#0c1819` so index.html / manifest theme colour hold.
- **Weather in the air** (`src/fx/storm.ts`, `layersFor(kind)`): each Almanac card has its own layers in
  the one engine `Weather` drawable (one instanced indirect draw, pooled, board-only volume):
  Rain slanted streaks + splash rings; Wind (gust) fast flat wind lines along the push + torn leaves +
  thin rain; Frost slow snow + a few sleet streaks; Squall the heaviest rain, splashes, debris, a little
  mist, sheet lightning every ~3.6 s at 0.3–0.5 (through the sky-flash governor, so it lights the
  board and never doubles a strike's flash); Fog and Calm a low drifting mist (Calm has no lightning).
  Reduced motion: nothing falls (the storm sky stays as a still tint); sheet lightning was already
  scaled to 0.6 by fx/index.
- Fallback card gradient top `#2f3e66 → #24393f` (game/boot/screens.ts) to match the slate panel.
- Tests: `src/fx/storm.test.ts` (new); `palette.test.ts` hero colours to Stormlit; e2e card colour
  `rgb(22, 38, 43)` (smoke, fallback), hearts `rgb(255, 82, 51)` (hud-bounds).

## Not mine / handed on
- The HUD CSS that look.ts injects (`--sc-*` tokens + RESTYLE, kept last in head by a MutationObserver)
  is still there so the HUD matches the board today. hud7 owns the HUD restyle: fold or delete
  `lookCss()`/`installLookCss()` when carnival.ts carries the Stormlit tokens, or your rules will lose
  to this sheet.
- "Faint frost on tile edges" under Frost not done (terrain would need the card); snow only.
- Calm card not shot: no seed scanned (11 maps × ~6 seeds) opens on Calm; its layer is covered by the
  unit test and matches Fog's mist.

## Frame time (headed Chromium, Apple GPU, 390×844 dpr 2, 5 s rAF after 2.5 s settle)
before (main, old weather) vs after: p50 16.7 ms on every weather both ways (vsync-locked 60 fps);
p95 before rain 21.4 / squall 18.4 / gust 32.5 / frost 18.6 / fog 18.4, after (two runs)
rain 20.1–20.9 / squall 18.6–20.7 / gust 18.3–18.6 / frost 18.5–18.6 / fog 18.0–18.6. No regression
measurable; no new draws or passes.

## Shots
`docs/research/shots-vibe7/look7/`: `{title,rain,gust,frost,squall,fog,boss}-{390x844,360x780,844x390}.jpg`,
`before-*-390x844.jpg` for comparison. Scripts: `scripts/repro/look7-{shots,scan,perf}.mjs`.

## Gate (after `git merge main` at 9eeba19)
`pnpm check` and `pnpm build` were green. Full `GATE_SERIAL=1 pnpm gate`: e2e 240 passed, 10 failed. One was mine: a11y
contrast expected white `--sc-text`, but Stormlit's is `#f6f1e4`. The spec is fixed. The other 9 (hud5, input2, runwire,
music boss theme) failed with `ERR_CONNECTION_REFUSED`, "execution context destroyed", or `__sw` undefined, all
dev-server load flakes. On a serial rerun of a11y + hud5 + input2 + runwire + music: 40/40 passed.
