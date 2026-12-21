# Morning report: the "Vibe" overnight (2026-12-20 → 12-21)

You said: *"the rebrand isn't doing it for me. Conceptually the game concept is right, but color vibe and combat feel seem off."*
The concept stayed as it was. Overnight work went into **how the game looks** and **how hits feel**: four waves of parallel lanes (waves 7–10). After each of the first three, a cold critic played the live build.

- **Live:** https://mandalorian007.github.io/squallwright/ (title footer shows `v0.0.1+047c7e1`)
- **Rollback:** tag `pre-vibe7` (864f996) is the build you played yesterday.

## What you should notice

### Colour and vibe (the "Stormlit" look)
- A night-storm diorama. A deep teal sea and a vignette frame the board, and rain, snow and wind drift through the air. Squalls bring lightning.
- A storm-glass HUD with warm gold accents, bone-white text and threat red. Gold now means only "yours / ready".
- Weather tiles are marked by a soft tint plus one sign each: puddle ripples for rain, an arrow for wind, a snowflake for frost (the tint reads icy). The old fence-like stripes are gone, and the text now names the mark you see ("Rain · on puddles").
- Chasms are black voids with pale lips; before, they looked like water. The Drowned have a cool rim light and a base plate, so they stand out from the grass.

### Combat feel
- **Every blow lands:**
  - each ability winds up for a beat before it fires;
  - hits freeze the frame for a moment (hit-stop), kick the camera and flash;
  - each blow has its own sound.
- **Bolt** strikes its target, and chains arc from enemy to enemy.
- **Gust:** a wind wedge pushes the target, which leans back first, slides and kicks up dust. The aim preview draws a teal arrow to the landing tile, with a red skull "FALLS!" if the push kills.
- **Rime:** freezes, and a frozen enemy that gets hit shatters ("SHATTERED!").
- **Hits land on contact:** the damage number, hit-stop, recoil, health-bar drop and sound all fire when the blow connects, not when you press Confirm. Before, Gust's −2 showed almost a second before the push.
- **Bolt** draws a bright jagged line from Wren's staff to the target.
- **Deaths by cause**, with matching labels:

  | Kill | Label |
  |---|---|
  | Bolt | ZAPPED! |
  | Rime | FROZEN! |
  | Gust | BLOWN AWAY! |
  | Pushed into a rock | SMASHED! |
  | Fall into a chasm (the enemy tips over the edge into the dark) | FELL! |
  | Rime, then hit | SHATTERED! |
  | Drowned in water | SUNK! |

  COMBO! appears only for your own multi-kills.
- **Enemy turn:**
  - each enemy winds up before it attacks;
  - a house hit is a readable beat (shake, smoke, a big red −1);
  - only one big word is on screen at a time;
  - the whole turn takes about 2 s, and holding the screen fast-forwards it.
- **Hero deaths** are never silent:
  - the preview warns with a red "Hesper falls!" Confirm;
  - when it happens, the game pauses on "HESPER DOWN", and the hero's card shakes, then greys out.

### Clarity
- **Bigger units:** in portrait they're about 1.4× taller. The board now fits so that no house or unit is ever cut off at the screen edge.
- **Heroes stand out:** each has a dark ink outline and a halo in their own colour. A "ready" tile is framed, not filled, and highlights under any unit are dimmed. Wren used to vanish on her own gold tile.
- **Selection** is a bone-white rim on the card plus a double ring on the board. Tapping any tile shows what it is.
- **Intro cards** (new weather, new foe, boss):
  - they appear on the same frame the enemy turn ends, before the board takes input;
  - they merge into one card when several are due;
  - they ignore an accidental tap as they open.
- **Hint and End turn safety** (critic8 P0): the Hint can no longer walk a hero into weather that kills them. If your plan will lose a hero, End turn turns red, says "Wren will fall!" and needs a second tap.
- **Clearer words:**
  - the weather pill no longer cuts off ("On ❄︎ tiles");
  - End turn's second line reads "2 house hits" or "Osric can still act";
  - the region weather line says "Frost most often, sometimes Rain or Wind".
- **The tutorial (Millrace) is Rain every turn**, so a first-time player learns one weather at a time. Later battles still draw a mix.
- **Accessibility:** flashing is capped at 2 per second (the WCAG flash rule).

## How it was checked
- **Gate:** 1189 unit tests and 259 browser (e2e) tests, all green on the deployed build.
- **Frame time:** p95 about 18 ms during big kills and rain on a mid-tier phone profile.
- **Critic scores:**
  - critic7, on the first Stormlit build: vibe 8, feel 6, clarity 6, HUD 8.
  - critic8, on live c59e46a, out of 10: vibe 7, feel 6, clarity 5, HUD 7, first-time 6. Its findings became wave 9.
  - critic9, on live 176aad2: see below.

critic9 scored vibe 7.5, feel 6, clarity 5.5, HUD 7.5 and first-time 6.5. That was a small rise, but combat feel stayed at 6. It found the reasons, and wave 10 (four lanes) fixed each one:

- Rime and Gust kills said SUNK!. Fixed: every kill now names its cause (see the table above).
- Damage numbers popped before the hit landed, and Bolt had no visible line. Fixed: every effect fires at contact, and Bolt draws a visible line.
- Weather cards on later turns came about 2 s after your heroes went live. Fixed: they appear before input.
- Big words overlapped (COMBO!, BUMP! and SUNK! piled up on the boss turn; COMBO! fired on the enemy turn). Fixed: one big word at a time, lifted above the action.
- Heroes vanished on their own tiles. Fixed: ink outline, halo, and framed ready tiles.
- Small text issues: the truncated pill, the End turn wording and the double enemy-turn announcement. Fixed.

Wave 10 had no critic pass of its own. It deployed with every test passing and a live check with no console errors. Your playtest is its critic.

## Known open items
- **Sound is untested by ear:** the cues are wired and the audio context runs, but nobody has listened to them. Please play with the sound on and tell me how it feels.
- **Empty sky in portrait:** about 100 px of empty sky stays above the board. Using it means either cropping the board's corners, which hides houses, or moving the HUD up into it. That's a design call.
- **Weather mix:** after the tutorial, battles draw a new weather card each turn. If that still feels too busy, the next step is one weather per battle.
- **Unit size:** I tried making units bigger again, but it broke Osric being the widest hero, so their size is unchanged.
- **Merged intro cards:** the merged boss card covers the lower half of the board while it's open.
- **Daily #7 starts with a warning:** Wren's starting tile there is already doomed by the wind, so the game says "Wren will fall!" before you move. The warning is correct.
- **Landscape end card:** at 844×390 the stars sit under the buttons (a pre-existing issue).

## What I'd like from your playtest
1. Does the colour and vibe land now? If it doesn't, is it the palette, the HUD, or the board?
2. Do hits feel weighty? Try Bolt, Gust into a chasm, and Rime then Bolt to shatter.
3. Is the enemy turn now readable without being slow?
