# intro3: intro cards on first sight, weather cards, weather-change flash (refine3)

Row intro3 of docs/workstreams/_refine3.md: critic2 #7.

## Log

- 12-18. **Cards on first sight, battle 1 included.** The battle the tutorial teaches used to show no cards, and its
  kinds stayed unseen, so "New Drowned: Brine beetle" turned up a battle late, on the Dredger. Now that battle
  holds cards only while the tutorial is still teaching. Once every cue has had its line and none is up
  (`Tutorial.taught`), its cards show there. In practice that is the start of turn 2. Turn 3 with the line free
  also counts, in case a cue's moment never comes.
- **One card per settle, never stacked.** `createIntros().check(state)` queues new kinds. It shows the next one
  only when no card is up and no card has shown yet for that state, so a second card waits for the next settle
  and does not follow the first at once. A kind counts as seen only once its card is on screen. A queued card the
  player never saw stays due for the next battle.
- **A first card for each weather.** The keys are `weather:rain|gust|frost|squall|fog|calm`, with the kicker "New
  weather" in blue and one line each, for example Wind: "When you end the turn, everyone on the stripes slides
  1 tile. Let it shove the Drowned." Cards come in this order: bosses, then Drowned, then the weather on the chip.
- **Weather changes mid-battle.** When the chip's kind changes (not on the battle's first card), the chip pulses
  gold three times, with a ring held for 1.6 s and a static ring under reduced motion. After 0.9 s, once the
  "Your turn" sweep has gone, a gold ribbon reads "Now: Wind". Bot runs skip both. The code is in the new
  `src/ui/weather-flash.ts`.
- **Checked in the browser:** 390x844, fresh profile, `?scene=battle&seed=1` (sluice is the taught battle),
  NODE_ENV=development. The turn 1 cues ran with no card. On turn 2 the settles brought Spitter, then Beetle,
  then Rain, one at a time, with never two cards at once. Turn 4 brought the "Now: Wind" ribbon, the chip pulse
  and the Wind card. Turn 5 brought "Now: Rain". Screenshots are in `docs/design/screens/local/intro3/`
  (git-ignored).

### Hooks outside owned files
- `src/game/tutorial/tutorial.ts`: a read-only `taught` getter on `Tutorial`, plus one test.
- `src/scenes/battle.ts`: `checkIntros` gates on `tutorial.taught` instead of skipping the taught battle. It is
  also called when the cue line frees up without a settle (a tap on the last note). Added `noteWeather` in
  onSettled and a ribbon countdown in update().
- `tests/e2e/fixtures.ts`: `INTRO_KINDS` lists the six weather keys, so specs still start with every card seen.
  intro-card.test.ts now matches `[a-z:]+`.

### Gaps
- A weather-change ribbon and a first-time card can be up together for a moment. The ribbon sits at 30% height
  and the card is a bottom sheet, so they don't overlap, but it is busy for about 1 s.
- I added no coach line for the weather change (the critic offered one). The help line belongs to hud3, and the
  PM decision says one help line at a time, so the ribbon and chip pulse carry it.
