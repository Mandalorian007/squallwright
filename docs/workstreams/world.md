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
