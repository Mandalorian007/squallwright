# render-spike (wave 0) · Branch: ws/render-spike · Base: main · Port: 5402
Owns: `spikes/diorama/**`, a standalone package with its own `package.json`. Run `pnpm install` inside it, and don't add it to a workspace. Also owns `docs/research/render-spike.md`.
Everything else goes under Requests. This is throwaway proof code, but the findings and the best snippets will seed wave 1.
Decisions: D-005 (provisional; your job is to confirm or overturn it).

**Why:** the design wants "a diorama, not a map: isometric stone blocks with thick sides. Water sits lower than land", "every board is a small island of wet slate blocks sitting on a black sea, lit only by house lamps and lightning", and "three lights only". The engine research found that `Weather` and `Lightning` need a depth/3D camera, while `createTileLayer` iso painter mode is 2D.

**Goal:** answer, with screenshots and numbers, how Stormwright's board should be drawn on Thunderclap, so that it looks like the design and holds 60 fps on a phone-sized viewport.

**Items**
1. Build the 3D orthographic isometric approach, using `demos/arpg/` and Graveward's renderer as references:
   - an 8×8 island of extruded slate blocks with thick sides, water set lower, a chasm and a few houses with lamp point lights;
   - a black sea around it, using the palette hexes in `docs/design.md`;
   - three or four placeholder unit silhouettes (a wright and a Drowned with glowing eyes);
   - the engine's `Weather` rain and a `Lightning` bolt arcing between two tiles;
   - bloom, held to the three-lights rule.
2. Build tile picking for that camera (tap → tile, with elevation), and prove it with hover highlights.
3. Check the hold-to-see-through occlusion need (units behind houses): how would it work here?
4. Briefly try the 2D alternative: `createTileLayer` iso painter, as in `demos/tactics`, with hand-made rain and lightning. Go just far enough to compare the look and the cost honestly.
5. Measure frame times in a headed Chromium window (`--enable-unsafe-webgpu --use-angle=metal`), with rain and lightning running, at 1280×720 and 667×375. Use the engine's frame stats if it has them, otherwise rAF deltas. Report p50, p95 and the worst frame.
6. Write `docs/research/render-spike.md`:
   - a recommendation (confirm or overturn D-005), with reasons;
   - the screenshots, committed under `docs/research/render-spike/` as PNGs. This is the one allowed exception to "no image files", because they're evidence, not game art; keep each under 300 KB;
   - the frame numbers;
   - the camera, picking and lighting recipe as code snippets;
   - engine gotchas hit;
   - a proposed module split for wave 1's `render/` and `fx/` lanes.

**Done when:** the doc and screenshots are committed, the spike runs with `pnpm dev` inside `spikes/diorama`, servers are stopped by PID, and nothing is left uncommitted.

**Hand back** in the `## Log` below, plus a reply: branch, hash, the recommendation in 3 lines, the frame numbers, and the risks.

## Log
