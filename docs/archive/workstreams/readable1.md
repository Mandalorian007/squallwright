# readable1: no stacked wrights, preview tags on the target, Drowned you can see

This lane fixes three problems the launch critic found:

1. The default deploy stacked Wren and Osric, so Osric was all but invisible. The selection ring also seemed to land on the wrong wright.
2. Preview glyphs floated onto the wrong unit. Draft's kill skull showed over Hesper, and Bolt's "−2" sat over Osric.
3. Dark Drowned nearly vanished on dark water in portrait.

## Log

### What landed

**Deploys never stack two wrights**
- I reordered `deploy` in 10 maps under `src/content/data/maps/`: needles, windbreak, millrace, reedbeds, sluice, the-cut, floodmeadow, ice-road, lantern-mere and still-pool.
  - The first three tiles, which become the default deploy, now stand side by side on screen.
  - On sluice (battle 1), Wren at (0,6) and Osric at (1,7) shared a screen column, and the occlusion pass ghosted Osric to alpha 0.5. That was the "invisible Osric".
- `src/render/stack.ts` is new. It shares the occlusion rect math, with a 0.3 × 1.15 wright box at pitches 30°, 37.5° and 45°.
- `src/render/stack.test.ts` checks that no map's first three deploy tiles have a pairwise cover of `STACK_COVER` or more.
- `src/content/regions.test.ts`: `WINNING_SEED` changes from route-3 to route-1, following the file's own procedure. The new deploy order made route-3 lose.
- `src/render/occlusion.ts`: idle wrights now ghost each other only when they share a screen column (`SAME_COLUMN` = √½ / 2 in screen u). Neighbours standing side by side used to ghost the front one over a robe-edge overlap. Tested in `occlusion.test.ts`.

**Preview loss rides on the target's own HP plate** (`src/render/health.ts`)
- Each plate gets a tag row (`.sw-hp__top`) above it:
  - "−N" for a loss.
  - A pixel skull (a CSS mask) for a kill.
  - The picked wright's name, in that wright's identity colour.
- The tag lives inside the plate's DOM, so it sits wherever the plate's caret points (at the head). It is drawn over every unit, and plate step-aside layout includes it (`TOP_H`).
- Every wright plate now has a 2 px stripe in its identity colour.
- The old world-space glyphs are gone:
  - Removed from `overlays.ts`: `glyph()`, `number()` and `fitGlyphAt()`.
  - Deleted `src/render/glyph-fit.ts` and its test.
  - Removed the glyph wiring in `src/render/index.ts`.
- `overlays.ts`: every unit a preview hurts or kills gets a ring at its own feet, drawn over every model.
  - The ring uses the `markTop` material and is matte.
  - Signal colour on a wright, harm colour on a Drowned.
  - The hurt set is exposed as `overlays.hurt`.
- `render.select(sel)` sets `health.picked`, which puts the name tag on the picked wright.

**Ring↔card mapping**
- The chain is: card → `selectUnit(id)` → `sel.unit` → `render.select` → ring at `model.byId(sel.unit)`. I found no mismatch in code. The "wrong ring" was the stacking ambiguity: the ring was under a ghosted Osric, and Wren read as the owner. It now has a test: for every wright in every situation, `overlays.test.ts` checks that one selection ring stands on exactly that wright's tile.

**Drowned keyline** (`src/render/units/xray.ts`, `src/render/units/index.ts`)
- The x-ray pipeline runs in a second mode, `'keyline'`. It draws the x-ray's screen-space grown rim, 1.5 px, around every standing non-wright unit that is in the open.
- The depth test is `less` against the unit's box, so the keyline never draws through a house in front.
- The fill only cuts the mask. It writes no colour and no emissive.
- The tone is `KEYLINE_HEX = '#8f8a76'`, a dim bone pulled toward the outline. It is a matte edge and not a light. This follows design.md's "three lights only": signal is reserved for intent, so I didn't use it.
- Cost: four draws per Drowned kind on the board.

### How to see it (dev server, `NODE_ENV=development`)
- `?scene=battle&seed=1`: battle 1 (sluice). Wren, Hesper and Osric stand side by side. Tap the Osric card to see the OSRIC tag and his ring.
- `?scene=battle&situation=2`: pick Wren, Bolt, then tap B1. You get:
  - Skulls on the three beetle plates.
  - "−2" on Hesper's plate.
  - Rings at each target's feet.
- Screenshots in `docs/design/screens/local/readable1/` (gitignored, local only), all at 390×844 and 844×390:
  - `before-deploy-*`
  - `after-deploy-*`
  - `after-pick-*`
  - `after-bolt-*`

### Contracts
- `src/render/stack.ts`:
  - `export const STACK_COVER = 0.25`
  - `export function wrightCover(a: Coord, b: Coord): number`
  - `export function wrightsStack(a: Coord, b: Coord): boolean`
- `src/render/health.ts`:
  - `export function plateTag(side: 'wright' | 'drowned', id: string, lose: number, kill: boolean, picked: boolean): { name: string | null; loss: 'kill' | \`-${number}\` | null }`
  - `HealthPips.picked: UnitId | null`
  - Plates carry `data-loss="kill" | "-N"`. `data-kill` is kept.
- `src/render/overlays.ts`: `readonly hurt: Set<string>`, filled by `setPreview`.
- `src/render/units/xray.ts`:
  - `export type XrayMode = 'xray' | 'keyline'`
  - `createXray(renderer, kinds, capacity, mode = 'xray')`
  - `export const KEYLINE_HEX`
  - `export function keylineTone()`
  - `export function xrayWgsl(rimPx: number): string`

### Verified vs assumed
- **Verified:**
  - `pnpm check`: 91 files, 933 tests pass.
  - `pnpm build`: passes.
  - `tests/e2e/glyph9.spec.ts`: 3 of 3 pass. Its layout guard caught the tag row overhanging the plate; the tag text is now CSS `content: attr(data-t)`.
  - Screenshots at both sizes: no stacking on battle 1, the name tag, tags on the right plates and the keyline on beetles.
  - Live probe on battle 1: `unitFade` is 0 for all three wrights.
- **Assumed:**
  - The keyline reads well on every region's water. I checked sluice and situation 2 only.
  - Maps outside the reordered ten keep covers of 0.13 or less, which is the best their tiles allow. The test enforces that they stay below 0.25.

### Proposed decisions
- Preview loss and kill marks are HUD (on the plate), not world glyphs.
- The Drowned get a matte dim-bone keyline in the open. No new light is added.

### Open issues
- **Placement UI:** a player can still place a wright straight behind another by hand. When that happens, the front one ghosts by design and the name tag identifies the picked one. I did not dim stacking deploy tiles. `wrightsStack` is ready for that if wanted.
- **Same-column plates:** when a target stands directly in front of another unit in the same screen column (situation 2, landscape: Hesper in front of B1), the target's plate sits over the unit behind. The caret and the feet ring disambiguate it.
- **Dead meshes:** the old glyph meshes (`minus`, `minusEdges`, `skull`, `skullEdge` in `src/render/assets.ts`) are no longer drawn but are still built. They are a cleanup candidate.
- **Real hub reached from dev pages:** `src/stormwatch/config.ts` hard-codes the staging hub. Any dev page, my screenshot scripts included until I added a route block, sends CORS preflights to it. Only preflights went out, and nothing was written, but e2e and helper scripts should block non-local hosts.

### Requests
- PM: please decide whether to dim stacking deploy tiles (placement UI), as a follow-up.
