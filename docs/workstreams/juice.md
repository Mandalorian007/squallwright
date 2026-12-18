# juice: feedback and celebration (D-032)

Branch `ws/juice`, port 5495. Read `../vision-casual.md` (Add: Juice), `_casual.md` and `../research/casual-visual.md` (the feedback list).

## Do

1. **Floating damage numbers** on hits (`-2`). Use a new `src/render/floaters.ts` pinned via the camera like `health.ts` (DOM, pooled, no per-frame allocations).
2. **Callouts:**
   - "SUNK!" on a kill
   - "COMBO!" when one action kills 2 or more, or an enemy hits an enemy
   - "SAVED!" over a house a Drowned aimed at that ends up unhurt at resolution
   - "BUMP!" on collisions
3. **Hit-stop** (about 60 ms) and a small screen shake on kills; flash on hit. Use the existing playback tracks.
4. **Turn ribbon** sweeping across: "Your turn", then "The Drowned move".
5. **Selection hop** when a wright is picked; a soft idle bob.
6. **Victory:** stars and confetti burst (fx particles). **Loss:** a gentle rain-out, never harsh.
7. **Audio stings** for kill, saved, win and star (procedural, in `src/audio/**`, short).
8. **Respect `prefers-reduced-motion`:** keep the numbers, drop the shake and confetti.

Expose small functions (for example `celebrate(stars)` and `ribbon(text)`) so skin and flow can call them; document them in the Log.

## Log
