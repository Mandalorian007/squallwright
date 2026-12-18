# skin: Storm Carnival UI (D-032)

Branch `ws/skin`, port 5493. Read `../vision-casual.md` (Look section), `_casual.md` and **`../research/casual-visual.md`**, which is your detailed spec. Its screenshots are in `../design/screens/local/casual-visual/`.

## Do

1. **Re-skin all DOM UI to Storm Carnival:**
   - navy panels, 14 px radius, 3 px outlines
   - pressable buttons with a lip
   - one gold primary button per screen
   - a 14 px text floor and big hero numerals
   - high contrast
2. **Portrait HUD layout:**
   - top bar: hearts, weather chip, pause
   - help bubble
   - three round hero buttons in hero colours (Wren `#ffcf33`, Osric `#38d39f`, Hesper `#5ab8ff`)
   - ability chips (icon + number)
   - bottom row: Undo, Hint, gold End turn
   
   Leave a Hint button slot (`data-action="hint"`); the help lane wires its behaviour. Landscape must still work.
3. **Icons:** a procedural SVG icon set in `glyphs.ts` (about 24): heart, bolt, gust, rime, house, skull, undo, restart, hint, star, weather kinds, pause, sound.
4. **Hearts:** show the glass as hearts (10).
5. **Screens:**
   - **Title:** bright and inviting, with one big gold Play.
   - **Battle won:** big stars, celebration layout.
   - **Loss:** "So close!" with gold Try again and quiet Give up. The flow lane supplies the logic and hooks; coordinate by keeping class names.
   - **Run screens** (`src/scenes/run/styles.ts`).
6. **Accessibility:** contrast at least 4.5:1 for text, tap targets at least 44 px, and `prefers-reduced-motion` respected.
7. **Keep existing class names and `data-*` hooks** where possible; list renames in the Log.

## Log

### 2026-12-18: Storm Carnival skin (D-032)

**Done.** The DOM UI is re-skinned to Storm Carnival. A new layer, `src/ui/carnival.ts` (`CARNIVAL_CSS`), sits on top of the HUD CSS and is installed by `ensureHudStyles`.

- **Panels and buttons:**
  - Navy panels with a 14 px radius and a 3 px outline.
  - Pressable buttons with a lip.
  - One gold primary per screen: End turn, Continue, Start, Set out.
- **Portrait HUD:**
  - Top bar: hearts, weather chip, turn, sound, pause.
  - A cream help bubble.
  - Three round hero buttons, each with a procedural face, an HP badge and a ready glow.
  - Ability chips, each with an icon and a red damage badge.
  - Bottom row: Undo, Restart, Hint, and a gold End turn.
- **Landscape:** the same skin. Undo and Restart share one row and Hint sits on a second row (see Changes).
- **Icons:** `glyphs.ts` now holds 28 procedural SVG icons (`iconSvg`, `setIcon`, `abilityIcon`, `weatherIcon`) and the wright portraits (`wrightFace`).
- **Title:** a twilight wash over the art, an outlined white logo, and one big gold Start. Daily uses the quiet navy variant.
- **Run screens:**
  - A twilight background.
  - Navy panels.
  - The glass shown as hearts.
  - Gold markers for regions already held.
  - Navy name chips.
- **Result panel:**
  - A win shows three big stars with a pop-in animation. The count comes from the flow lane's `starsFor`.
  - A loss shows a heart crest and a gold "So close!" title. The title text comes from the words lane.
  - Each result has one gold button. The other buttons are quiet underlined text.
- **Accessibility:**
  - `prefers-reduced-motion` turns off the glow, the star and the heart animations.
  - `prefers-contrast: more` thickens the outlines.

**Class and hook renames:** none. Every existing class, `data-*` hook and testid is kept.

**New hooks:**
- **Hint:**
  - `button.sw-ctl__hint[data-action="hint"]`, which the help lane's `bindHintButton` picks up.
  - `HudExtra { kind: 'hint' }`.
- **Wright cards:**
  - `.sw-wcard[data-wright]`
  - `.sw-wcard__face`, `.sw-wcard__hpnum`, `.sw-wcard__tick`
- **Ability chips:** `.sw-abtn__ico`, `.sw-abtn__num`, `.sw-abtn[data-ability]`.
- **Glass:** `.sw-glass__heart`.
- **Result:** `.sw-result__stars[data-stars]`, `.sw-result__star[data-on]` and `.sw-result__crest`.
- **Shared:** `.sw-ico[data-icon]`, `.sw-face`, and the `--sc-*` tokens.
- **Exports:**
  - `carnival.ts`: `ensureCarnivalShell(doc)` (gold `.sw-btn` and `.sw-btn--quiet` on the title and run screens) and `HEART_MASK`.
  - `hud.ts`: `starsShown(housesHit)`, which delegates to `game/casual` `starsFor`.

**Changes:**
- **Portrait HUD rows:** `[72,'fill',44,56,116]` became `[60,'fill',52,72,128]`.
- **`HUD_PLACES` order:** glass is now 0 and almanac 1.
- **Landscape controls:** now two rows, 92 px tall (`CTL_H`).
  - This raises `FORECAST_ROOM` from 350 to 376.
  - On phones whose landscape height inside the margins is 350–375 px, the forecast now moves to the readout line instead of sitting over End turn.
- **hud.test "next wright":** the test now reads the card's text after the portrait, because the HP badge now comes first.

**Gaps:**
- Some landscape side-column text is still 11–13 px, below the 14 px floor; the column is 100–132 px wide.
- The glass shows whatever the state says, so 7 hearts today; it moves to 10 only once core's `GLASS_MAX` lands.
- The loss panel's "Try again"/"Give up" buttons only appear when flow offers a retry. The dev harness shows Continue and Quit.
- The won-panel screenshot in the dev `hud` scene did not reach the panel after the merge (the harness timing changed). It was checked before the merge.
