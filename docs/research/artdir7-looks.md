# artdir7: three switchable looks

The owner said the colour vibe felt off. This lane builds three complete looks behind a dev-only URL param so they can be compared side by side on a phone:

```
?look=a   Stormlit
?look=b   Painted squall
?look=c   Sunbreak
(none)    today's look, unchanged
```

The param is read only when `import.meta.env.DEV` is true and `location` exists. In production and in tests `LOOK` is `null`, and every consumer falls back to today's constants. The 1073 unit tests pass unchanged.

## How it works

`src/game/look.ts` holds one `Look` record per look. Each record has these fields:

- `palette`: overrides merged into `PALETTE` at module load. That covers hero colours, threat, gold, grass, earth, water and roof. Because `PALETTE` feeds the renderer tints, the `--sw-*` CSS variables and the title CSS, one override reaches all of them.
- `light`: the ambient and key colour and their strengths, used by both the battle renderer and the title diorama.
- `sky` (`SkyPaint`): a painted backdrop on the existing sea-plane mesh. It has a sky gradient, two fbm cloud bands with lit edges, a sun or lantern glow, a sea with horizon reflection and swell, and a shallow lagoon near the island. It is still one draw: the look path uses 150 segments where today uses 45, and it is emissive so ACES does not crush it.
- `tint`: the lighting drive for each tile material (side, dry, wet, water, rock, wall, roof).
- `post`: bloom, vignette and the colour grade (exposure, saturation, contrast, lift, gamma, gain).
- `scrim`: the title-art scrim colours.
- `css`: a full `--sc-*` HUD token set, plus per-look restyles for the run/upgrade screen, the turn counter and the hero chips. It is injected as `<style id="sw-look-style">` and kept last in `<head>`.

**Promoting a look to default:** copy its `palette` into `BASE_PALETTE`, its `light`/`post` into `render/index.ts`, its `tint` into `terrain.ts`'s `K`, and its `css` tokens into `ui/carnival.ts`. Then make the sky path the default and delete `look.ts`. This is roughly an hour of work plus re-baselining any visual tests.

## Shots

All shots are in `docs/research/shots-vibe7/artdir7/`, at 390×844 unless noted. `{L}` is `cur`, `a`, `b` or `c`.

| file | what |
|---|---|
| `{L}-1-title.jpg` | title screen |
| `{L}-2-battle.jpg` | battle 1, turn 1, idle (`seed=11`) |
| `{L}-3-targets.jpg` | Wren picked, Bolt targets lit |
| `{L}-4-boss.jpg` | mill-dam boss |
| `{L}-5-upgrade.jpg` | run upgrade pick |
| `{L}-6-landscape.jpg` | battle at 844×390 |

## a) Stormlit

A teal and slate storm sky with dark cloud bands and a warm lantern glow low on the horizon. The sea is deep teal. The grass is wet, deep green, the cliff sides are slate, and the roofs are brick red. The key light is warm (#ffbe7a) against a cool teal ambient. The HUD is dark storm-glass panels with one gold accent (END TURN and the selected chip). Threat is #ff5233, the hero colours are boosted, and on the upgrade screen the cards are glass on a teal gradient.

**Pros for a casual phone player**
- It reads as "a storm" straight away, which the current flat navy does not. The theme sells itself.
- The heroes, the threat diamonds and the gold targets are by far the most saturated things on screen, so the eye goes where it should. The yellow target tiles pop hardest in this look.
- The dark HUD sits back and does not compete with the board. Text is light-on-dark, well above 4.5:1.
- The houses glow warm against the cool scene, so "keep the houses dry" reads emotionally.

**Cons**
- It is the darkest of the three. On a dim phone at low brightness the lower sea goes very dark, and the board's earth sides are close to the background.
- The deep greens are less "toy-like" than today, so it drifts slightly back toward the moodier pre-casual style.

## b) Painted squall

A violet-to-amber sunset storm with lavender clouds lit peach and a big amber glow. The grass is warm olive, the earth edges are orange, and the light is golden. The HUD is cream parchment with ink text, hero-coloured left borders on the chips, and parchment upgrade cards on a violet-amber gradient. The turn counter is cream on the sky.

**Pros**
- It is the most distinctive and "storybook" look, the one most likely to make someone stop scrolling.
- It is warm and friendly. Parchment and ink suits the "wright" and craft theme.
- The ink-on-parchment text has very high contrast.

**Cons**
- The light parchment HUD is visually louder than the board. Big cream slabs top and bottom pull attention away from the heroes and threats, which is the reverse of the readability rule.
- The orange earth, amber sky and gold targets sit close in hue, so the lit target tiles separate less than in a or c.
- It needs the most per-screen CSS restyling (ink on cream everywhere), so it carries the most risk of a missed panel.

## c) Sunbreak (my pick for a third direction)

The storm is breaking: a dusk-blue cloudy sky with a peach-gold break straight behind the island, so the board is framed by light. The grass is bright and inviting, the water is aqua, and the threat is a hot pink-red (#ff3b5c), distinct from the orange houses. The HUD is dusk-blue chunky panels with a warm bevel and a peach-gold primary, and the upgrade screen runs a navy-to-peach gradient.

**Pros**
- It is the brightest and most approachable look, and closest to today's casual layout, so it is the lowest-risk change.
- The light behind the island pulls focus to the board centre.
- The pink-red threat no longer blends with the orange houses and gold targets.

**Cons**
- It feels the least like a storm. It is "after the storm", which softens the stakes.
- The navy HUD is close to today's, so a player may not notice much change outside the sky.

## Frame time

These are headless software-GL rAF intervals on `?scene=battle&seed=11`, 240 frames after a 2.5 s settle:

- cur: p50 116.7 ms, p95 133.4 ms
- a: p50 100.0 ms, p95 133.3 ms
- b: p50 100.0 ms, p95 116.8 ms
- c: the run timed out and was not measured. It uses the same mesh and passes as a and b.

The headless numbers are dominated by noise. The looks add no draws and no passes: the sky is the existing sea mesh with more vertices (150² segments) and painted vertex colours. There is no measurable regression, but a headed GPU check on a phone is still worth doing before promoting a look.

## Recommendation

**Promote a) Stormlit, with one fix: lift the lower sea and vignette about 15% so it does not go murky on dim phones.**

Reasons:

1. The owner's complaint is the vibe. Stormlit is the only look where the screen says "storm" before the player reads a word, and it matches the "aim the storm" fantasy.
2. It best obeys the readability rule. The dark, low-saturation surroundings make the heroes, threats and gold targets the loudest things on screen. Painted squall breaks that rule with its bright HUD.
3. The dark glass HUD carries over from today's dark panels, so layout and contrast risk is low.

**Fallback:** if the owner finds Stormlit too dark, use Sunbreak. It is the same structure, brighter, and the safest change.

The owner should try all three on a phone (`?look=a|b|c` on a dev build) before committing.

## Not done here

- Rain and particle density, and their colour per look, are left for a later lane. Rain is not tuned per look yet.
- The look tables ship in the production bundle (about 6 kB) but are never used there. Promoting a look removes them.
- Combat feel (the other half of the owner's note) is out of scope for this lane.
