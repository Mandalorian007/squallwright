# Morning report: the casual redesign (D-032, "Blizzardify")

**Live:** https://mandalorian007.github.io/squallwright/ (build ba4a40c)
**Rollback point:** git tag `pre-casual`

## What changed overnight
The goal was to keep the Into the Breach core and make everything around it forgiving, readable and casual. The full vision is in `docs/vision-casual.md`, and the research behind it is in `docs/research/casual-*.md`.

### Rules: forgiving by default
- **Hearts:** 10 hearts per run. Every house hit costs one. Winning a fight heals 2, or 3 for a clean win.
- **Losing:** a lost fight gives an unlimited **Try again**. A run is 7 fights.
- **Undo** and **Restart turn** can be used as often as you like.
- **Damage:** Lightning no longer hurts your heroes. Every ability deals +1 damage, so all three heroes kill, not just Wren.
- **Bosses:** each boss has its own rule that you can see, and each fight lasts about 3–5 turns.
- **Upgrades:** after a fight you choose from 3 upgrade cards plus a "+2 hearts" card.

### Controls: no hidden steps
- **Moving:** tap a hero, then tap a tile, and the hero moves.
- **Abilities:** tap the target, then tap it again to fire. Before you commit, chips show the result: damage, kills, "Saves house" and "Shields".
- **End turn forecast:** before you end the turn, the game says what the enemies will do ("If you end turn now: …"). It warns you if ending the turn would lose the fight.
- **Hint:**
  - It gives a full plan, for example "move Hesper to the glow, then use Rime on the dredger. Saves a house." It shows a glowing ghost and an arrow.
  - Step 2 appears by itself after you take step 1.
  - It knows each boss's trick, for example "The pool zaps 2 singers."
  - It never tells you to end the turn while you could still deal free damage. That count was 434 before and 0 now.

### Look: "Storm Carnival"
- **Layout:** designed portrait-first.
- **Board:** fills most of the screen. Tiles are 50–56 px, and nothing important is cut off on any of the 19 maps at 390 or 360 px wide.
- **Camera:** stays still; it no longer jumps every time you pick a hero.
- **Markers:** one marker per unit, plus a "NEXT TURN" label on the floor where an enemy will strike.
- **Target tiles:** filled in the hero's colour.
- **Intro cards:** a short card introduces each new enemy or weather, one per turn.
- **Ending:** winning the run gets confetti and a celebration.

## How it was checked
I tested lightly so most of the time went into building. Four rounds of build and fix ran, each started by a fresh "cold player" agent:

| Round | Cold player's main finding | Fixed in |
|---|---|---|
| 1 | Win check too slow; text too small; win screen cluttered | refine1 |
| 2 | Taps unclear; board too small; hints could hurt your own heroes | waves 2–3 |
| 3 | Full run in **~17 min, 18/21 stars, rated 7/10** for "would a casual player finish". Hint gave up too early. | wave 4 |

The full report from each cold player is in `docs/research/critic*-casual.md`.

Each wave was gated before going live:
- **Unit tests:** 1,028 pass.
- **Browser tests:** 245 pass at four phone sizes.
- **Live checks:** the live site was smoke-checked after each deploy, with the hub stubbed.

### Balance (200 full runs per bot)
| Bot | Runs won |
|---|---|
| strong | 100% |
| novice | 99% |
| casual | 92% |
| clueless (random-ish) | 74% |
| follows Hint only | 100% of fights |

## Known rough edges
- **Camera at 360 px:** on a 360 px-wide phone, picking a hero whose reach runs past the edge pans the board by up to about 28 px.
- **Final boss length:** it runs about 4.6 turns and occasionally goes past 5.
- **Maelstrom hint:** Hint knows the Maelstrom's "push them in" rule but almost never suggests it, because a good push rarely comes up.
- **Landscape win screen:** on landscape phones, the win screen drops its second story paragraph when the Discord line is showing.
- **Not seen live:** several wave 4 features passed tests but no one has seen them on the live site yet:
  - the weather card timing
  - the end-of-run celebration
  - step 2 waiting for an intro card to close

## Your decisions
1. **Fit and feel:** play a full run on your phone. Is this the right level of casual, or too easy?
2. **Hub play-time floor:** the hub's 600-second play-time floor for achievements may be too long now that fights are shorter. Lower it, or keep it?
3. **Discord Activity:** wrapping the game as an Activity and the portal checklist still need you.
4. **Rollback:** if the direction is wrong, the `pre-casual` tag holds the old version.
