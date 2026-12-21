# hud7 — Stormlit HUD skin (wave 7)

Owner: hud7 lane. Branch `ws/hud7`. Skin only: layout, sizes, tap targets and words unchanged.

## What changed
- One token file, `src/game/hud-tokens.ts`: storm-glass slates (`panelHi/panel/panelLo`), cool
  rim, bone text `#f3ecdc`, soft sea-grey `#b9cdca`, ONE lantern gold `#f7b538` (+ hi/lo, ink
  `#1d1407` for words on gold), threat `#ff5233`/`#a8301c`, hero identity colours. Exported as
  `HUD`, gradient/shadow strings (`GLASS_*`, `GOLD_*`) and `HUD_VARS` (the `--sc-*` custom
  properties) on `:root, .tc-overlay, .tc-panel.sw-panel-host, #app`.
- `ui/carnival.ts` `TOKENS = HUD_VARS`; buttons, cards, chips, coach strip (was cream, now
  glass), banner, inspect, panel host, ability row, End turn (gold; hurry state ember) restyled.
- Every hard-coded navy/yellow hex in title, run screens, how-to, intro card, weather flash,
  daily card, battle and no-WebGPU card now reads the tokens (`var(--sc-*)` or `HUD.*`).
- `game/look.ts`: STORMLIT's `css` is `HUD_VARS`; `RESTYLE.a` emptied (the glass is the default).
- No `backdrop-filter` (cost over the WebGPU canvas); the "glass" is translucent gradient +
  1 px cool inner rim + soft inner glow.
- `src/game/hud-tokens.test.ts`: bone/soft/gold/coach tones ≥ 4.5:1 on every glass ground incl.
  the lightest button top; ink ≥ 4.5:1 on every gold stop; bone on threat chip and hurry End turn.
- e2e colour asserts updated: no-WebGPU card `rgb(22, 38, 43)` (smoke, fallback), hearts
  `rgb(255, 82, 51)` (hud-bounds), more-contrast state bone `rgb(243, 236, 220)` (a11y).

## Shots
`node scripts/repro/hud7-shots.mjs <dir> [look] [regex]` → `docs/research/shots-vibe7/hud7/`
(`before/`, `after/` with `?look=a`, `after-default/` with no look), 21 screens × 390×844,
360×780, 844×390.

## Gaps
- Shot script's intro-card (04) and hero/aim (06/07) steps don't reliably open those states
  (seed shows no intro; chip click doesn't select); covered instead by 10-hud-preview.
- Confetti colours untouched (render/floaters, flow.ts) — festive, reads fine on the new sky.
