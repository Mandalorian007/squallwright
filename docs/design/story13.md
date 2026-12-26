# Story 13: The Drowning Coast

Wave 13, lane story13. Audit finding #15 was "No story". This gives the run a storyline with a
beginning, a middle and a real ending. It is told the casual way: Into the Breach-style barks during
battle, and Tactical Breach Wizards-style short scenes between battles. All the words live in
`src/content/data/story.json`.

## Premise

Fifty years ago the guild built the Tempest Engine and wrote every storm into the bay floor, so the
coast would stay dry. The first storm it sent away took **Saltby**, a fishing village, with it.
The Engine is now failing. The tide hasn't gone out in nine days, the old Saltby bell rings under
the water, and the **Drowned** are walking up the shore toward lamplight. They are Saltby's people
and the things they held on to: Gran's mill wheel (the Dredger), the *Marigold*'s anchor (the
Anchor), and the fen lullaby (the Choir).

Tone: warm, with dry humour, and sincere underneath. No one is evil. The heroes save houses first
and understand later. In the end they break the Engine, the tide goes out, and Saltby's folk walk
home with it.

This reuses the lore already in `text.json` instead of starting a parallel story:

- the Tempest Engine writing storms into the bay floor;
- Wren's copper rod coming out of the Engine;
- Osric the sailmaker;
- Hesper the fen-lantern keeper from the Rime Fens;
- the Dredger as a mill wheel, the Anchor that never let go of the cliff, and the Choir as three
  voices in the still pool.

The four guild record pages and `run.epilogue` are left untouched. The epilogue still shows on the
won screen after the ending scene. The records stay behind "Read the last page", because critic3
#10 cut the mid-run page as noise. The new scenes carry the same facts in the heroes' voices
instead.

## Heroes: voice follows verb

| Hero | Verb | Voice | Personal beat |
|---|---|---|---|
| **Osric** (green) | sets up: pushes and slams | grumpy-warm, tea, "mind the houses" | He sewed the *Marigold*'s sails. Its anchor is the Gale Cliffs boss. |
| **Hesper** (blue) | pins: freezes and holds | calm, wry, the one who notices | The Choir sings her mother's fen lullaby. She is the one who realises the Drowned are people. |
| **Wren** (yellow) | finishes: bolts and kills | eager, a little cocky | The Dredger is Gran's mill wheel. At the Eye she gives the Engine its rod back. |

## Structure (each scene 2–4 lines, at most 80 characters per line)

The three regions can be played in any order, so each boss scene works on its own. The act label
is counted, not fixed: the first region held shows "Act I ends", the third "Act II ends", and the
second the region's own "… is safe".

| When | Scene | Kicker / title |
|---|---|---|
| Before the run's first battle | `prologue` | Prologue / The Drowning Coast |
| After the Reedwater boss (Dredger) | `boss:reedwater` | Gran's wheel (Wren's beat) |
| After the Gale Cliffs boss (Anchor) | `boss:gale-cliffs` | The Marigold's anchor (Osric's beat) |
| After the Rime Fens boss (Choir) | `boss:rime-fens` | The fen lullaby (Hesper's beat, the turn) |
| Before the Eye (final battle) | `eye` | Act III / The Eye |
| After the final win | `ending` | Epilogue / Low tide, then a **The End** card |

## Delivery rules

- **Scenes**: a full-screen card. Lines arrive one per tap; older lines dim. Each line has a face,
  the name in the hero's colour, and a bubble. **Skip** is always shown top right (44 px). Escape
  or back skips, Enter advances. A scene is marked seen as it starts, so skipping counts, and each
  scene shows once per save (engine save store, slot `story`). Scenes never show for the daily,
  situations or bots.
- **Barks**: one slim pill under the top HUD (face, name, at most 10 words). It ignores input
  (`pointer-events: none`), fades after 2.2 s and shows one at a time, with a per-battle cap for
  each trigger. Triggers, in priority order: won > combo (2+ kills) > first kill > low HP (once per
  hero) > Osric's slam into a wall or edge > Hesper's freeze > hero hurt. Each hero has 3 variants
  per trigger, with no back-to-back repeats. Only a living hero speaks.

## Files

- `src/content/data/story.json` holds the words. `src/content/story.ts` holds the schema,
  `validateStory`, and the scene-due rules (`sceneBeforeBattle` / `sceneAfterBattle` /
  `kickerFor`).
- `src/ui/story-card.ts` is the card and the seen store. `src/scenes/story.ts` is the scene
  wrapper. `src/main.ts` adds a `withStory` hook around `battle` and `toRun`.
- `src/ui/barks.ts` is the selector (`barkMoment`, `pickLine`) and the pill. `src/scenes/battle.ts`
  feeds it the settled events: one hook in `onSettled` and a `bark()` probe.
- `src/scenes/dev/story.ts` adds a `?scene=story&id=…&done=…` dev route for screenshots.
- e2e fixtures pre-mark every scene as seen (`STORY_SCENES`). A unit test keeps that list equal to
  `SCENE_IDS`.

## For the PM

A DECISIONS entry is suggested: "D-0xx Story: The Drowning Coast. Scenes between battles (once per
save, skippable) and barks in battle (top line, ignores input, 2.2 s). Words in story.json." The
records and epilogue in text.json still stand as written.
