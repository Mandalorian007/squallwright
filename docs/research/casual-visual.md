# Casual visual direction ("Blizzardify")

Research for the casual, accessible redesign. The goal is to keep the Into the Breach core (a small board, telegraphed enemy intent, perfect information) and make it read and feel like Heroes of the Storm, Hearthstone, Mario + Rabbids or Clash Royale: friendly at a glance, loud when you do something good, and playable without reading a paragraph.

Screenshots were taken on 2026-12-18 at phone portrait 390×844 (2× DPR), dev server with the stub hub. They live in `docs/design/screens/local/casual-visual/`, which is git-ignored, so re-run the capture to regenerate them. The script is kept outside the repo.

| # | File | What it shows |
|---|---|---|
| 01 | `01-title.png` | Title screen |
| 02 | `02-deploy.png` | Deploy on a seeded run battle (seed 11) |
| 03 | `03-battle-start.png` | Situation 1, turn 1, nothing selected |
| 04 | `04-wright-selected.png` | Wren selected, move tiles lit |
| 06 | `06-ability-aimed.png` | Bolt aimed at the beetle, preview showing |
| 07 | `07-ability-resolving.png` | Right after the bolt resolved |
| 09 | `09-enemy-turn-a.png` | Enemy turn, "Telegraph" step banner |
| 10 | `10-next-turn.png` | Turn 2, start |
| 11/12 | `11-end-seed5-won.png`, `12-end-seed5-later.png` | Run battle won (reward screen) |
| 14 | `14-loss.png` | Loss panel (HUD dev scene, synthetic loss) |
| 16 | `16-howto.png` | How to play, page 1 |

---

## 1. Current state critique

### What already works
- **The board does tell the truth.** Orange threat tiles, pip plates with slashed pips during previews, a skull over a unit a preview kills (06), and "After this bolt: houses hit 1 → 0" are all better than most casual games. Keep the information and change how it's presented.
- **The diorama and the lamplit houses have charm.** The houses with glowing windows (01, 02) are the most inviting thing on screen.
- **Tap targets are already ≥44 px.** Mostly they're too wide and flat rather than too small.
- **Big Shoulders Display** is a good chunky display face for headings and numbers.

### What makes it feel "difficult"

**Readability and hierarchy**
1. **The board is small and floats in black.** In portrait the board spans about 390 px of 844 (03, 04). Roughly 25% of the screen above the board and 15% below is empty black. Units are about 30 px tall, so a casual player squints at the thing that matters most.
2. **Everything is the same weight.** Almanac card, storm-glass, turn counter, three wright cards, help line, a second help line, three bottom buttons: about 10 boxes of the same dark-slate-with-thin-border style (03). Nothing is obviously the main thing.
3. **The top bar is jargon.** "ALMANAC / CALM / Next card is wide", "STORM-GLASS 7/7" and "TURN 1/5" all need the how-to to decode. A new player can't tell that the blue bars are their health.
4. **Two help lines that compete.** "Tap a wright to pick them." plus "Pick a wright to see what they can do." (03) say nearly the same thing at two sizes.
5. **The wright cards are text.** "WREN / Ready" with three tiny squares. No portrait, no icon for what they do, and the card doesn't show the character's personality.

**Color and contrast**
6. **The palette is very dark and low-chroma.** Deep sea `#0c1819`, slate, moss. The whole frame sits around 10–25% luminance apart from the lamps. It's moody and premium, but casual hits are bright and saturated. The board's moss green and the black void read as "night, serious".
7. **Muted text is too faint.** Disabled Undo/Rewind (03), "Pick a wright…", the loss panel's dimmed backdrop (14), and `MUTED` = bone at 72% alpha on near-black all fall to about 4:1 or lower at 11–12 px.
8. **The wright identity colors are deliberately dull** (`#b99a56`, `#98b8a8`, `#809dbe`, from the "material never light" rule). Osric and Hesper's names are nearly the same grey-blue. In a hero game, hero colors should be the loudest things on screen.
9. **The threat tiles only use color.** Orange square with a chevron (03). It's colorblind-unsafe against the moss under deuteranopia, and the chevron doesn't say *what* will happen or *how much*.

**Text density and font sizes**
10. **11–12 px body text is common:** wright state, ability description ("Bolt a tile and its water"), "1 left", Almanac subline, `sw-alm__more` at 11 px. That's below the 14 px floor that casual mobile games keep for anything you have to read.
11. **Abilities are described in sentences** ("Hits for 2 and freezes", "Hits 2 · range 1–4 · Kills the beetle"). Casual games use icon + number (a sword with 2, a snowflake).
12. **Panels are walls of text.** The loss panel (14) opens with a two-line explanation, then a four-row stat table where half the rows are 0. How-to (16) is a text paragraph under an illustration.

**Iconography**
13. **There are almost no icons.** The Almanac glyph, Undo/Rewind arrows and the sound/pause icons are the only ones. Abilities, statuses, enemy types, intents, damage and freeze all have no icon language.

**Juice and feedback**
14. **A kill is nearly silent.** Between 06 (aimed) and 07 (resolved, ~250 ms later) the beetle just vanished. There's no floating damage number, no "KO!" or "SUNK!", no hit-stop, no camera kick, no coin/score pop. Into the Breach gets away with this because its audience reads. A casual player needs the game to clap.
15. **The step banner "TELEGRAPH / The Drowned mark their targets"** (09) is a dim box in the same style as everything else. The enemy turn doesn't feel like a dramatic beat.
16. **The win screen is a stats card** (11): "SHORE CLEARED / REEDBEDS HOLDS / Glass mended +1. A clean win mends 2. / A few lamps out." It has no stars, no hero, no burst, and the Continue button sits bottom-right instead of centered under the thumb.
17. **The loss screen is a dimmed modal with a table** (14). It has no "so close!", no retry-first button (Continue is equal to Quit), and the copy blames the player: "End turn shows the houses hit before you commit."

**How inviting is it to a casual player?** Low. The title (01) is moody and handsome, but its first line is lore ("Three wrights hold back the Drowned by aiming the storm, while the valley's storm-glass falls…"). Once in battle the screen is dark, small, text-led and quiet. It reads as "a careful puzzle for people who already like Into the Breach", which is exactly the feeling the owner wants to lose.

---

## 2. The casual visual language (reference research)

What the reference games share, and what each does best:

| Principle | Where it comes from | What it means here |
|---|---|---|
| **Silhouette first, readable at thumbnail size** | Overwatch/HotS hero design (each hero is identifiable from a black silhouette); Clash Royale's unit art built to read at 40 px | Wrights and the Drowned must be identifiable at phone scale by shape and one strong color. Exaggerate the head, hat, instrument and weapon. Add a colored ground ring. |
| **Saturated, warm, high-value palette** | Hearthstone's tavern (warm wood, gold, saturated card frames); Clash Royale's sunny greens and blues; Mario + Rabbids' toy-box brightness | Raise board value and chroma. Night storms are fine, but light them like a stage, not a cave. |
| **Chunky UI with depth** | Hearthstone and Clash: thick borders, bevels, drop shadows, buttons that look pressable (a darker bottom edge), rounded corners | Swap 1 px hairlines and 4 px radii for 3–4 px outlines, 12–16 px radii and a 4 px "lip" under buttons. |
| **Big numbers** | Every one of them: damage numbers, mana crystals, elixir, card cost | Numbers are display-weight, 24–48 px, outlined. Damage pops out of units. HP shows as a number as well as pips. |
| **Icons over text** | HotS talents (icon + short name, details on hold); Clash Royale cards (no text on the card at all); Mario + Rabbids' shield icons for cover and a big hit % | Every ability and status gets an icon. Text moves to a long-press tooltip. |
| **Celebratory feedback** | Hearthstone's legendary pull and board slams; Peggle's "Extreme Fever"; Clash's three-crown burst; HotS "Quest complete" | Kills, combos, saving a house and winning each get a stinger: a word ("SUNK!", "CHAIN x3!"), particles, a sound, a little hit-stop. |
| **Character personality** | HotS hero barks; Hearthstone emotes; Mario + Rabbids' idle animations | Portraits, a one-line bark on select or kill, idle bounces, a victory pose. |
| **Colorblind-safe threat** | Into the Breach's attack arrows plus tile icons; HotS's red-circle AoE with fill timing; Mario + Rabbids' red danger zones with a skull or damage icon; League/HotS colorblind modes | Threat is shape + icon + number, never color alone. Danger tiles get a hatched pattern and a damage badge ("−2" in a red shield). Friendly is blue/teal with a circle; enemy is red-orange with a diamond. |
| **One obvious next action** | Clash Royale's single glowing CTA; Hearthstone's End Turn turning green when you've nothing left to do | Exactly one primary, glowing, center-bottom button at any time. Everything else is secondary. |

The common thread: **color and shape carry the meaning, and text is the fallback**. The current build does the reverse.

---

## 3. Visual direction for the redesign

Working name: **"Storm Carnival"**. The storm is still the theme, but it's a lit, toy-like diorama in the evening, not a drowned night. Think Mario + Rabbids' bright tabletop crossed with Hearthstone's warm, chunky frames.

### 3.1 Palette

Retire the "three lights only" law for UI (keep it as a soft guide in the world). The proposal:

| Role | Hex | Notes |
|---|---|---|
| Sky/backdrop top | `#2b3f7a` | Twilight indigo gradient instead of black void |
| Sky/backdrop bottom | `#5a6fb8` | With soft cloud shapes; the board floats on a lit sea |
| Sea | `#2a8fb0` | Brighter teal, shallow-water feel |
| Land top | `#7cc66a` | Saturated grass (old moss `#56704f` is too dark) |
| Land top alt (checker) | `#6db35c` | Gives a readable grid without lines |
| Block sides | `#8a6a4a` / `#6e5238` | Warm earth/wood, like a toy board |
| Water tile | `#3fb6d8` | Clearly different from land |
| Ice | `#d6f3ff` | |
| House walls / roof | `#fff4dc` / `#d9534f` | Red roofs: readable, precious, "protect me" |
| Friendly (player) | `#3aa0ff` | Rings, move tiles, friendly UI accents |
| Threat (enemy) | `#ff4d3a` | Always paired with a hatch, diamond and number |
| Gold / reward / primary CTA | `#ffc83d` | Buttons, stars, coins |
| Heal / safe | `#4fd18b` | "Houses safe", mended glass |
| UI panel | `#1f2a44` with a `#2f3e66` top bevel | Navy panels, not slate-black |
| UI text | `#ffffff` / `#c9d4f2` | Never below 4.5:1 |
| Outline (UI and units) | `#141a2e` | 3 px on UI, an inverted-hull outline on units |

Wright hero colors get **loud**:
- **Wren** (Stormcaller, lightning): `#ffcf33` yellow
- **Osric** (Galewright, wind): `#38d39f` mint green
- **Hesper** (Frostwarden, cold): `#5ab8ff` ice blue

All three sit far apart in hue, and each is also distinct in luminance, so they survive deuteranopia/protanopia.

Colorblind rule: never use red vs green alone. Threat (red-orange) always comes with a pattern (diagonal hatch), a shape (diamond badge) and a number. Friendly comes with circles and solid fill. Ship a "high contrast / colorblind" toggle that swaps threat to magenta `#ff3df2` with a heavier hatch.

### 3.2 UI shape language
- **Rounded, chunky, pressable.** Radius 14 px on cards and 999 px (pill) on small chips. 3 px dark outline plus a 4 px darker "lip" at the bottom of every button, so they look like physical buttons. Pressing translates 3 px down and removes the lip.
- **Gradient fills on primary elements** (gold top to orange bottom on CTAs, navy on panels) and a 1 px light inner highlight at the top. Nothing flat-hairline.
- **Badges over boxes.** HP, damage, cost and status are small circles or shields with a number, attached to things, not rows in a table.
- **Portrait frames.** Wright cards are round or shield-shaped portrait frames in the hero color, not text rectangles.

### 3.3 Typography scale (portrait phone, CSS px)

| Use | Size | Weight / face |
|---|---|---|
| Hero moments ("VICTORY!", "SUNK!", turn banner) | 44–56 | Big Shoulders 900, 3 px outline, drop shadow |
| Floating damage numbers | 28–36 | Big Shoulders 900, white with dark outline, red for damage taken |
| Primary button label | 22 | Big Shoulders 800 |
| Hero names, key numbers (HP, glass) | 20 | Big Shoulders 800 |
| Body/help line | 16 | Instrument Sans 600 |
| Secondary / tooltip body | 14 | Instrument Sans 500 (the floor; nothing smaller in play) |

Kill the letter-spaced 10–12 px uppercase labels ("ALMANAC", "STORM-GLASS"). Use icons instead.

### 3.4 Icon set needed (about 24, procedural SVG in `src/ui/glyphs.ts` style)
- **Abilities:** bolt (lightning), gust (wind swirl/arrow), rime (snowflake), move (boot), plus each wright's other abilities
- **Stats:** heart (HP), sword/fist (damage), crosshair (range), shield (block)
- **Statuses:** frozen (ice cube), wet (droplet), pushed (arrow), stunned (stars)
- **Intents:** strike (claw/fist), push direction (chunky arrow), spawn (bubbling ripple), target-house (house with a red !)
- **Weather (Almanac):** sun/calm, rain cloud, wind, frost, storm
- **Meta:** storm-glass reframed as hearts or lanterns, turn hourglass, star (rating), retry, home, speed (2×), sound, pause, info (i)

### 3.5 Feedback / juice list
1. **Floating damage numbers** ("−2", "CRIT", "FROZEN") that pop up from the unit with scale overshoot (0 → 1.3 → 1.0 over 180 ms), rise and fade.
2. **Kill stinger:** "SUNK!" word burst, 80 ms hit-stop, a small camera punch-in, bubbles/splash particles, a coin/spark burst flying to a score counter.
3. **Combo callouts:** chain lightning across N targets shows "CHAIN ×N!". Pushing an enemy into another shows "BONK!". Freezing into a fall shows "SHATTER!".
4. **House saved:** at end of enemy turn, each threatened-but-safe house pings a green "SAVED!" with a lamp flare.
5. **House hit:** red flash, screen shake (already exists for houses), a heart/lantern flies from the house to the glass meter and cracks.
6. **Selection:** the wright hops (squash and stretch) with a colored ring pulse plus a one-line bark in a speech bubble ("Let's light 'em up!").
7. **Aim preview:** a pulsing dashed line from caster to target, a target reticle that "locks" with a click sound, and predicted damage badges on every affected unit.
8. **Button feel:** press-down lip, release bounce. The primary CTA idles in a gentle 2 s glow pulse when it's the only sensible action.
9. **Turn banners:** a full-width ribbon slides in ("YOUR TURN" in hero blue, "ENEMY TURN" in red) with a drum hit. 0.8 s, skippable.
10. **Victory:** confetti/rain-of-sparks, 1–3 stars stamped in one by one (e.g. ★ win, ★ no house lost, ★ under N turns), the three wrights in victory poses, a big centered "VICTORY!".
11. **Defeat:** soft, encouraging. "So close!" with a progress bar ("You saved 4 of 6 houses"), and a big gold **Try again** as the primary, with Quit small.
12. **Idle life:** wrights and Drowned bob gently, houses' lamps flicker, and the sea has moving highlights.

### 3.6 Character presentation
- **Portrait cards** for the three wrights: a head-and-shoulders bust rendered procedurally (either a canvas snapshot of the 3D model zoomed on the head, or a flat SVG bust in the hero color). Name in 20 px, a heart+number for HP, and a single ability icon for the main move.
- **Ground rings** in hero color under each wright (bright, solid, thick) and red diamond-rings under enemies. This is the single biggest silhouette win at phone scale.
- **Scale up units ~1.3×** relative to the tile and exaggerate heads/hats/instruments (chibi proportions). Add an outline pass (inverted hull or screen-space edge) so units pop off the board.
- **Enemy personality:** the Drowned get big glowing eyes, a hop when they telegraph, and a "!" over the head when they lock a target (Mario + Rabbids style).
- **Barks:** 2–3 short lines per wright for select, kill and hurt, shown in a speech bubble for 1.2 s. They're cheap and do a lot for warmth.

### 3.7 HUD layout for portrait phone (390×844)

```
┌──────────────────────────────────────┐
│ [♥♥♥♥♥♡♡ glass]     [☁ Rain]   [⏸] │  ~56 px: health left, weather chip center, pause right
│          ═══ YOUR TURN · 1/5 ═══     │  ribbon only on change; otherwise a small turn pill
│                                      │
│                                      │
│        ◇  BOARD (fills width,        │  board fills ~92% width, ~55% height
│          zoomed ~1.35× vs today)     │  units 40–50 px tall, damage badges on threats
│                                      │
│                                      │
│  ┌ Wren: "Tap a beetle to zap it!" ┐ │  ONE help bubble, 16 px, pointing at the board
│  ( ◉Wren )( ◉Osric )( ◉Hesper )      │  3 round portrait buttons, 72 px, hero-colored rings,
│                                      │    HP number badge, "done" = greyed with a ✓
│  [ ⚡ BOLT 2 ] [ 👢 MOVE ]  [ ↶ ]   │  ability chips: icon + 1 number, 64 px tall
│  [════════ END TURN ════════]        │  one gold CTA, full width, 64 px, thumb zone
└──────────────────────────────────────┘
```

- Rewind and Undo collapse into one ↶ button (long-press for "rewind turn").
- The Almanac moves to a tappable weather chip; tapping opens a big card with an icon and one sentence.
- The stat-table result panels become full-screen celebration/encouragement screens with the CTA centered.

---

## 4. Specific changes (tagged Impact / Effort)

Effort is judged against the current code: **S** = CSS or copy in one file, **M** = new DOM component or a render tweak, **L** = new render or mesh work, or touches several systems.

| # | Change | Impact | Effort | Where |
|---|---|---|---|---|
| 1 | **New UI skin**: navy panels, 14 px radius, 3 px outlines, button lip, gold gradient primary CTA, 14 px text floor. Mostly a rewrite of the `CSS` string | High | S–M | `src/ui/styles.ts`, `src/game/styles.ts` (CSS vars), `src/game/palette.ts` + `palette.test.ts` (the test locks the old rules) |
| 2 | **Brighter world palette**: saturated grass, warm block sides, bright sea, red roofs, twilight gradient backdrop | High | S–M | `src/game/palette.ts`, `src/render/colors.ts`, `src/render/terrain.ts`, clear color in render |
| 3 | **Zoom the board ~1.35× in portrait** and shrink the top/bottom chrome so the board fills the width | High | S | camera fit / keepouts in `src/render/camera.ts`, `src/ui/layout.ts` |
| 4 | **Floating damage numbers and status words** ("−2", "SUNK!", "FROZEN") as pooled DOM elements anchored through the camera projection, the same technique as the health plates | High | M | new module beside `src/render/health.ts`; triggered from `src/render/playback.ts` events |
| 5 | **Hero ground rings + enemy diamond rings** in hero/threat colors, thick and solid | High | S–M | `src/render/units/*`, overlays |
| 6 | **Wright portrait buttons** (round, hero-colored, HP badge, done ✓) replace the text cards | High | M | `src/ui/hud.ts` wright cards; procedural SVG busts in `src/ui/glyphs.ts` |
| 7 | **Ability chips = icon + one number**; sentence moves to long-press tooltip | High | M | `src/ui/hud.ts` ability panel, `src/ui/words.ts`, `src/ui/glyphs.ts` (new icons) |
| 8 | **Colorblind-safe threat tiles**: red hatch + diamond badge with damage number + intent icon, instead of an orange square with a chevron | High | M | `src/render/intents.ts`, `src/render/overlays.ts` |
| 9 | **One help bubble** (16 px, speaker = the selected wright) instead of two help lines | Med | S | `src/ui/hud.ts`, `src/ui/words.ts` |
| 10 | **Victory screen**: big "VICTORY!", 1–3 stars, confetti, wrights' faces, centered gold CTA | High | M | `src/ui/outcome.ts`, `src/scenes/run/view.ts`, `src/fx/particles.ts` |
| 11 | **Encouraging defeat screen**: "So close!", progress bar, gold Try again as primary | High | S–M | `src/ui/outcome.ts`, copy in `src/ui/words.ts` |
| 12 | **Kill stinger**: hit-stop (pause playback clock 80 ms), camera punch, splash particles | High | M | `src/render/playback.ts` (has `shake`/`flash` already), `src/fx/particles.ts`, `src/render/camera.ts` |
| 13 | **Turn ribbons** "YOUR TURN" / "ENEMY TURN" replacing the step banner's Telegraph/Drowned/… sub-steps (collapse to two player-facing beats) | Med | S | `src/ui/hud.ts` banner, `bannerSeconds` |
| 14 | **Top bar as icons**: storm-glass becomes hearts/lanterns with a number, Almanac becomes a weather chip, turn becomes a pill | Med | S–M | `src/ui/hud.ts`, `src/ui/styles.ts` |
| 15 | **Single gold primary CTA** that pulses when it's the sensible action; Undo + Rewind merged into one ↶ | Med | S | `src/ui/hud.ts`, `src/ui/styles.ts` |
| 16 | **Unit scale-up ~1.3× + outline pass** (chibi silhouettes) | High | L | `src/render/units/wrights.ts`, `drowned.ts`, `bosses.ts`; an outline needs a shader/inverted-hull pass |
| 17 | **Selection hop + bark bubble** | Med | M | `src/render/units/pose.ts` (squash), DOM bubble anchored like health |
| 18 | **Title screen**: bright sky, logo with outline/shadow, a one-line hook ("Command the storm. Save the village.") and one huge PLAY button | Med | S | `src/scenes/title.ts`, `src/scenes/title-art/` |
| 19 | **Combo callouts** (CHAIN ×N, BONK!, SHATTER!) from the event stream | Med | M | `src/render/playback.ts` reads events; DOM word layer from #4 |
| 20 | **Colorblind/high-contrast toggle** in pause, swapping threat to magenta and thickening hatches | Med | S | `src/game/a11y/`, CSS var swap |

**Suggested order:** 1, 2, 3, 5, 9, 15 (cheap whole-screen transformation), then 4, 7, 8, 6, 10, 11, 12 (the feel), then 13, 14, 18, 19, 20, 17, 16.

---

## 5. What the Thunderclap engine and current code make cheap vs costly

**Cheap**
- **All HUD visuals are DOM + one CSS string** (`src/ui/styles.ts`, ~570 lines, with form-factor selectors `phone-portrait`/`phone-landscape`). A full re-skin is a CSS rewrite plus CSS vars in `src/game/styles.ts`. No canvas UI.
- **World-anchored DOM is a proven pattern:** `src/render/health.ts` is a pooled DOM layer positioned through the camera projection with zero per-frame allocation. Damage numbers, callout words, barks, enemy "!" markers and intent badges can all reuse it.
- **Event-driven playback already exists** (`src/render/playback.ts` has `hit`, `die`, `shake`, `flash` tracks driven by the rules' event stream). Hooking juice onto events is plumbing, not new architecture. Hit-stop is a matter of stretching the playback clock.
- **Particles, flashes, bolts and lights exist** in `src/fx/` (`particles.ts`, `flash.ts`, `bolts.ts`, `lights.ts`), with a budget system. Confetti and splash are new emitters, not a new system.
- **Glyphs are procedural SVG** (`src/ui/glyphs.ts`), so a new icon set costs drawing time but no pipeline.
- **Palette is centralized** in `src/game/palette.ts` and `src/render/colors.ts`.
- **Camera fit** for portrait already has keepouts and a select-zoom (D-012 and screens2 entries), so the board can be made bigger by changing numbers.

**Costly / watch out**
- **Palette law is enforced by tests and docs.** `palette.test.ts`, the "three lights only" rule in CLAUDE.md non-negotiable #3, `docs/design.md` and DECISIONS entries all need a PM decision to retire before lanes can move. Do that first or every lane will fight it.
- **Units are procedural meshes** (`src/render/units/*`, about 3,000 lines across wrights, drowned and bosses). Proportion changes, new heads and outlines are real 3D work. An outline pass may need a custom shader or an inverted-hull mesh per kind; check the engine's material API first.
- **Text in world space doesn't exist in the renderer.** Keep all numbers and words in the DOM layer, not in WebGPU.
- **Portraits:** there are no image files (all art must be procedural). Busts need either SVG drawing or a render-to-texture snapshot of the 3D model. SVG is safer.
- **Many e2e specs pin HUD selectors and copy** (`button.sw-abtn` with text "Bolt", `.sw-end__btn`, "Undo move", step banner names, `hud-bounds`, `buttons`, `a11y` specs). A re-skin that keeps class names and accessible names is cheap; renaming them churns about a dozen specs. Keep the DOM hooks stable and change the looks.
- **Landscape is the primary layout per D-012.** The redesign above targets portrait. Either flip the priority by decision or design both, since the CSS has separate blocks for each.
- **Perf:** confetti, outlines and larger units have to stay within the fx budget (`src/fx/budget.ts`) and the 60 fps non-negotiable.
