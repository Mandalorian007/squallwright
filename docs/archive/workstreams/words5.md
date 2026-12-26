# words5: copy that agrees, intro cards (refine2)

Row words5 of docs/workstreams/_refine2.md: #4, #5, #6, #8, #9.

## Log

- 12-18. **#4 hearts agree.** How to play says "Every hit on a house costs one heart". The loss line names
  the last turn's house hits: "4 house hits on turn 4 took your last hearts. Tip: ...". In the result stats,
  "Houses hit" is now "Hearts lost" (it is the same number, since damage.ts takes one glass per house hit),
  and "Damage taken" is now "Hero damage", shown only when it is above 0.
- **#5.** The player-facing weather name Gust is now Wind (text.json `weather.gust`, words.ts
  weatherEffect/weatherShort, gale-cliffs intro, How to play card 4). Code ids are unchanged. How to play card 3
  is "Bolt, Gust, Rime". Unit tips and the Bolt/Rime ability text are plainer ("in a straight line").
- **#5/#6 intro cards.** The new `src/ui/intro-card.ts` holds `showIntroCard(kind)` and `createIntros`. A card
  shows once per profile for each Drowned kind (beetle, spitter, shellback) and boss (siphon, tidecaller,
  dredger, anchor, singer, maelstrom, engine). Bosses get the one rule plus "No turn limit. Take your time."
  It sits as a bottom sheet so the board stays visible; one tap anywhere (or Enter/Space/Escape) dismisses
  it. Seen kinds go in the engine save store, slot `intros`. Cards are skipped for bot runs and `?situation`.
- **#6.** The boss turn box says "no rush" (`BOSS_TURN_WORDS`) instead of "no limit". The Osric tip no
  longer promises chasms.
- **#8.** "Restart turn" now reads in full in the phone-portrait control row (aria and label already said it).
- **#9.** outcome.ts merges repeated clauses: "kills the beetle · kills the beetle" is now "kills 2 beetles",
  and "hits 2 beetles for 2" works the same way. Any other repeat shows as " ×n".

### Hooks outside owned files
- `src/scenes/battle.ts`: adds `createIntros` in enter() (not bot, not situation) and `intros?.check(s)` in
  onSettled. That is all.
- `src/ui/hud.ts`: the turn sub-label uses `BOSS_TURN_WORDS`, and the title text has a friendlier no-limit line.
- `src/ui/carnival.ts`: two phone-portrait CSS rules that show the " turn" half of Restart turn.
- `src/ui/outcome.ts`: `merged()` before the cap (#9).
- `tests/e2e/fixtures.ts`: an auto fixture seeds every intro as seen, so cards never block specs.
  Use `test.use({ introsSeen: false })` to see them. boss-turn and onboard1 specs updated for the new copy.

### Gaps (other lanes)
- The house threat badge still shows damage, not hearts (src/render, frame2).
- The run summary (view.ts) still says "Houses hit"/"Damage taken", and "+1 hearts" is in flow.ts (refine1).
- Phone landscape still hides " turn" on Restart turn (no room).
- The tutorial battle shows the beetle card on the first tap-through. That is intended, but hint2 may want
  to sequence it with the tutorial cues.
