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
