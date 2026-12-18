# world: the 3D look (D-032)

Branch `ws/world`, port 5494. Read `../vision-casual.md` (Look), `_casual.md` and `../research/casual-visual.md`.

## Do

1. **Bright twilight toy-diorama palette:**
   - saturated grass, warm block sides, red roofs on the houses
   - water with sparkle
   
   Update `src/game/palette.ts`; rewrite `palette.test.ts` to the new law (D-032: actors brighter and more saturated than scenery; heroes and Drowned never share a hue).
2. **A gradient sky or backdrop instead of the black void** (a soft, cheap background, plus distant cloud shapes if cheap).
3. **The board fills the portrait screen.** Shrink the empty space above and below in the 390×844 portrait framing. Keep D-030c's rules: no camera motion on pick, 44 px targets. Tiles should be bigger, not smaller.
4. **Hero colours on the meshes:** Wren yellow `#ffcf33`, Osric mint `#38d39f`, Hesper ice `#5ab8ff`, with a coloured ring at the base. The Drowned stay murky teal and violet with clear silhouettes.
5. **Lighting:** warm key and cool fill. Houses glow warm. Respect the 60 fps budget and avoid per-frame allocations.
6. Leave `playback.ts`, `health.ts` and `overlays*` alone (other lanes own them).

## Log

### 2026-12-18: Storm Carnival board (D-032)

- **Palette.** Hero colours are now `#ffcf33`, `#38d39f` and `#5ab8ff`. The new keys are skyTop/skyBottom, sea, grass/grassAlt, earth/earthDark, water, ice, wall, roof, stone, drowned/drownedViolet, friendly, threat, gold, heal, panel and ink. Two new exports: `SCENERY` and `DROWNED_PALETTE`. I kept every old key and value, because other lanes read them. `palette.test.ts` now encodes the D-032 law:
  - heroes are brighter and more saturated than scenery
  - heroes differ from each other by at least 60° of hue
  - heroes and the Drowned differ by at least 20° of hue and ΔE 30
  - roof, wall and water stand apart from the grass
  - CVD floors are kept, with tritan osric/hesper at 13.4 against a floor of 12
- **Board.** Grass tops are a checker, the block sides are warm earth, and the houses are cream with red roofs. Water and ice come from the palette. `render/colors.ts` SUPPORT now reads from the palette. Title art reads `HEX.sideRight`, so its colour changes too.
- **Backdrop.** One vertex-coloured plane, built once per board size, replaces the black sea and the fog sheet. It runs from indigo to blue in a twilight gradient, with a bright lagoon round the island and 18 twinkling sparkles. There are no per-frame allocations.
- **Light.** The key is warm (`#ffe2b8`) and the fill cool (`#9db4ff`). Bloom and the soft indigo vignette stay; saturation is 1.12.
- **Heroes.** The garments now carry each hero's colour: Wren's mustard is yellow, Osric's cloth is mint, Hesper's cloak is ice blue. Skin, canvas and fur are warmer. The identity disc grows from 0.30 to 0.33, with a white inner ring and an outline rim. A disc of 0.38 broke the "Osric widest" silhouette test, so I kept 0.33. The Drowned are unchanged: dark teal with eye glow.
- **Framing.** `PORTRAIT_PITCH_MAX` goes from 62° to 68°. No camera moves on pick. Tiles are 55.7 px across, and the board's height at 390×844 grows from 344 to 362 px.
- **Gap / request.** In a 45° diamond view the portrait width is the binding limit, so the board can't fill the height. Filling it would need a different yaw, but overlays and occlusion assume 45° (help owns those). Corner cropping would break the 44 px targets. The empty space below the board belongs to skin's HUD: a taller bottom HUD will shrink the free rect, and the board will follow it. Clouds were not done.
- **Not touched:** `playback.ts`, `health.ts`, `overlays*`, CSS classes and `data-*` hooks.
- **Gate:** `pnpm check` (971/971) and `pnpm build` pass. In headless Chromium, portrait and landscape both run at p50 16.7 ms.
