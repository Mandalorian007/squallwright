# The casual lens: making Squallwright friendlier without losing Into the Breach

Research note for the "Blizzardify" redesign. The owner's brief: Squallwright feels like Into the Breach, and it feels difficult. Keep the genre's foundations and make it accessible and casual, the way Heroes of the Storm did for Dota and League.

This note has three parts:

- **(a) Principles.** How Blizzard and similar studios made a hardcore genre casual, each with a concrete example.
- **(b) Proposals.** 24 specific changes for Squallwright, tagged with Impact, Effort, and the Into the Breach core each one keeps.
- **(c) Do not cut.** The parts of the genre that have to stay.

Sources: published design talks and postmortems (Dustin Browder and Kent-Erik Hagman on Heroes of the Storm, Ben Brode and Eric Dodds on Hearthstone, Jeff Kaplan on Overwatch, Subset Games on Into the Breach, Ubisoft Milan on Mario + Rabbids, Ben Brode and Second Dinner on Marvel Snap), plus common knowledge of how each game plays. It was read against `docs/design.md`, `docs/rules.md` (R-4, R-12, R-13, R-14) and the tuning notes in `docs/DECISIONS.md` (tune10, novice bot).

---

## Where Squallwright is hard today

A short diagnosis, so the proposals have something to aim at:

1. **One health bar for the whole run.** The storm-glass is 7 marks for 10 battles, and wins mend only +1 or +2 (R-12.2, R-14.2). An early mistake keeps costing you for 30 minutes. A loss ends the run, and only the first battle has a retry.
2. **The penalty is out of proportion to the mistake.** One missed beetle can mean a house hit, a glass mark gone, and the run shorter. Into the Breach softens this with Grid Defense, a chance that a building shrugs off a hit. We have nothing like it.
3. **Undo is narrow.** You can undo a move but not an ability (R-13.1), and you get one Stillwater rewind per battle (R-13.2). New players learn by trying an ability and seeing what happens, and right now a misread ability can't be taken back.
4. **A lot to hold in your head at once.** Each turn has telegraphs, an Almanac card that resolves before the enemies, friendly fire, Rime's "first unit or water in a line" targeting, Draft's 2-to-4 range, conduction, ice breaking chains, and Fog.
5. **Strict order of actions.** A wright that acts can't move (R-4.3). The tuning notes say the novice bot "acts before it moves", which is exactly the mistake new humans make too.
6. **Long sessions.** A run is about 40 minutes over 10 battles, which is long for a phone or a Discord Activity.
7. **Tuned close to the edge.** tune10 puts the strong bot at a median lowest glass of 1/7, and the novice bot wins 4.9 of 30 battles. Even good play ends a run barely alive.

---

## (a) Principles

### P1. Cut the hidden chores, keep the visible decisions

Heroes of the Storm removed last-hitting, denying, gold and the item shop. Those mechanics test practice and memorized build orders more than decisions made in the moment. What it kept was the core of the genre: lanes, towers, heroes with distinct kits, and teamfights. The idea was to get players into the fight sooner, with less homework.

Hearthstone did the same to Magic's mana. Magic makes you build a land base and sometimes loses you the game to mana screw. Hearthstone gives you one more crystal each turn, automatically, and the meaningful choice ("what do I do with 5 mana") stays.

*For us:* the targeting rules around Rime and Draft, friendly fire on your own wrights, and the "act ends movement" lockout are chores. Pushing, freezing and chaining are the decisions.

### P2. Share the fate, flatten the snowball

In Heroes of the Storm the whole team shares XP and levels, so one weak player can't fall behind alone and the team rises and falls together. There are no items, so a lead never compounds into a stomp you can't come back from. Map objectives (tributes, shrines, payloads) give the losing team a regular chance to swing the game.

*For us:* the run-wide glass is a snowball. One bad battle makes every later battle tighter. Battle-scoped stakes, generous mends, or comeback rewards flatten it.

### P3. Short, well-defined sessions

Heroes of the Storm matches run about 15 to 25 minutes, against 30 to 45 for Dota. Hearthstone games run about 10 minutes. Marvel Snap games are 6 turns and about 3 minutes, and you can Retreat to cut your losses. Clash Royale matches are 3 minutes. Into the Breach battles are 4 or 5 turns.

*For us:* our 5-turn battles are already right. The 40-minute run is the long pole. A Quick Run and a mid-run suspend fit a phone and a Discord Activity.

### P4. Fewer rules on the screen at once, introduced one at a time

Hearthstone launched with only minions, spells and weapons. It has no instant-speed responses on the opponent's turn: Secrets are the casual version, hidden but announced. Keywords like Taunt, Charge and Divine Shield are single words with one exact meaning, and each card is meant to be understood without a rulebook.

Pokémon teaches one type matchup at a time, and the game tells you about it: "It's super effective!" Later games print "Effective" on the move button itself.

Advance Wars brings in fog of war, COs and new unit types one mission at a time.

*For us:* six weather cards, five Drowned kinds, chasms, ice and conduction all show up within the first three battles. Pace them by region, and give each Drowned one keyword icon.

### P5. Make undo generous and turn mistakes into learning

Into the Breach lets you undo any move, and gives one Reset Turn per battle (more with some pilots and upgrades). Its Easy mode spawns fewer Vek.

Fire Emblem added Casual mode with no permadeath (New Mystery, Awakening, and every game since), then rewind tools: Mila's Turnwheel in Echoes, Divine Pulse in Three Houses, and the Time Crystal in Engage. These let you rewind several turns, a few times per battle.

Mario + Rabbids lets you switch to Easy mode at any time, with no penalty and no nagging.

*For us:* the engine is deterministic and already keeps past states (design.md, "Previews and undo for free"). Unlimited undo is almost free for us to build, and it is the biggest friendliness lever we have.

### P6. Show the consequence before the commit, in big friendly symbols

Advance Wars shows a damage forecast before you attack. Fire Emblem's battle forecast shows hit %, damage and crit side by side. Mario + Rabbids snaps hit chance to 0, 50 or 100% and draws cover as full or half shields. Into the Breach shows each enemy's attack before you act, and the result of your own attack before you commit.

Hearthstone puts a green glow on the cards you can play right now.

*For us:* we already preview everything (R-13.3). The gap is the summary. "This saves the mill", "This kills 2", and "2 houses will be hit if you end now" should be big, icon-led, and impossible to miss.

### P7. Reward everyone, and loudly

Overwatch has Play of the Game, end-of-match cards and the "on fire" meter, which praise contribution beyond kills. Hearthstone's cards thump onto the board and the board reacts to taps. Heroes of the Storm awards MVP and per-match medals for many kinds of play (most healing, most objectives, most damage soaked).

*For us:* a clean save, a chasm kill or a three-unit chain should get a callout, slow-mo and sound. The end-of-battle screen should praise something specific.

### P8. Lose gracefully and keep progress

In Into the Breach a lost timeline sends one pilot back with their XP. Defeat is framed as part of the story ("this timeline is lost, try another"). Hades does the same with death. Marvel Snap's Retreat lets you cap what a loss costs. Many mobile games make a loss a near miss with progress kept.

*For us:* a lost battle should cost something, but it shouldn't always delete 30 minutes. Lost runs should still unlock or log something: a page of the Almanac, a new map, or a record line on Stormwatch.

### P9. One clear goal on screen

Heroes of the Storm announces each map objective with a voice line and a timer ("The tribute is appearing!"). Overwatch shows a payload bar and a capture percentage. Into the Breach lists each battle's bonus objectives in a fixed panel.

*For us:* "Survive to turn 5 OR clear the shore" plus "Glass 5/7" should be one banner with progress pips, not something you infer.

### P10. Let the player choose the difficulty, with no shame

Mario + Rabbids lets you switch difficulty at any time. Into the Breach has Easy, Normal, Hard and Unfair. Fire Emblem's Casual mode carries no stigma. Triangle Strategy lets you change difficulty between battles. Celeste's Assist Mode is the best-known example of a fine-grained, opt-in assist menu.

*For us:* three difficulty presets, plus a couple of toggles, switchable between battles.

### P11. Thumb-first flow

Mobile hits (Clash Royale, Marvel Snap, Monument Valley) keep actions under the thumb and the next step obvious. The game moves the selection along for you and doesn't make you hunt for buttons.

*For us:* after a wright acts, auto-select the next one that can still act. Put the three wrights and their abilities in a bottom bar. When there is only one legal target, one tap confirms.

---

## (b) Proposals for Squallwright

Tags: **Impact** H/M/L (how much it lowers felt difficulty or confusion) · **Effort** H/M/L (rough cost in our codebase) · **Keeps:** the ITB core it protects.

The ones marked ★ are the recommended first wave: high impact and low-to-medium effort.

### Forgiveness and stakes

1. ★ **Undo anything this turn.** Every player action in the current player phase can be undone step by step, abilities included, from a big Undo button. The engine already keeps past states. Stillwater turns into the Standard/Hard-mode limit, not the casual default.
   *Impact H · Effort L · Keeps: deterministic previews, perfect information.*

2. ★ **Unlimited Stillwater on Breezy.** Reset Turn has no cap in the easy preset, stays once per battle on Standard (as now), and is off on Squall.
   *Impact H · Effort L · Keeps: the one-turn puzzle.*

3. ★ **Lamp shields on houses.** Each house starts a battle with one lit lamp. The first hit on that house puts out the lamp and costs no glass. Later hits drop the glass as now. This is a deterministic version of Into the Breach's Grid Defense, shown as a small glowing lamp icon on the house. A house with no lamp left is the real emergency.
   *Impact H · Effort M · Keeps: protect-the-town objective, telegraphed threats.*

4. ★ **Glass that forgives between battles.** On Breezy, every won battle refills the glass to full. On Standard, a win gives +2 and a clean win +3. Squall keeps today's +1/+2. This cuts the run-long snowball (P2).
   *Impact H · Effort L · Keeps: glass as the stakes inside a battle.*

5. ★ **Retry any battle.** Losing a battle offers "Try this battle again" once per region on Standard and every time on Breezy, from full glass for that battle. Today it is first-battle-only (design.md, "The first battle").
   *Impact H · Effort L · Keeps: run structure, the region route.*

6. **Downed wrights come back.** A wright at 0 HP is "washed ashore": out for the rest of this turn, back next turn at 1 HP on their deploy tile. "All three wrights down" stops being a loss condition; only the glass ends a battle. This is the Heroes of the Storm respawn.
   *Impact M · Effort M · Keeps: wright HP and positioning still matter.*

7. **Friendly fire can't knock out a wright.** Your own lightning, bumps and gusts take a wright down to 1 HP at most. Grounded stays in the upgrade pool as "your lightning skips wrights". Friendly fire stays on (it is part of the puzzle), but it can't end a run.
   *Impact M · Effort L · Keeps: friendly fire as a positional cost.*

### Clarity and readable feedback

8. ★ **Danger check before End Turn.** If the forecast shows any house hit or any wright downed, End Turn becomes a two-step confirm. The first tap pulses every threatened house and the attacker aiming at it, with a banner like "2 houses will be hit (−2 glass)". The second tap ends the turn. R-13.3's `forecastTurn` already has the data.
   *Impact H · Effort L · Keeps: telegraphed intent.*

9. ★ **Outcome badges on every preview.** While an ability is aimed, show two or three large icons above the board: "Saves the mill" (lamp), "Kills 2" (cross), "Hurts Osric" (signal). Advance Wars' damage forecast and Hearthstone's glow, in one strip.
   *Impact H · Effort M · Keeps: previews equal results (R-13.3).*

10. ★ **"Can still act" glow.** Wrights that still have a move or an action left glow softly in their coat colour, and the End Turn button grows brighter when everyone is spent. Hearthstone's green-border rule.
    *Impact M · Effort L · Keeps: three distinct wrights.*

11. **Threat lines, not just rings.** Draw each Drowned's attack as a short arc from the attacker to its target tile, with the damage number and a house icon when a house is the target. Today a ring sits on the tile and the player has to work out who made it.
    *Impact H · Effort M · Keeps: orange means incoming.*

12. **One keyword per Drowned.** Each enemy gets one icon keyword on its plate, Hearthstone-style: Shellback "Anchored", Siphon "Eats lightning", Spitter "Lobs", Tidecaller "Floods". Long-press shows a one-line card. No paragraph rules.
    *Impact M · Effort L · Keeps: varied enemies with counters.*

13. **Weather combo callouts.** When weather does something big, name it on screen the way Pokémon says "It's super effective!": "Soaked! Chains reach farther", "Gust shoved 2 into the chasm", "Frozen solid". A short line that teaches the system as it happens.
    *Impact M · Effort L · Keeps: weather as a third side.*

14. **Battle objective banner.** A fixed strip: "Hold until turn 5 ▢▢▣▢▢ or clear the shore (3 left)" next to the glass. This is Heroes of the Storm's always-visible objective.
    *Impact M · Effort L · Keeps: short, turn-limited battles.*

### Fewer rules at once

15. ★ **Pace the Almanac by region.** Reedwater draws only Calm and Rain. Gale Cliffs adds Gust, Rime Fens adds Frost, and Squall and Fog appear only in the Bay (or on Squall difficulty). Turn Fog off entirely on Breezy. Each region then teaches one weather, the way Advance Wars introduces one unit at a time.
    *Impact H · Effort L (deck JSON) · Keeps: weather forecast and resolution order.*

16. ★ **Threat budget.** Cap how many houses the Drowned can threaten in one turn: 1 on Breezy, 2 on Standard, uncapped on Squall. The AI's telegraph step picks a different target when the budget is spent. With fewer simultaneous problems, each turn stays a puzzle and stops being triage.
    *Impact H · Effort M · Keeps: telegraphed intent, enemy variety.*

17. **At most two Drowned kinds per regular battle** in regions 1 and 2. Bosses and the Bay can mix freely.
    *Impact M · Effort L · Keeps: enemy counters.*

18. **Simpler targeting: tap the target, not the direction.** Show every legal target of the armed ability as a large tappable marker on the unit or tile itself (Rime's "first unit or water" and Draft's 2-to-4 are worked out for you). When there is exactly one legal target, a single tap on the ability button aims it, and a second tap confirms.
    *Impact M · Effort L · Keeps: abilities and their exact rules (R-4.4); only the input changes.*

19. **Act before or after moving.** A wright may move after acting if they haven't moved yet this turn (still one move and one action). This removes the most common novice mistake (DECISIONS, novice bot "acts before it moves") without adding power. Mario + Rabbids is similarly loose about movement.
    *Impact M · Effort M (rules change, situation tests) · Keeps: one move and one action per wright.*

### Session and progression

20. ★ **Quick Run.** One region plus a mini-boss, 3 or 4 battles, about 12 to 15 minutes. It is the default "Play" on phones and in Discord. The full 10-battle run becomes "Campaign".
    *Impact H · Effort M · Keeps: the run, regions, upgrades.*

21. **Talent picks after every battle.** Heroes of the Storm gives a talent choice every few levels. Here, every won battle offers a pick of 1 of 2 small boons (e.g. "+1 Bolt range this region", "first Gust each battle pushes 2"), and the 6 upgrades stay the boss rewards. That's more frequent, small rewards and less waiting for the next charge core.
    *Impact M · Effort M · Keeps: upgrades that change verbs.*

22. **A lost run still leaves something.** Every run, won or lost, adds an Almanac page, a Stormwatch log line, and unlock progress (a cosmetic, a map, a lore page). The loss screen leads with what you did well ("You saved 11 houses and chain-killed 4"), then the one-line cause and the habit that prevents it (already in design.md).
    *Impact M · Effort M · Keeps: roguelite run stakes.*

23. ★ **Difficulty presets: Breezy, Standard, Squall.** These are bundles of 1, 2, 4, 5, 15 and 16 above, chosen at run start and changeable between battles with no penalty (Mario + Rabbids, P10). Breezy is the default for a first run, and the Daily Squall stays one fixed ruleset so scores are comparable.
    *Impact H · Effort M (mostly wiring presets) · Keeps: the full game on Standard/Squall.*

24. **Thumb flow.** A bottom bar holds the three wright portraits, the selected wright's ability buttons, Undo and End Turn. After a wright acts, the next one that can act is selected automatically. The whole turn can be played with one thumb in portrait or landscape.
    *Impact M · Effort M · Keeps: 8×8 board, two-tap confirms.*

### Suggested build order

1. **Day 1, the cheap high-impact wins:** 1, 2, 4, 5, 8, 10, 15, 23 (presets as config flags).
2. **Next:** 3, 9, 16, 18, 20.
3. **Polish:** 11, 12, 13, 14, 22, 24.
4. **Only after a playtest:** 6, 7, 19, 21, because they change core rules and need situation tests updated.

---

## (c) Do not cut: the genre's soul

These are what make it Into the Breach. Every casual change above leaves them alone, and none of them should be traded away for accessibility.

1. **Perfect information.** Every enemy attack, spawn and next turn's weather is shown before you act. Casual means showing more, never hiding more. Fog stays an advanced card.
2. **Previews equal results.** A preview never lies (R-13.3). Outcome badges and danger checks are built on it, so it can't get fuzzier.
3. **Positioning beats damage.** Push, pull, freeze, redirect, bump, chasm. The best turn should still be the one where the Drowned hit each other. Don't add raw damage to make the game easier.
4. **Protect the town, not the score.** Houses and the glass are the objective, and kills are a means to it. Lamp shields soften the cost of a hit, but a hit house is still the thing you're trying to prevent.
5. **The one-turn puzzle.** Three wrights, one move and one action each, against a visible threat set. Threat budgets lower the size of the puzzle. They don't remove the puzzle.
6. **Weather as a third side.** Forecast one turn ahead, resolved before the enemies, hitting everyone. Pacing it by region delays cards but doesn't remove them.
7. **Enemies hurt each other.** Bumps, chains and the Maelstrom eating its own. This is where the "aha" moments come from.
8. **Three distinct wrights.** Lightning, wind, frost. Each one's role should be readable at a glance. No generic heroes, no stat builds.
9. **Short battles with a clock.** 5 turns, or clear the shore. A battle that can't be stalled out is what keeps sessions short.
10. **Determinism and seeds.** Same seed, same storm. The Daily Squall and replays depend on it, and generous undo depends on it too.
11. **Friendly fire as a cost.** It can be capped (proposal 7) but not removed by default. Aiming lightning near your own wrights should stay a real decision.
12. **Meaningful run choices.** Region order, upgrade picks, mend-or-upgrade. Fewer, clearer choices are fine. No choices is not.

---

## One-line summary

Heroes of the Storm didn't make MOBAs shallower. It cut the homework, shared the stakes, shortened the session and put the objective on screen. For Squallwright that means generous undo, battle-scoped stakes, one weather lesson per region, fewer simultaneous threats, loud previews and a 15-minute Quick Run, while keeping perfect information, positioning over damage, and weather as a third side.
