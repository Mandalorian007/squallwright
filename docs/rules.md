# Squallwright: the exact rules

Status: **accepted (D-011), with D-019 to D-026 folded in.** Every choice the design left open is
listed in [§16 Proposed decisions](#16-proposed-decisions); P-01 to P-40 were accepted as written
(D-011). The region bosses (R-11.7 to R-11.7f) are the bosses lane's R-12.x proposals, accepted in
D-026, with the bosstune lane's amendments (the Anchor's two-way chain, R-11.7e; the spawn cycle and
cap, R-11.3b; D-026, "Boss tuning") folded in by the rules3 pass. Where this document and `src/rules/` disagreed at a pass, the code was taken
as the truth; the differences are listed in [`docs/archive/workstreams/rulesdoc.md`](archive/workstreams/rulesdoc.md)
and [`docs/archive/workstreams/rules3.md`](archive/workstreams/rules3.md).

Sources: [design.md](design.md) (canonical) and [situations.md](situations.md) (the nine test cases and
the boss scenarios). Types: [`src/rules/types.ts`](../src/rules/types.ts). Section ids (R-x.y)
are referenced from the types and the fixtures. A citation like `bosses.ts:lineIntent` names the file
under `src/rules/` and the function that implements the rule.

Words used precisely:

- **must / never** are rules. Numbers are exact.
- **Reading order** means by row (`y` ascending), then column (`x` ascending).
- **Direction order** means N, E, S, W.
- **Unit** means any wright or Drowned on the board. **Ally** and **enemy** are from the wrights' side.
- "**Turn**" is one full round: telegraph through round end. "**Your turn**" is the player phase.

---

## 0. The casual rules (D-032): read this first

The casual redesign changed the rules below. **Where this section and a later one disagree, this
section is the truth**, and so is `src/rules/`. The later sections still describe everything the
casual rules left alone. Sections marked "(retired by §0)" keep their text for a later hard mode.

**R-0.1 The town.** The storm-glass, shown to players as the **Town** with a house icon
(hearts18), holds 10 (`GLASS_MAX`, `run.ts`). Each house hit costs the town 1. A won battle repairs 2
(`MEND_WIN`), a clean one (no house hit) repairs 3 (`MEND_CLEAN`). A core spent on mending still
repairs 2 (`MEND_CORE`). Repair never goes above the max. Hearts (♥) are a hero's own HP only
(P-29: back to full next battle); the results name each hurt or downed hero. `starsFor(housesHit)` rates a won battle:
3 stars for no house hit, 2 for one, 1 for more.

**R-0.2 Move and act in any order.** Each wright has one move and one ability a turn, in either
order. A wright that has acted can still move if it has not moved (`battle.ts:canMove`). A frozen
wright can do neither.

**R-0.3 Undo anything, step by step.** The battle records every move, move undo and ability of the
turn in `turnActions`. `{ type: 'undo' }` restores the turn's start and replays every recorded
action but the last, so it steps back exactly one action, abilities included. It is legal in the
player phase while `turnActions` is not empty (`canUndoBattle`). It emits the `rewind` event with
`undone` set to the action it took back; a renderer resyncs from the returned state.
`{ type: 'rewind' }` (restart turn) restores the turn's start in one go, as often as the player
likes: the once-a-battle limit is gone, and `rewindsLeft` stays at 1 for old readers. `undoMove`
(R-13.1) still works and no longer cares whether the wright has acted. Nothing can be undone once
the turn has ended. R-13.2's limit is retired by this rule.

**R-0.4 Bolt shocks other wrights for 1** (kit17; was "Lightning never hurts a wright"). Wren's
Bolt deals **1** (`lightning.ts:BOLT_SHOCK`) to every *other* wright it reaches, direct or by chain,
on every map from the first battle on. Wren takes 0 from her own Bolt, and a Squall strike still
deals 0 to wrights (`damage.ts`, mod `grounded`). A frozen wright takes 0 (R-5) and a frozen unit
blocks the chain (R-7), so Rime on an ally is the counter; Gust nudging an ally out of the water is
the other. The preview shows the 1 like any other damage. Houses still take a friendly chain. The Engine's strikes still hurt wrights. The upgrade with the
id `grounded` is now **Long reach**: Bolt reaches 6 tiles instead of 4 (`abilities.ts:GROUNDED_REACH`).

**R-0.5 Ability damage** (kit11, D-033). Bolt 3. Gust hurls the first unit 1–3 away: it slams
for 3 and so does what it hits (R-4.4, R-6.7). Rime (kit17) freezes the first unit 1–4 away:
a Drowned takes **2** and is left frozen (it skips its attack; the next hit shatters it for +2); a
wright is frozen and shielded (it takes 0 this turn) but its turn ends.
The ability rows of R-4.4 and the Osric and Hesper rows of R-4.5 are the kit11 text.

**R-0.6 Osric has Gust only.** Draft is not in his kit. Its data and code stay, unused.

**R-0.7 Weather decks.** Rain, Gust and Frost in every region. The Bay adds one Squall. No Fog and
no Calm anywhere. Reedwater 4/3/2, Gale Cliffs 2/5/1, Rime Fens 2/2/4, Bay 3/3/2 plus the Squall.

**R-0.8 The Drowned.** No Siphon surfaces or starts on a map. Nothing gets mired
(`force.ts:MIRE`), and a frozen unit no longer slides when pushed (`force.ts:FROZEN_SLIDES`). Ice
tiles still slide what crosses them. A wounded boss no longer grows stronger
(`bosses.ts:WOUNDED_GROWS`): each boss keeps the one rule it shows from the first turn.

**R-0.9 The run is seven fights.** Each free region is one battle and its boss; the Bay is the
finale.

**R-0.10 Auto-deploy.** `autoDeploy(state)` places the wrights on deploy tiles and confirms, so the
battle starts at turn 1. It is deterministic. For each wright in turn it takes the free deploy tile
that scores best: about three tiles from the nearest Drowned, never next to one, nearer the houses,
not crowding another wright, and facing a Drowned no other wright already covers
(`battle.ts:autoDeployTiles`). Outside the deploy phase it returns the state unchanged. The player
can still swap tiles by hand where the screen offers it.

**R-0.11 Hint.** `suggestAction(state)` (`src/game/controller/bot.ts`) names one legal action for
the player phase, or `null` outside it. It is deterministic for a given state, suggests ending the
turn only when it finds nothing worth doing, and runs in a few milliseconds (measured 6 ms at worst on the test
machine, against a 50 ms budget).

**R-0.11a The Hint teaches, it never arms** (flow15, D-041). The first tap on Hint rings the hero
to use ("Try Wren. Tap Hint again to see where."); the second shows where and on what (the target
tile and a short line). Neither tap selects an armed action or confirms anything: the player still
taps the target and Confirm. A plan with no step says why in 10 words or fewer ("Every house is
safe. Tap End turn."), and a doomed hero points at Undo (`ui/hint.ts:describeHint`).

**R-0.12 The Hint's plan** (`src/game/controller/assist.ts:hintPlan`, refine3). The plan starts
from `suggestAction` and weighs a wright's health about the same as a house (`HURT_WEIGHT` 1 per
point, `WRIGHT_DOWN` 2 more for a knock-out). When the suggestion costs a wright health, or a
house is threatened and it saves none, every line (each ability, each move, each move then that
wright's ability) is searched; a line that saves more houses wins, and a costly suggestion gives
way to a line that saves as many houses at a lower net cost (kills and damage dealt count in its
favour: `KILL_WORTH` 1, `HIT_WORTH` 0.4 a point). A step that only hurts a wright is never
suggested. A step is offered when nothing is threatened, or when it saves a house, sinks a
Drowned or hurts one (so a boss fight goes on while a hit can't be stopped); otherwise the plan
says `safe` or `helpless`. A step plan carries `cost: {unit, damage}[]`: for each wright, the
health the step (and its follow-up) and the coming Drowned turn take from it, less what the
coming turn takes if the turn ended now. Empty means free.

**R-0.13 The upgrade offer** (`run.ts:offeredUpgrades`, refine3). The core screen offers three
upgrades (`UPGRADE_OFFER`): every upgrade shuffled by `${seed}/offer/${regionsDone.length}`, the
owned ones dropped, the first three kept, in id order. Only those are legal `pickUpgrade`s. Below
a full town, `mendGlass` (+2, `MEND_CORE`) is the fourth choice; `skipUpgrade` keeps the core. With
a second core, taking one moves the next upgrade in line onto the offer.

**R-0.14 Boss length** (refine3). Boss health is tuned so the novice bot finishes each boss in 3
to 5 turns (`node scripts/balance.ts`, the "Boss length" table): the Dredger 12 HP, each Choir
singer 7 HP. The Anchor (14) and the Maelstrom/Engine (8/6) were already in the band.
kit11 (D-033) shortened fights, so boss health went up again: the Dredger **17**, the Anchor
**20**, each singer **9**, the Maelstrom **8** and the Engine **8** (`units.json`). kit17 cut Rime's damage (5 → 2), and later tuning had pushed health to 21/24/9:
now the Dredger **16**, the Anchor **22**, each singer **7**; the Maelstrom and the Engine
stay **10**. Regular
battles surface more Drowned: `spawnSchedule` **[1, 1, 1, 0]** on every regular map (the Millrace
tutorial keeps [0, 1, 0, 0]). Where a later section gives an older HP, this line wins.
length12 (D-034) raised boss health again: the Dredger **21**, the Anchor **24**, each singer **9**,
the Maelstrom **10** and the Engine **10**. Reedbeds and Lantern Mere each start a Siphon at (7,0) so
one Bolt chain can't clear them on turn 1. The Millrace tutorial has six beetles and lasts two turns.
**Deploy safety:** every deploy tile is ground or wet ground. None is a chasm, water or ice, and none
is one weather push away from a chasm or water. No 2×2 block of deploy tiles, they span at least 3
rows or columns, and the first three never stack on screen (`starts.test.ts`, `stack.test.ts`).

**R-0.15 Battle length** (battles13, D-035). Regular battles last **4 turns** (`turnLimit = 4`)
with two telegraphed waves, on turns 1 and 2 (`spawnSchedule` `[1, 2, 0]`, or `[1, 1, 0]` on the
four gentlest maps); the final turn places none. The Millrace tutorial has no waves (`[0, 0, 0]`).
Boss maps are unchanged. This replaces R-0.14's `[1, 1, 1, 0]` schedule and R-12.3's turn 5.
**Amended by calm16 (R-10.1b):** turn 1 is the calm opening, so regular battles last **5 turns**
(`turnLimit = 5`) and every schedule leads with a 0 (`[0, 1, 2, 0]`, or `[0, 1, 1, 0]`): the same
two waves on turns 2 and 3 and the same four fighting turns. The Millrace tutorial stays at 4 turns
(`[0, 0, 0]`: Wren alone against two beetles, no waves, three fighting turns; its roster is the
tutorial lane's). `validate.ts` takes 4 or 5 (`BATTLE_TURNS`).
**Amended by stars18:** four Gale Cliffs maps (Windbreak, Needles, The Light, The Stair) run a
single wave on turn 2 (`[0, 1, 0, 0]`), and the other Gale Cliffs and Rime Fens regulars run
`[0, 1, 1, 0]`. Their houses moved away from the spawn edge and opening marks, so turn 2 is no
longer a guaranteed house hit. No goal or star rule changed.

**R-0.16 Stars and Easy** (battles13, D-035; `src/rules/goals.ts`). A won battle earns 1 star plus
1 per goal met. Regular: no house hit; win by turn N (the map's `starTurn`, else `turnLimit − 1`,
never before the turn after the last wave, and never before turn 2: calm16, R-10.1b). Boss and final: no house hit; no hero down
(`battleGoals`, `battleStars`, `starsInReach`, `battleAim`). The HUD, the result panel, the reward
screen and the run's star record all read these, which replace `starsFor` for the battle's
rating. **Easy** (`easyStart`, offered after a loss, not in the tutorial) is the same battle start
with `easy: true`: every wave's mark count is halved, rounded down (`marksThisTurn`), and marks
already on the board for that turn are trimmed to match. Turn limit, houses and goals are
unchanged; the next battle starts normal.

**R-0.16a Bonus goal** (depth24, D-087; `src/rules/bonus.ts`). Every battle map names one bonus
goal (`map.bonus`, required by the validator for non-dev maps): `quick` (win by turn N), `noHurt`
(no hero loses health or goes down), or a counted kill goal of `n` (1–3): `multiKill` (n Drowned
killed by one strike, n ≥ 2), `weatherKill`, `fallKill` (off an edge into a chasm), `bumpKill`
(a push into a unit), `crushKill` (a Drowned dies on a bump into another), `shatterKill`,
`chainKill` (Bolt's chain through water), `feedKill` (to the Maelstrom). Progress
(`battle.bonus`: count, done, failed) updates from each ability's and end turn's events
(`noteBonus`, pure); undo replays restore it. When a battle has a bonus, it replaces the third
goal: 1 star for the win, 1 for no house hit, 1 for the bonus. A state with no bonus (an old save
mid-battle) keeps the old goals. Max 72 and the unlock thresholds are unchanged; records keep
their best. The tutorial's battle keeps quick turn 3 and hides the bonus UI.

**The contract, exactly** (`src/rules/index.ts`, `src/rules/types.ts`):

```ts
GLASS_MAX = 10; MEND_WIN = 2; MEND_CLEAN = 3; MEND_CORE = 2; UPGRADE_OFFER = 3;
offeredUpgrades(content: Content, run: RunState): UpgradeId[]   // pure; the three on offer
starsFor(housesHit: number): 1 | 2 | 3
canUndo(state: GameState): boolean                    // pure; also rules.canUndo
autoDeployActions(state: GameState): Action[]         // pure; the deploys, then confirmDeploy
interface CasualRulesApi extends RulesApi {           // what createRules(content) returns
  autoDeploy(state: GameState): GameState;
  undoAction(state: GameState): GameState;            // unchanged copy when nothing to undo
  canUndo(state: GameState): boolean;
}
Action       |= { type: 'undo' }
GameEvent 'rewind': { type: 'rewind'; rewindsLeft: number; undone?: Action }
BattleState.turnActions?: Action[]                    // absent in old saves: read as []
suggestAction(state: GameState, rules?: RulesApi): Action | null   // src/game/controller
```

**Known stale text below.** The appendix walks (A to M) and the situation fixtures still show the
old numbers for the lines that turned on friendly fire, Draft, the Siphon or wounded bosses; the
tests mark those lines `STALE_D032`.

---

## 1. The board (R-1)

**R-1.1 Size.** Battles are 8×8. The situations are 6×6. Nothing in the rules depends on the size.

**R-1.2 Coordinates.** `(x, y)`: `x` is the column (0 = west), `y` is the row (0 = north). Maps are
listed north row first, so a map listing reads like a top-down plan.

**R-1.3 Directions.** N = (0,−1), E = (+1,0), S = (0,+1), W = (−1,0). "Down" in the situations means S,
"east" means E. Left of a direction is its counter-clockwise neighbour: left(N)=W, left(E)=N,
left(S)=E, left(W)=S; right is the opposite of left.

**R-1.4 Isometric orientation.** The renderer draws tile (x, y) at screen
`((x − y)·w/2, (x + y)·h/2)`. So (0,0) is the top corner of the diamond, +x (E) runs down-right and
+y (S) runs down-left, and N points up-right on screen. A map listing rotated 45° clockwise is the
screen view. (The rules never use screen space; this only fixes the convention for the board lane.)

**R-1.5 Distance and lines.** "Adjacent" means orthogonally adjacent (4 neighbours) unless the rule
says "ring". Distance is Manhattan unless the rule says Chebyshev. "In a line" means the same row or
column; "k tiles in direction d from P" is `P + k·d`.

**R-1.6 Bands.** A *band* is one full row (axis `row`, index = y) or one full column (axis `col`,
index = x). Weather cards act on bands.

---

## 2. Tiles (R-2)

| Kind | Legend | Walk | Conducts | Push into it | Notes |
|---|---|---|---|---|---|
| Ground (moss) | `g` | yes | no | enter | |
| Wet ground | `d` | yes | **yes** | enter | Ground with `wet > 0` (R-2.3) |
| Water (river) | `w` | yes (wading) | **yes** | enter; ground Drowned are **mired** | Sits lower than land (render only) |
| Ice | `i` | yes | **no, and blocks Arc** | enter, then **slide** | |
| Chasm | `c` | no | no | **fall**: dies, except fliers and bosses | Fliers may hover over it |
| Rock | `r` | no | no | **bump**: the pushed unit takes its bump (2 for a Drowned, 1 for a wright, R-6.2) | Indestructible |
| Mountain | `M` | no | no | as rock | Same rules as rock (P-14) |
| House | `h` | no | no | **bump**: the pushed unit takes its bump (R-6.2) and the house is hit | Indestructible; every hit costs 1 glass (R-12) |

**R-2.1 Occupancy.** At most one unit per tile. A size-2 unit occupies its 2×2 footprint. Units stand
only on ground, wet ground, water and ice (fliers also over chasm). Rock, mountain and house tiles never
hold units.

**R-2.2 Conducting tile.** A tile *conducts* iff it is water, or ground with `wet > 0`, **and** it holds
no frozen unit (an ice block) **and** it is not part of a boss footprint, unless that boss is
`conductive` (R-11.7b). Ice never conducts. (`state.ts:conducts`)

**R-2.3 Wetness.** Rain sets `wet = 2` on ground tiles. At the start of every weather step (R-10.4),
every ground tile with `wet > 0` loses 1; tiles reaching 0 dry out. So rain in turn N leaves the ground
wet for **your next two turns** (N+1 and N+2), matching "rows turn wet for 2 turns". A map `d` tile
starts at `wet = 2`. Flooding or digging a wet tile turns it to water and clears `wet`.

**R-2.4 Tile changes.** Water → ice (Rime, the Frost card, the Choir's frost song). Ground/wet →
water (a flood: the Tidecaller or the Choir; the Dredger's dig).
Ice is permanent for the battle. Nothing creates or removes chasm, rock, mountain or house.

---

## 3. Units (R-3)

**R-3.1 Fields.** Every unit has HP, max HP, a side, a size (1 or 2) and these flags from its
definition: **braced** (can't be pushed, pulled or slid), **flier** (no falls, no mire, no slides, may
hover over chasm), **boss**, **armor** (damage taken is reduced by this, minimum 0), **drinks
lightning** (Siphon), **freezable** (default true; false for the Engine and the Anchor) and **conductive** (bosses
only: the Dredger and the Choir, R-11.7b). State flags: **frozen** (R-8), **mired** (R-6.4),
**charge** (Siphon). Size 2 is the Maelstrom, the Engine and the Anchor.

**R-3.2 Death.** A unit at 0 HP or less dies at once and is removed from the board with its intent.
A Drowned removed by any cause (damage, fall, eaten) counts as a **kill**. A boss phase change is not a
death (R-11.8).

**R-3.3 Wrights down.** A wright at 0 HP, fallen or eaten is **down**: removed from the board for the
rest of the battle. It returns at full HP in the next battle. If all three wrights are down, the battle
and the run are lost (R-12.4). (P-29)

**R-3.4 Removal events** (D-019, PD-3). Every unit removed from the board emits `death` (with its side
and def), whatever the cause; a wright also emits `wrightDown` right after it.

---

## 4. Wrights (R-4)

**R-4.1 Stats.** Wren, Osric and Hesper each have **3 HP** and **move 3**. (P-03)

**R-4.2 Moving.** A move is up to 3 orthogonal steps. Steps may enter ground, wet ground, water and ice
(walking on ice never slides). Steps may pass through other wrights but never through Drowned or boss
footprints. The destination must be an empty walkable tile other than the start. The `move` event's
path is the BFS shortest path, expanding neighbours in direction order (first found wins).
Walking into water does not mire. Moving has no other effect (no hazards trigger on a walk), which is
why moves can be undone (R-13.1).

**R-4.3 Move and act.** Each wright may move once and act once per turn, in either order (R-0.2,
D-032). Both are optional, and moving never uses up the action; if no ability has a target from the new
tile, the help line says so before and after the move (truth15). You may interleave wrights freely (move Wren, act Osric, act Wren). A frozen wright can neither
move nor act. (P-04)

**R-4.4 Abilities.** One action = one ability use. The action names a target tile `(x, y)`.

| Ability | Wright | Target | Effect |
|---|---|---|---|
| **Bolt** | Wren | Any tile 1–4 tiles away in one of the 4 directions, not a house, rock or mountain. Units in between don't block (it falls from the sky). | Lightning **strike** for **2** at the target (R-7). |
| **Gust** (kit11, `style: 'hurl'`) | Osric | In each direction, the **first unit** 1–3 tiles away. Terrain, water and empty tiles don't stop the search. | A **wright** there is pushed 1 tile in d (an ordinary push and bump, so Gust still rescues). **Any other unit** is **hurled** in d (R-6.7) with impact 3 (4 with Headwind). Crosswind then pushes the flanks as before. |
| **Draft** | Osric | The tile of the **first unit** found 1–4 tiles away in direction d; it must be **2 to 4** away (an adjacent first unit makes that direction illegal). | A **Drowned** there first takes `damage(1, draft)` (the yank; a wright takes nothing, so Draft still rescues). Then, if it lives, pull that unit **up to 2 tiles toward Osric**, never into him: `min(2, distance − 1)` steps (a push in the opposite direction, R-6). Bumps and falls hurt as usual. (osric9) |
| **Rime** (kit17, `style: 'lance'`) | Hesper | In each direction, the **first unit** 1–4 tiles away (`abilities.ts:lanceTargets`). Water and terrain don't stop the lance. The direction is illegal if that first unit can't be frozen: already frozen, submerged, a boss (except the Anchor, R-11.7), or a Drowned that can't freeze. | **A Drowned:** it takes `damage(2, rime)` (not a shatter: it isn't frozen yet), then, if it lives, it is **frozen** (R-8): it skips its attack this turn and the next hit shatters it (+2). **A wright:** it is frozen (takes 0 from everything this turn, R-5) and its turn ends (`acted`); it thaws at round end. Glacier freezes the next unit behind the target too. |

Gust and Draft are both Osric's; he uses one of them per turn.

**R-4.5 Upgrades** (charge cores, R-14.3). Each changes exactly this:

| Upgrade | Wright | Exact effect |
|---|---|---|
| **Arc** | Wren | Chains may **jump one gap**: from a chain tile C, if the next tile n = C+d doesn't conduct and the tile after, m = C+2d, does, the chain continues to m. The gap n can't be ice, can't hold a frozen unit and can't hold a Siphon. Units on n are not hit. Jumps can repeat from any chain tile. Applies to every chain the squad's Bolt makes (not to weather or Engine lightning). |
| **Headwind** (id `headwind`) | Osric | kit11: a Gust slam deals **4** instead of 3 (`HEADWIND_IMPACT` +1). The Crosswind flanks still move 1 tile. Draft is unchanged. |
| **Crosswind** | Osric | After the line, Gust also pushes the unit on each tile **beside Osric**: the one at `Osric + left(d)` is pushed toward left(d), then the one at `Osric + right(d)` toward right(d). |
| **Splinter** (id `splinter`) | Hesper | When a frozen Drowned **shatters** (R-5 step 2), each other Drowned orthogonally next to its footprint takes `damage(1, shards)`. A frozen neighbour shatters in turn (and may splinter on); each shatter thaws, so this always ends. Replaces Shatter, which is now baseline (R-5). |
| **Glacier** | Hesper | kit17: the next unit behind Rime's target on the same line (any distance up to 4 from Hesper) is also hit as by Rime with `GLACIER_BITE` (1) damage: a Drowned takes 1 then freezes; a wright is frozen and shielded. |
| **Insulated** (id `insulate`, extra) | Wren | unlocks21: the squad's Bolt deals **0** to every wright it reaches (no `BOLT_SHOCK`, R-5 step 1). Drowned and the chain are unchanged. |
| **Gale** (id `gale`, extra) | Osric | unlocks21: Gust's max range is **+1** (`GALE_REACH`; 4 in kit11). Min range, damage and pushes are unchanged. |
| **Hoarfrost** (id `hoarfrost`, extra) | Hesper | unlocks21: Rime's own hit deals **+1** (`HOARFROST_BITE`; 3 in kit11). The Glacier bite behind stays 1. |

The squad owns upgrades, not individual battles: every upgrade bought stays for the run.

**Extra upgrades** (unlocks21, D-074) are not in the base pool. A standard run started with them
(`RunState.extras`, earned by total stars, `content/data/unlocks.json`) adds them to the pool its
offers shuffle from; a run without them offers exactly as before. The daily never has them.

---

## 5. Damage (R-5)

`damage(U, base, source)` resolves in this order:

1. **Grounded:** if U is a wright and the source is `squall`, or `bolt` with base 0 (Wren's own Bolt,
   R-0.4) → amount 0. Other wrights take `BOLT_SHOCK` (1) from a Bolt.
2. **Frozen:** if U is frozen: if U is a Drowned it **shatters**: amount = base + 2 and U thaws after
   this hit (baseline, no upgrade needed). A frozen wright takes 0 (the ice shields it).
3. **Armor:** amount = max(0, amount − armor). **Skipped on a shatter** (depth18): the ice cracks the
   shell, so a frozen Shellback takes the full base + 2.
4. HP −= amount. Emit `damage` (with `mods`), then `thaw` (shatter), then `death`/`wrightDown` if HP ≤ 0.
5. **Splinter** (upgrade, R-4.5): if U shattered, each Drowned next to it takes `damage(1, shards)`.

Lightning that reaches a Siphon never calls `damage`: it feeds it (R-7.4).

**Damage numbers:** Bolt 2 · Gust 1 (first unit) · Draft 1 (Drowned only) · Rime 2 (Drowned only) ·
Splinter shards 1 · Squall strike 2 · Engine strike 2 · bump 2 to a Drowned, 1 to a wright or a boss ·
spawn block 1 · Drowned attacks per §11. Any hit on a frozen
Drowned is +2 (shatter). A house is never "damaged": it is **hit** (R-12.1).

**R-5.1 Damage events** (D-019, PD-4). `mods` lists `grounded`, `frozen` or `shatter` when that step
applied, and `armor` only when armor reduced a positive amount. When a Maelstrom hit would kill it, the
`damage` event shows `hpAfter 0` and is followed by `bossPhase` (new def and HP, intent cleared,
thawed) instead of `death` (R-11.8).

---

## 6. Push, pull, slide, bump, fall (R-6)

All forced movement (Gust, Crosswind, Draft, weather Gust, the Anchor's drag) uses one procedure,
`forcedMove(U, d, steps, cause)` (`force.ts:forcedMove`). Causes: `gust`, `crosswind`, `draft`,
`weather`, `slide` and `drag` (`Cause` in `types.ts`; `move` is a wright's own walk):

1. If U is braced → `pushResisted` (braced). If U is a boss → `pushResisted` (boss). Stop. A frozen
   unit does **not** resist: it moves as an ice block (R-6.6).
2. Repeat:
   1. `to = U + d`. If `to` is off the board → `pushEdge`, stop. **Edges stop a push with no damage.**
   2. If `to` holds a unit V:
      - V is a Maelstrom in phase 1 → U is **eaten** (`eaten`, then death / down). Stop.
      - Otherwise **bump**: `bump` event, `damage(U, b(U), bump)`, then `damage(V, b(V), bump)`.
        V does not move. Stop. `b(X)` is **2 for a Drowned** and 1 for a wright or a boss (osric9).
        (Either one, if a frozen Drowned, shatters for 2 + 2 = 4 under R-5.)
   3. If `to` is rock or mountain → `bump`, `damage(U, b(U), bump)`. Stop.
   4. If `to` is a house → `bump`, `damage(U, b(U), bump)`, then the house is **hit** (R-12.1). Stop.
   5. U enters `to` (`push` event, with cause `slide` if this step is a slide).
   6. Chasm and U is not a flier → `fall`, U dies. Stop.
   7. Water, U is a ground Drowned (not flier, not boss, not frozen) → U is **mired** (`mired`) and
      **the move ends there**: the water holds it, whatever steps are left.
   8. U is frozen, or the tile is ice and U is not a flier → the next iteration is a **slide**: it
      does not use up a step and continues in d until U is stopped (a frozen unit) or enters a
      non-ice tile (anyone else).
   9. Otherwise, one step is used. If no steps remain, stop.

**R-6.0 Slides** (D-019, PD-1). Sliding across ice doesn't use one of the push's steps: a 1-step push
onto ice keeps going until it leaves the ice or is stopped. Each tile slid emits `push` with cause
`slide`.

**R-6.1 No chain pushes.** A pushed unit never pushes another; it bumps it.

**R-6.2 Bump damage.** A bump deals **2 to a Drowned** and **1 to a wright or a boss** (osric9: collisions
are Osric's kill engine). The moving unit takes its hit first, then the obstacle. Either may die.

**R-6.3 Multi-unit pushes** (Gust line, weather Gust) resolve one unit at a time, **leading unit first**
(farthest from Osric; for weather, farthest along d), each to completion, so a whole row slides together
and a blocked leader is bumped by the unit behind it.

**R-6.4 Mired.** A ground Drowned pushed or pulled into water is mired and stops on that tile (step 7):
at the next telegraph it does not move (it still picks a target from where it stands), then the flag
clears (`unmired`). Wrights, fliers, bosses and frozen units are never mired. Walking into water never
mires.

**R-6.5 Fliers** (the Siphon) can be pushed and pulled, never fall, never slide on ice, never mire.

**R-6.7 Hurl** (kit11, `force.ts:hurl`, Gust only). The unit moves tile by tile in d with **no
step limit** until something stops it. Every stop is a **slam**: `impact` to a Drowned (a boss
too), 1 to a wright.

1. **Can't be moved** (braced or boss): `pushResisted`, then it takes its slam where it stands
   (armor applies).
2. **Next tile is off the board:** `pushEdge`, then it takes its slam.
3. **Next tile holds a unit V:** a phase-1 Maelstrom **eats** it. Otherwise `bump`: it takes its
   slam, then V takes its slam. V doesn't move.
4. **Next tile is rock or mountain:** `bump`; it takes its slam.
5. **Next tile is a house:** `bump`; it takes its slam, then the house is **hit**.
6. **Otherwise it enters the tile** (`push`, cause `gust`). Ice and water don't stop it. On a
   **chasm**, a non-flier **falls**.

A frozen Drowned that takes a slam shatters (+2, R-5). A hurled unit never pushes another (R-6.1).
Weather Gust is unchanged: a 1-tile push with ordinary bumps.

**R-6.6 Ice blocks slide.** A frozen unit (Drowned or wright) that is pushed, pulled or dragged slides
like a puck: it doesn't stop on its own until it bumps something, leaves the board edge (stops,
`pushEdge`) or falls into a chasm. It isn't mired by water. When it bumps, R-5 applies: a frozen
Drowned shatters (2 + 2 = 4), a frozen wright takes 0, and the obstacle takes its bump as usual (2 for a
Drowned, 4 if it is itself a frozen Drowned, 1 for a wright or a boss).

---

## 7. Lightning: strikes and chains (R-7)

`strike(T, damage, source)`; source is `bolt`, `squall` or `engine`:

1. Emit `strike`.
2. If T holds a non-frozen lightning-drinker (Siphon) → it is fed (R-7.4). Stop.
3. If T does not conduct (R-2.2) → if a unit is on T, `damage(unit, damage, source)`. Stop.
4. Otherwise build the **chain**: breadth-first from T over orthogonally adjacent conducting tiles,
   expanding tiles in queue order and neighbours in direction order. Each newly reached tile emits a
   `chain` segment `{from, to, depth, jump}`. A tile holding a Siphon is reached (and joins the chain)
   but **is not expanded**: the chain dead-ends there. With Arc (bolt only), a tile also tries a
   one-tile jump in each direction where the plain neighbour failed (R-4.5).
5. When the chain is complete, walk the reached tiles in the order they were reached: a Siphon is fed;
   any other unit takes `damage(unit, damage, source)`. Deaths happen as they come; the chain's tile
   set was fixed in step 4, so deaths don't change it.

**R-7.1 Who it hits.** Everyone on the chain: Drowned, wrights (friendly fire, Wren included) and the
target tile's unit. Each unit is hit at most once per strike.

**R-7.2 What breaks a chain.** Non-conducting tiles, ice, frozen units (ice blocks) and the
footprints of bosses that aren't `conductive`. Siphons stop it on their tile.

**R-7.3 Bosses.** A strike on a boss footprint tile hits the boss once. Boss footprints don't
conduct, with one exception: a `conductive` boss (the Dredger, the Choir's singers) conducts exactly
as the tile under it does, so a chain reaches it and runs on through it (R-11.7b). A strike on a
conductive boss standing on dry ground hits only that boss. (`state.ts:conducts`,
`lightning.ts:strike`)

**R-7.4 Siphon feeding.** A fed Siphon takes no damage and gains 1 charge (max 2) (`siphonFed`). Its
telegraphed attack damage is always `1 + charge` and updates live, so the board shows it. After it
attacks, its charge returns to 0. A frozen Siphon is an ice block, not a drinker.

**R-7.5 Grounded** (kit17): Wren's Bolt deals 1 to other wrights and 0 to Wren; a Squall strike
deals 0 to wrights; Engine lightning hurts them in full (R-0.4, R-5).

**R-7.6 Strike origin** (D-019, PD-10). `strike.from` is Wren's tile for Bolt, the Engine's tile for
Engine strikes and `null` for Squall.

---

## 8. Freezing (R-8)

**R-8.1 Frozen** (from Rime, the Frost card or the Choir's frost song) means: a frozen **wright** takes
no damage; a frozen **Drowned** takes +2 from the next hit and thaws (shatter, R-5). A frozen unit
**slides** when pushed, pulled or dragged (an ice block, R-6.6), can't be eaten by the Maelstrom,
skips its attack (`attackSkipped`), can't move or act (wrights), and its tile does not conduct. A unit whose definition says `freezable: false` (the
Engine and the Anchor) is never frozen by any of the three (`state.ts:canFreeze`).

**R-8.2 Thaw.** All frozen units thaw at **round end** (after surfacing). So a freeze in your turn or in
the weather step lasts through that turn's Drowned attacks. A shatter thaws on the hit that shatters.
Exception: a wright frozen by the Choir's frost song (R-11.7f) does not thaw at that round end. It
stays frozen through the next player turn and thaws at the round end after it (`Unit.iceHolds`).

**R-8.3 Freezing a wright** is legal: it shields that wright through the Drowned step but it can't act
or move for the rest of your turn.

**R-8.4 Rime on a wright** (D-019, PD-13). A wright frozen by Rime also counts as having acted this
turn.

---

## 9. The Almanac (R-9)

**R-9.1 Cards.** Each card is rolled when drawn (R-9.4) and shown with every tile it will touch.

| Card | Footprint | Resolves in the weather step |
|---|---|---|
| **Rain** | 1 band (axis row or col) | Ground tiles in the band get `wet = 2` (`wet` event). Other tiles unchanged. |
| **Gust** | 1 band and a direction d; E/W act on a row, N/S on a column | Every unit in the band is `forcedMove(U, d, 1, weather)`, leading unit first (farthest along d; ties by the other axis ascending). Braced and boss units resist; a frozen unit slides as an ice block (R-6.6). The card does no damage of its own. |
| **Frost** | 1 band | Water tiles in the band become ice (`tile`). A non-flier, freezable unit standing on such a water tile is frozen (`freeze`, cause frost). Fliers over water are not frozen. Unlike the Choir's song (R-11.7f), the card has no boss exception: it freezes a singer's water and the singer. |
| **Squall** | 3 marked tiles | In mark order, `strike(mark, 2, squall)` (chains, R-7). |
| **Fog** | 1 of this turn's spawn marks | Nothing in the weather step. While Fog is posted, that mark is **hidden** (R-11.3). |
| **Calm** | none | Nothing; sets `wideNext` (R-9.3). |

**R-9.2 Weather hits everyone.** Wrights, Drowned and bosses alike (the rules above say who resists).

**R-9.3 Calm.** The next card drawn after a Calm resolves is **wide**: 2 bands instead of 1 (the
rolled band b and b+1, or b−1 if b is the last band), 6 Squall marks instead of 3, 2 hidden marks
instead of 1. A Calm drawn while `wideNext` is set does nothing more (no stacking; the flag stays for
the next non-Calm card).

**R-9.4 Rolling a card** (all draws from `rng.weather`, in exactly this order):

- **Rain:** axis = pick([row, col]); b = int(0, size−1).
- **Gust:** d = pick([N, E, S, W]); axis = row if d is E/W, else col; b = int(0, size−1).
- **Frost:** axis = pick([row, col]); eligible = bands on that axis containing water; if none, the
  other axis; b = pick(eligible), or int(0, size−1) if no water anywhere.
- **Squall:** candidates = tiles in reading order that are not house, rock, mountain or chasm;
  shuffle, take the first 3 (6 if wide).
- **Fog:** candidates = indices of this turn's spawn marks; shuffle, the first 1 (2 if wide) become
  hidden. No marks → nothing hidden.
- **Calm:** no draws.

**R-9.5 The deck.** At battle start the deck is the region's card list expanded in list order (e.g.
Rain ×4 then Gust ×3 …) and shuffled with `rng.deck`. Each turn's almanac step draws the top card.
If the deck is empty, the discard is shuffled (`rng.deck`) to form a new deck (`reshuffled: true`).
A card goes to the discard after it resolves.

**R-9.5a Map overrides** (D-015, D-019 PD-15). The deck and the enemy pool come from the battle setup
if given, else from the map if it has its own, else from the region.

**R-9.6 Default decks** (content, proposed):

| Region | Rain | Gust | Frost | Squall | Fog | Calm |
|---|---|---|---|---|---|---|
| Reedwater | 4 | 3 | 2 | 1 | 1 | 2 |
| Gale Cliffs | 2 | 5 | 1 | 2 | 1 | 2 |
| Rime Fens | 2 | 2 | 4 | 1 | 2 | 2 |
| Drowned Bay | 2 | 2 | 2 | 2 | 2 | 2 |

The M1 battle uses Rain, Gust, Frost and Calm only (Reedwater deck minus Squall and Fog).

---

## 10. Turn order (R-10)

**R-10.1 Battle start.** `newBattle` places the map's terrain and Drowned (order numbers 1, 2, … in map
order) and builds the deck. Phase **deploy**: each wright is placed on a distinct deploy tile (`deploy`
action; wrights start on the first three deploy tiles). `confirmDeploy` emits `battleStart` and begins
turn 1. (P-36) Placing a wright on a tile another wright holds swaps the two (two `deploy` events)
(D-019, PD-8). A mid-battle `start` (situations) gives the Drowned order numbers in listed order
(PD-14).
**Amended by calm16 (R-10.1b):** only the map's **bosses** are placed as Drowned at the start. Every
other map Drowned is an **opening spawn mark** on its tile (`SpawnMark.opening`, never hidden).

**R-10.1a Battle roster** (roster16). `BattleSetup.roster` names the heroes in a battle (kept in
WRIGHT_IDS order; absent or empty means all three). Only those heroes are placed, on the first deploy
tiles in that order; `BattleState.roster` records the list when it is short of three, and absent
heroes are simply not on the board: no actions, no HUD card, not counted in "Heroes down". Every
battle but the tutorial run's first two has all three.

**R-10.1b The calm opening** (calm16). Turn 1 after `confirmDeploy` is a free set-up turn
(`battle.calm`, `isCalmTurn`). Nobody telegraphs (a boss stands still, with no intent). Turn 1's
schedule places no wave marks (every regular schedule leads with 0, R-0.15). Wrights move and act as
usual: a wright on an opening mark blocks it (R-10.4 step 6, 1 damage). `endTurn` clears `calm`.
The weather resolves, then the turn **has no Drowned step** (no `step drowned` event: nothing had an
intent), and then the opening marks surface with any other marks (step 6, in placement order, so the
map's order numbers are kept). Turn 2 telegraphs as usual. Situations and other mid-battle starts
have no calm turn. Easy (R-0.16) never trims opening marks. Undo, rewind and the forecast replay
the same code, so `calm` lives in the turn's snapshot.

**R-10.1c Practice Drowned** (pace17). A map unit may carry `practice: true` (content validation:
true or absent). Like a boss, a practice Drowned is placed as a Drowned at the start, not as an
opening mark, and its `Unit.practice` is set. On the calm turn it stands still with no intent (R-10.1b),
a target for a new hero's trick; from turn 2 it is an ordinary Drowned (the flag only names it).
The tutorial's calm-turn practice lines point at the living practice Drowned while `battle.calm`
holds (`tutorial/cues.ts:practiceTargets`).

**R-10.2 Beginning turn t:**

1. **Telegraph** (`step telegraph`). Bosses first (by order), then the other Drowned by order. Each one,
   in turn, sees the positions of the ones before it:
   - mired → doesn't move, clears mired (`unmired`);
   - otherwise moves and chooses its intent by R-11.2 (`enemyMove`, `intent`).
   Then **spawn marks** are placed for this turn (R-11.3; none on the final turn). On the calm
   opening turn (R-10.1b) nobody telegraphs; the marks are still placed.
2. **Almanac.** Draw and roll the card (R-9) and apply Fog hiding. The events come out in this order:
   `spawnMarked` (the visible marks only, R-11.3a), then `step almanac`, then `almanacDraw`.
   (`battle.ts:beginTurn`)
3. **Your move** (`step player`). Every wright's moved/acted flags reset. `turnStart` is snapshotted.

**R-10.3 Your move.** Any number of `move`, `undoMove`, `ability`, `undo` and `rewind` (unlimited
since D-032), then `endTurn`. Nothing happens on its own in this phase.

**R-10.4 `endTurn`:**

4. **Weather** (`step weather`). Wet ground dries by 1 (`dry` for tiles reaching 0). Then the posted
   card resolves (`weather`, then its effects). The card goes to the discard. A Calm sets `wideNext`
   (`calm`).
5. **The Drowned act** (`step drowned`; skipped on the calm opening turn, R-10.1b). Bosses first (by order), then the others by order. Each living
   Drowned with an intent: if frozen → `attackSkipped`; otherwise its intent resolves (R-11.2).
   **Final turn:** if `turnLimit > 0` and `turn = turnLimit`, the battle is **won** now (`battleWon
   survived`): no surface, no round end. A boss-defeat win (R-12.3) is checked after the weather, the
   Drowned and the surface steps. (`battle.ts:endTurn`)
6. **Surface** (`step surface`). Each mark in placement order: if any unit occupies the tile, that unit
   takes `damage(1, spawnBlock)` and the spawn is cancelled (`spawnBlocked`); otherwise a new Drowned of
   the mark's kind appears (`surface`, order = next order number, no intent until the next telegraph).
   Hidden marks surface the same way. Marks are then cleared.
7. **Round end** (`step roundEnd`). Every frozen unit thaws (`thaw`).
8. Begin turn t+1 (R-10.2).

**R-10.5 Stopping.** A house hit that empties the glass, or the third wright going down, ends the
battle **immediately** as lost: nothing after it resolves, in that action or that step. A boss-defeat
win (R-12.3) is checked after each action and each step. Loss is checked first.

**R-10.6 Order numbers.** Drowned act in ascending `order` within their group; the board shows each
intent's number. Surfaced Drowned get the next numbers, in mark order.

---

## 11. The Drowned (R-11)

**R-11.1 Stats.** The numbers live in `src/content/data/units.json`; this table matches it.

| Drowned | HP | Move | Attack | Flags |
|---|---|---|---|---|
| Brine beetle | 3 | 3 | melee 1 (one adjacent tile) | |
| Spitter | 3 | 2 | lob 1 at any tile 2–4 away (Chebyshev), over units | |
| Shellback | 3 | 2 | melee 2 | braced, armor 2 |
| Siphon | 2 | 3 | melee 1 + charge | flier, drinks lightning |
| Tidecaller | 2 | 2 | flood a 2×2 with a tile within 3 (Chebyshev) | |
| Harpooner (enemies21) | 3 | 2 | `line` of 3 for 1, drags 1 (a hook) | hardy on the Gale Cliffs |
| Raker (enemies21) | 3 | 3 | sweep 1 (the facing tile and both beside it) | hardy in the Rime Fens |
| **The Maelstrom** (boss) | 10 | 0 | pull (R-11.8) | size 2, braced, boss |
| **The Engine** (boss, phase 2) | 10 | 0 | 3 lightning strikes for 2 | size 2, braced, boss, can't be frozen |
| **The Dredger** (Reedwater boss, R-11.7d) | 12 | 3 | `line` of 4 for 1, digs ground to water | boss, conductive |
| **The Anchor** (Gale Cliffs boss, R-11.7e) | 14 | 0 | `line` of 4 for 1, drags 2, thrown both ways (a chain) | size 2, braced, boss, can't be frozen |
| **Choir singer** (Rime Fens boss ×3, R-11.7f) | 7 | 0 | flood a 2×2 within 1; frost song on even turns | braced, boss, conductive |

**R-11.2 Intents and how they resolve.** Signal orange on the tiles they will hit.

- **melee** `{dx, dy}` — relative: it **moves with the unit**. Hits the tile `unit + (dx,dy)` (nothing if
  off the board). This is why pushing a beetle makes it "swing at grass".
- **sweep** `{dx, dy}` (enemies21) — relative like melee. Hits `F = unit + (dx,dy)`, then the two tiles
  beside F across the swing, `F − (|dy|,|dx|)` then `F + (|dy|,|dx|)`, each for `damage` (off-board
  tiles dropped). A north or south swing runs along the row, an east or west one down the column.
  Size 1 only (validated). (`drowned.ts:intentTiles`, `drowned.ts:attackUnit`)
- **lob** `{x, y}` — fixed tile: moving the spitter **doesn't change its aim**.
- **flood** `{x, y}` — fixed 2×2: in reading order, a house is hit (cause `flood`); ground (wet or
  dry) becomes water. Units on the tiles take nothing and are not mired. A flood with `frost` set is
  the Choir's frost song instead (R-11.7f).
- **pull** — the Maelstrom eats every unit in its ring (R-11.8).
- **line** `{dir, length, damage, dig}` — relative: tiles `origin + k·dir`, k = 1..length on the
  board. The origin is the unit's tile; for a size-2 unit it is the footprint corner on the side the
  line leaves from (R-11.7c). Each in order: a unit takes `damage(attack)`, a house is hit; then, if
  dig, ground becomes water. A line with `drag` set is the Anchor's chain instead (R-11.7e); with
  `both` also set the chain runs both ways along `dir`'s axis, and the intent's tiles are `dir`'s
  tiles followed by the opposite direction's.
  (`drowned.ts:lineTiles`, `drowned.ts:intentTiles`, `drowned.ts:attackUnit`)
- **strikes** `{tiles}` — fixed: `strike(tile, 2, engine)` for each, in order.

A melee/sweep/lob/line hit on a tile with a unit damages that unit whatever its side: **Drowned hit each
other.** On a house it is a house hit. On an empty tile nothing happens.

**R-11.3 Spawn marks.** At each telegraph with `turn < turnLimit` (or every turn when `turnLimit = 0`),
`k = spawnSchedule[turn−1]` marks are placed (past the schedule's end, and the cap: R-11.3b). Nothing
is placed, and nothing is drawn from `rng.spawn`, when k ≤ 0, the enemy pool is empty or there is no
candidate tile (`drowned.ts:placeSpawnMarks`).
Candidates are spawn-zone tiles in reading order that are ground or wet, empty and unmarked; they are
shuffled with `rng.spawn` and the first k taken. Each mark's kind is `pickWeighted(rng.spawn,
enemyPool)`, drawn mark by mark after the tiles. Marks show where, not what. Fog hides marks (R-9.1):
a hidden mark is not drawn and not forecast, but surfaces and blocks as usual. Fog never hides an opening mark
(R-10.1b).

**R-11.3a Spawn mark timing** (D-019, PD-5). Marks are chosen in the telegraph step but `spawnMarked`
is emitted after the card is drawn, so it lists only the marks Fog leaves visible. It is skipped when no
mark is visible.

**R-11.3b Spawn cycle and cap** (bosstune; both optional map fields, copied into the battle state).

- **Past the schedule's end** (`turn > spawnSchedule.length`): if the map has a `spawnCycle`, k is
  `spawnCycle[(turn − 1 − spawnSchedule.length) mod spawnCycle.length]`. Without one, a boss or
  final battle repeats the schedule's last entry and a regular battle places 0 (an empty schedule
  is always 0). Content validation allows `spawnCycle` on boss and final maps only. The mill-dam
  uses schedule `[1]` and cycle `[1, 1, 0]`. (`drowned.ts:marksThisTurn`)
- **`spawnCap`**: k is cut to `spawnCap − n`, where n is the non-boss Drowned on the board plus the
  marks already on it. Bosses never count. So the cap is a ceiling on living plus marked adds. The
  blowhole uses schedule `[1]` and cap 1: one add at a time. (`drowned.ts:placeSpawnMarks`)

**R-11.4 Telegraph AI.** Deterministic, seeded only for ties. For each Drowned U:

1. **Destinations** R: tiles reachable in ≤ move steps (BFS like R-4.2, but Drowned may pass through
   Drowned and never through wrights; fliers may also cross and stop over chasm), plus U's own tile.
   Mired, immobile (move 0), size-2 and frozen units have R = {own tile}. (`drowned.ts:destinations`)
2. **Options** at each destination D (D in reading order, then option order):
   - melee: the 4 adjacent tiles in direction order (on the board);
   - sweep: the 4 directions in direction order whose facing tile is on the board;
   - lob: every tile at Chebyshev distance 2–4 from D, reading order;
   - flood: every on-board 2×2 (by top-left, reading order) with a tile within Chebyshev `reach` of D
     (3 for the Tidecaller, 1 for a singer); flagged as a frost song on a singer's even turns
     (R-11.7f);
   - line: the 4 directions, built by `bosses.ts:lineIntent` (the wounded growth, R-11.7a); a chain
     thrown both ways (R-11.7e) has two options instead, `N` (the column) and `E` (the row);
   - pull: one option; strikes: see R-11.8.
   (`drowned.ts:optionsAt`)
3. **Value V** of what an option hits, summed over its tiles:
   house **+10**, wright **+6**, another Drowned or a boss **−10**, empty **0**.
   Flood adds **+1** per ground tile it turns to water and **+2** per wright standing in it (instead of
   +6, as floods don't hurt). Dig adds **+1** per ground tile dug. A frost song and the Anchor's chain
   have their own values (R-11.7e, R-11.7f). (`drowned.ts:optionValue`)
4. **Score** `S = 100·V − dist(D, nearest house) − 2·[D is spawn-marked] + 2·[U drinks lightning or
   is conductive, and the tile at D conducts]`. The last term judges the tile alone (water or wet
   ground), not who stands on it.
   dist is Manhattan to the nearest house tile (nearest wright if no houses; 0 if neither).
   (`drowned.ts:telegraphUnit`)
5. Keep the options with the highest S. If several, take index `int(rng.ai, 0, n−1)` in enumeration
   order. Move to D (`enemyMove` with the BFS path) and set the intent (`intent`).

**R-11.4a AI details** (D-019, PD-6, PD-7). `rng.ai` is drawn only when two or more options tie. Each
option is scored as if U already stood at its destination (U's own tiles count as empty). In a flood,
another Drowned counts −10 as in every other option. After a Drowned attacks or skips, its intent is
cleared; a Siphon's charge resets to 0 after its attack.

**R-11.5 Each Drowned.**

**R-11.1a Hardy Drowned** (depth18). A region may list Drowned kinds as `hardy` (`RegionDef.hardy`,
`regions.json`). In that region's **regular battles** (`kind: 'battle'`) a hardy kind has **+1 max HP**,
on the opening Drowned and on every one that surfaces (`drowned.ts:drownedHp`); the `surface` event
then carries `hp`. Bosses and boss fights (with the Drowned a boss calls) keep the def's HP. The daily
is a regular battle in its map's region, so a daily on a cliffs or fens map has hardy beetles too. Today: beetles are hardy on the Gale Cliffs and in the Rime Fens, with the Harpooner on the cliffs and
the Raker in the fens (enemies21) (4 HP), so after Act I one Bolt or one slam no longer sinks a fresh beetle: it takes a combo, a bump, or
a fall.

- **Brine beetle** — "goes for whatever is warm": houses first, then wrights. Counter: push it so the
  hit lands on nothing.
- **Spitter** — lob at a fixed tile; kill it, moving it doesn't help.
- **Shellback** — braced (Gust, Draft and weather never move it) and armor 2 (depth18): a bump does
  2 − 2 = 0 to it, Bolt and the Gust slam 3 − 2 = 1, Rime 2 − 2 = 0. Counter, and the only two-action
  kill: freeze it with Rime (it takes nothing but skips its hit), then hit it while it is frozen: a
  shatter ignores armor (R-5), so Bolt or Gust does 3 + 2 = 5 and sinks it. Without the ice it takes
  three hits.
- **Siphon** — floats; **all lightning feeds it** (Bolt, Squall, Engine): no damage, +1 charge, chains
  dead-end on it. Killed by Gust, Rime, bumps, other Drowned, the Maelstrom, or a shatter. Its AI
  likes conducting tiles. Counter: gust it out of the water first.
- **Tidecaller** — floods a 2×2 each turn: houses in it are hit, ground in it becomes water (which
  conducts your chains).
- **Harpooner** (enemies21) — the Anchor's chain in a small body: a `line` of 3 with `drag` 1 in any
  of the 4 directions. It catches the first unit or house (R-11.7e's chain rules and its AI value);
  a unit takes 1 and is hauled 1 tile toward it, so a unit right beside it also bumps it. Counter:
  push it off the line (the hook moves with it), or leave something worthless first in line.
- **Raker** (enemies21) — sweeps the tile it faces and both beside it for 1 each. Counter: don't
  stand side by side in front of it; push it so the swing faces empty ground.

**R-11.6 Surfacing** is R-10.4 step 6. Opening marks (R-10.1b) surface at the end of turn 1 by the
same step.

**R-11.7 Region bosses** (D-026; the bosses lane's R-12.x proposals). Each region ends in a boss
battle (`map.kind = 'boss'`): the Dredger at the mill-dam (Reedwater), the Anchor at the blowhole
(Gale Cliffs) and the Choir at the still pool (Rime Fens). A boss battle has no turn limit
(`turnLimit = 0`) and is won when no boss Drowned is left (R-12.3). Bosses act first (R-10.4).
They reuse the `line` and `flood` intents; what is new about them is in `src/rules/bosses.ts`. Their
scenarios are situations 101 to 104 ([situations.md](situations.md), Appendix J to M).

The fixtures and code comments cite the proposal numbers. They map here:

| Proposal | Here |
|---|---|
| R-12.x.0 Wounded (bosses.md) | R-11.7a |
| R-12.x.1 Conductive bosses (bosses.md) | R-11.7b |
| R-12.x.2 Size-2 line origin (bosses.md) | R-11.7c |
| R-12.1x The Dredger (bosses.md) | R-11.7d |
| R-12.2x The Anchor (bosses.md) | R-11.7e |
| R-12.3x The Choir (bosses.md) | R-11.7f |
| R-12.20 Two-way chain, R-12.21 Resolution order, R-12.22 Bite, R-12.23 Unfreezable, R-12.24 Wounded, R-12.25 AI choice (bosstune.md, "the R-12.2x amendment") | R-11.7e |
| R-12.26 Map: blowhole (bosstune.md) | R-11.7e, last paragraph (the map is content) |
| R-11.3 amendment: spawn knobs (bosstune.md) | R-11.3b |

**R-11.7a Wounded.** A boss is *wounded* when `hp·2 ≤ maxHp` (at or below half). A wounded boss's
attack grows, and the board shows the grown intent at the next telegraph: a wounded Dredger's line is
one tile longer; a wounded Anchor drags one tile further. (`bosses.ts:isWounded`,
`bosses.ts:lineIntent`)

**R-11.7b Conductive bosses.** A boss with `conductive` set (the Dredger and the singers) is not a
chain break: its tile conducts exactly when the tile itself does (water, or wet ground) and the boss
isn't frozen. A chain reaches it, hits it once and runs on through it. A frozen conductive boss is an
ice block like any frozen unit and breaks the chain. Only bosses may be marked conductive (content
validation). (`state.ts:conducts`, `content/validate.ts`)

**R-11.7c Size-2 line origin.** A size-2 unit's line leaves from the footprint corner on its side:
`sx = from.x + size − 1` if the line runs east, else `from.x`; `sy = from.y + size − 1` if it runs
south, else `from.y`. So a size-2 line runs along the footprint's top row (east or west) or its left
column (north or south). (`drowned.ts:intentTiles`)

**R-11.7d The Dredger** (Reedwater; 12 HP (refine3), move 3, conductive, freezable). It walks like any Drowned
(R-11.4) and telegraphs a `line` of 4 for 1 with dig: each tile is hit, then ground (wet or dry) on it
becomes water. Wounded (R-11.7a), the line is 5 long. It conducts (R-11.7b), so a Bolt in the water
it has dug reaches it and everything linked to it; freezing it first breaks that wire. Counter: bolt
the channel, then freeze it so it skips its dig. (`bosses.ts:lineIntent`, `drowned.ts:attackUnit`)

**R-11.7e The Anchor** (Gale Cliffs; 22 HP, size 2, move 0, braced, can't be frozen, not
conductive). It never moves, and Rime, the Frost card and the frost song never freeze it (R-8.1), so
it attacks every turn.

- **The chain.** Its attack is a `line` of 4 for 1 with `drag 2` and `both`: each telegraph it picks
  an axis and throws a chain **both ways** along it. The intent's `dir` names the axis: `E` is the
  row, `N` is the column; the AI offers only those two. The first end runs from the footprint's
  `dir` edge and the second from the opposite edge (R-11.7c), `length` tiles each way: along the
  footprint's top row for `E`, its left column for `N`.
- **The catch.** Each end **catches the first unit (not the Anchor) or house** along its tiles.
  The chain flies over terrain (PM ruling): rock, mountain, water, ice and chasm don't stop it or
  shorten it. The tiles beyond the catch are untouched.
- **A caught house** is a house hit (cause `attack`).
- **A caught unit** first takes the **bite**: the line's damage (1) as ordinary attack damage
  (R-5), so armor reduces it, a frozen wright takes 0 and a frozen Drowned shatters (+2, thaws). If
  it is still alive it is then **dragged**: `forcedMove`d `drag` tiles back toward the Anchor
  (opposite that end's direction, cause `drag`, R-6). All of R-6 applies: braced units and bosses
  resist (`pushResisted`); a frozen wright slides as an ice block until it bumps (R-6.6); a unit
  dragged onto a **chasm falls** and dies (`fall`), fliers excepted; ice slides it; water mires a
  ground Drowned and ends its drag; one dragged into the Anchor bumps it (the Anchor takes 1 as a boss; a Drowned takes 2, a wright 1), and one dragged into any other
  unit, rock or house bumps that.
- **Order.** `dir`'s end resolves completely first (bite, drag, bumps, falls, deaths), then the
  opposite end, whose catch is read from the board as the first end left it. If the Anchor died
  during the first end (a bump), the second isn't thrown.
- **The `attack` event** is emitted once, before either end resolves. Its `tiles` list both lanes
  (`dir`'s tiles, then the opposite's), also when the second end then doesn't fire. So the event
  matches the telegraph, and what each end did is read from the events after it.
- **Wounded** (R-11.7a, at 8 HP or less): the drag is 3. The bite and the length don't change.
- **AI** (R-11.4 step 3). Only the catch counts: none 0, a house +10, a wright +6, anything else
  −10. The option's value is the sum over its two ends.

Counter: fill both lanes. A Drowned pushed into a lane takes the bite, and the drag may bump it into
the Anchor or pull it over a chasm. A frozen wright takes nothing from the bite or the bump, but the
chain drags it all the way in until it bumps (R-6.6).
Never stand a wright where the drag crosses a chasm.

The types also allow a one-way chain (`drag` without `both`), which resolves as one end; no unit in
the content uses it. The blowhole map (content, bosstune R-12.26) puts the Anchor at (3,3), a chasm
at (5,3) in its east lane and houses at (1,3) and (3,7) in its west and south lanes.
(`drowned.ts:optionsAt`, `drowned.ts:optionValue`, `drowned.ts:attackUnit`, `bosses.ts:chainCatch`,
`bosses.ts:chainValue`, `bosses.ts:anchorChain`)

**R-11.7f The Choir** (Rime Fens; three singers, each 7 HP (refine3), move 0, braced, conductive, freezable).
Every singer is a boss; the battle is won when all three are dead. Each telegraphs a `flood` of a 2×2
within Chebyshev 1. On **odd turns** it floods as usual (R-11.2). On **even turns** it sings
**frost** instead (the intent carries `frost`): in reading order, each water tile of the 2×2 not
under a boss becomes ice (`tile`, cause frost), and a non-flier, freezable unit on it that isn't
already frozen freezes (`freeze`, cause frost). Houses and dry ground are untouched. For the AI the
frost song scores +1 per water tile not under a boss, +2 per wright on water (0 on dry ground) and −10
per other Drowned in the 2×2. The singers stand in the pool and conduct (R-11.7b), so one Bolt can
link them. (`bosses.ts:singsFrost`, `bosses.ts:frostValue`, `bosses.ts:frostSong`)

**A wright frozen by the song** (PM ruling). The song lands in the Drowned step, so a thaw at that
same round end (R-8.2) would make it nothing. Instead a wright frozen this way **stays frozen
through the next player turn** (R-8.2): it can't move or act, it stays shielded as any frozen unit
is (R-8.1), and it thaws at the end of that turn. A Drowned the song freezes thaws at the round end
as usual. (`bosses.ts:frostSong` sets `Unit.iceHolds`; the round end in `battle.ts` skips that
unit's thaw once.)

Note: the song spares water under a boss; the weather's Frost card (R-9.1) does not, so a Frost card
can freeze a singer's pool and the singer on it.

**R-11.8 The Maelstrom and the Engine.**

- Size-2 footprint (the 2×2 "mouth"); never moves; braced; boss; acts first.
- **Ring:** the 12 tiles at Chebyshev distance exactly 1 from the footprint (diagonal corners included).
- **Pull** (its intent every turn): units in the ring, in reading order: a frozen unit resists
  (`pushResisted frozen`); any other non-boss unit is **eaten** (`eaten`, then `death` / `wrightDown`).
  Eating doesn't heal or hurt the Maelstrom. Its own Drowned are eaten as readily as wrights.
- A unit **pushed into** a footprint tile in phase 1 is eaten too (R-6 step 2.2).
- Bolt or Squall on any footprint tile hits it once. It can be frozen (Rime, which also hits it for 2):
  then it skips its pull, and the next hit on it shatters (+2).
- **Phase 2.** When the Maelstrom would drop to 0 HP, excess damage is discarded and it becomes **the
  Engine** (`bossPhase`): same footprint, 10/10 HP, no intent until the next telegraph, can't be frozen.
  Units pushed into the Engine **bump** it (it takes 1). Each telegraph it picks 3 strike tiles greedily:
  candidates are tiles that aren't house, rock, mountain, chasm or footprint; the value of a tile is the
  sum over the units its chain would reach now (wright +6, Drowned −3); pick the highest (ties:
  `rng.ai`), repeat for 3 distinct tiles. Breaking the Engine wins the battle and the run.

**R-11.8a Boss details** (D-019, PD-6, PD-10). Engine strike candidates also exclude any tile a boss
stands on. A frozen unit that resists the pull reports the direction toward the mouth in
`pushResisted`. Freezability comes from content (`freezable: false` for the Engine, D-015).

---

## 12. The storm-glass, houses, winning and losing (R-12)

**R-12.1 House hit.** A house is hit by a Drowned attack (the Anchor's chain included), a bump into
it, a flood or a dig on it. Each
hit: glass −1 (`houseHit` with before/after), the house's `hits` +1. Houses are never destroyed and can
be hit again (a dark window still has people behind it). Lightning never hits houses (they aren't
targetable and never conduct).

**R-12.2 The glass** is 7 marks for the whole run, carried between battles. Glass 0 ends the run.

**R-12.3 Winning a battle.** Regular battles: survive the Drowned step of the last turn
(`turnLimit = 5`, R-0.15 as amended by calm16) with glass above 0 (`battleWon survived`), **or clear the shore**: as
soon as no Drowned stands **and no wave is still coming** (`wavesLeft(s) === 0`: no spawn mark on
the board and no later turn before the final one whose schedule places marks), the battle is won
at once (`battleWon shoreCleared`) and the rest of the turn is skipped. Killing the last Drowned no
longer washes out marked tiles (battles13, D-035; this replaces tune10's wash-out). `wavesLeft`
reads only the schedule, never the spawn stream, so the forecast and the result agree. Region boss and final battles (`map.kind` is `boss` or `final`; `turnLimit = 0`): won as soon
as no boss Drowned is left (`battleWon bossDefeated`, or `engineBroken` for the final). The final:
break the Engine. Both early wins are checked after each ability and after the weather, Drowned and
surface steps. (`state.ts:checkWin`)

**R-12.4 Losing.** Glass reaches 0, or all three wrights are down → the battle and the run are lost.

**R-12.d The boss dive** (bosses14, D-038). *At half health a boss dives. It calls up Drowned. Sink
them and it rises.*

- **Threshold.** `dive.at = floor(sum of the bosses' starting HP / 2)`. The Choir counts its three
  singers' HP together.
- **The crossing hit stops at half.** Any damage past half is lost, so a big Bolt can't skip the
  phase and the fight always has a middle act. A hit that can only sink one singer without
  reaching half doesn't count as crossing.
- **The dive.** Every boss with `dive` goes under (`submerged`). Its intent is cleared, so the board
  shows no boss attack coming. While under it takes 0 damage (damage mod `submerged`), can't be
  frozen, sets no intent, and no scheduled wave is marked.
- **The call.** `calls` Drowned (`def`, beetle) surface **at once** on the free spawn tiles farthest
  from any house, reading order breaking ties; no RNG decides the placement. They arrive like any
  fresh Drowned: they telegraph in the enemy phase and strike a turn later.
- **The rise.** When the last called Drowned sinks, the bosses rise (`bossRise`). They telegraph in
  the next enemy phase, so a rise never brings an attack the board didn't show. A boss dives once
  per fight.
- **Who dives.** Dredger calls 2, Anchor calls 2, Choir calls 1. **The Eye doesn't dive**: it has its
  own phase (Maelstrom → Engine, R-11.8).
- **Mend.** A boss win always mends like a clean win (3 glass, `MEND_CLEAN`).

Events: `bossDive { units, def, marks }`, `bossRise { units, def }`. One calm banner per transition
("The Dredger dives / Sink the Drowned it calls to bring it up.", "The Dredger rises"); the
submerged boss sinks into its tile, dimmed and without an intent. (`src/rules/dive.test.ts`,
design and numbers: `docs/design/bosses14.md`)

**R-12.w Weak spots** (bossfeel15, D-038; content field `exploit`). Each region boss has one weak
spot the board can reach, named in its inspect card and intro tip:

- **The Dredger** (`exploit: "mire"`, always conductive). **Any** lightning that reaches it, a
  direct Bolt on it or a chain through the water (kit17: the direct hit used to do nothing), jams it: it is `mired`
  (`mired` event), skips its attack this turn (`attackSkipped`, reason `mired`; no dig) and doesn't
  move at the next telegraph. The Mill Dam has a mill pond so a chain can reach it.
  (`lightning.ts:strike`, `drowned.ts:attackUnit`)
- **The Anchor** (`exploit: "chainFreeze"`). It is the only boss Rime can target: it takes 2
  and its **chain stays frozen**: it is left `frozen` and skips its yank this turn. The ice is on the chain,
  not its body: other hits land normally (no shatter bonus) until the round end thaws it.
  (`abilities.ts:rimeLance`, `damage.ts`)
- **The Maelstrom** is conductive, so a Bolt on the river reaches it.
- **The Choir** keeps its shared pool (R-11.7f): one Bolt links the singers.

A weak spot never touches a submerged boss (R-12.d).

---

## 13. Undo, Stillwater and previews (R-13)

> Casual rules: see R-0.3. Undo now steps back through abilities too, and restart turn is unlimited.

**R-13.1 Undo a move.** `undoMove(wright)` is legal while that wright has moved and not acted, no
ability has resolved since its move (`moveSeq > lastAbilitySeq`), and its old tile is empty. It returns
the wright to its old tile (`undoMove`) with its move restored. Abilities can't be undone. The
`undoMove` event's `from` is the tile it leaves and `to` is the old tile (D-019, PD-10).

**R-13.2 Stillwater** ("the guild may rewrite one hour per storm"). `rewind` restores the state at the
start of this player phase, as often as the player likes (D-032: the once-a-battle limit is gone;
`rewindsLeft` stays at 1 for old readers). Legal only if something has
happened since the turn started. It doesn't undo the turn's telegraph, card or spawns.
`battle.seq` rises by 1 on every battle action (deploy, confirmDeploy and undoMove included), so a
cached preview is valid only for the same `seq`; a rewind sets `seq` to the old value + 1 (D-019,
PD-9).

**R-13.3 Previews.** `previewAction(s, a)` is exactly `applyAction(s, a)` on a copy. Abilities use no
randomness, so a preview always equals the result. `forecastTurn(s)` runs `endTurn` on a copy **with
Fog-hidden marks removed** and returns the events through the end of the surface step (or the battle
end). The board shows these. The only way a forecast differs from the real turn is what Fog hides; any
other difference is a P0 bug. Outside the player phase `forecastTurn` returns no events
(D-019, PD-12). A shore-cleared win doesn't depend on marks (R-12.3), so the hidden marks a
forecast removes never change whether it shows the win. The preview summary's `wrightDamage` (and `BattleStats.wrightDamage`) is the sum of
`damage` amounts on wrights only; an eaten or fallen wright adds nothing (D-019, PD-2).

**R-13.4 Legal actions** are listed in a canonical order: deploys (wren, osric, hesper; deploy tiles in
reading order) and confirmDeploy; in the player phase, per wright (wren, osric, hesper): moves
(destinations in reading order), abilities (bolt targets in reading order; gust N, E, S, W; draft N, E,
S, W; rime N, E, S, W), undoMove; then rewind; then endTurn. Run actions: chooseRegion (content order),
continue, pickUpgrade (in id order), mendGlass (only when the glass is below the max), skipUpgrade.
(`run.ts:legalRunActions`)

**R-13.5 Attack marks** (marks15, D-040). Each Drowned intent is one mark: a bold red chevron (an
arrow) that leaves from the attacker's tile edge, never its face, and points at what it will hit;
a line intent runs to the lane's last tile. A telegraphed hit on a unit shows as hollow,
red-rimmed **risk pips** on that unit's own HP plate (one per point it will lose); a preview that
kills swaps the pips for a skull. There are no numbered damage diamonds and no "−N" tags.
Skips, freeze and DOWN chips sit on their unit. Spawn tiles are a calm violet ripple with still
bubbles (no pulse, no orange), named once per battle ("Drowned rise here next turn").
Inspecting a Drowned dims the other Drowned's intents. Marks show forecasts (R-13.3), so they
obey the same rule: a mark that differs from what happens is a P0 bug.

---

## 14. The run (R-14)

**R-14.1 Route.** Choose Reedwater, Gale Cliffs and Rime Fens in any order. Each region is
**`region.battles` battles then its boss** (D-024). The Reedwater has **3** battles (flow15, D-041),
Gale Cliffs and Rime Fens 1 each. After all three, the **Drowned Bay**: a region
of its own in content (`order: last`, 0 battles, boss map the-eye), one final battle, the Maelstrom
then the Engine. Breaking the Engine wins the run. A full run is **9 battles**: 3 + Dredger, 1 +
Anchor, 1 + Choir, the Eye. (`run.ts:regionMaps`)

**R-14.1a The tutorial region** (flow15, D-041). A first run starts in the Reedwater, and its three
battles are reordered so the lessons come first, one hero each: Millrace (Wren's Bolt), then
Sluice (Osric's throw; ice and a chasm, no boss), then Reedbeds (Hesper's Rime), then the Dredger.
Only the order changes; the list keeps its length and its boss (`scenes/flow.ts:TUTORIAL_MAPS`,
`tutorialRunBattle`). An old save whose Reedwater list is shorter gets unused pool maps before its
boss; a run already on the boss stays on it (`game/save-migration-casual.ts`).

**R-14.1a (continued) The tutorial party** (roster16, D-043). The first-timer's tutorial run (`flow.ts:tutorialRunBattle`,
always Reedwater: Millrace, Sluice, Reedbeds) opens with **Wren alone** (`RunState.party =
['wren']`). Each `continue` to the region's next battle adds the next missing hero (`run.ts:growParty`):
**Osric joins for battle 2** (Sluice, teaches the Gust throw) and **Hesper for battle 3** (Reedbeds,
teaches the Rime lance). Leaving the region drops `party`, so every later battle has all three.
Absent `party` (every other run, and saves from before roster16) means all three. The story shows
`prologue:wren` before battle 1 (the three-hero `prologue` otherwise; one counts as the other seen),
then `join:osric` and `join:hesper` before each hero's first battle (`content/story.ts:sceneBeforeBattle`).
Tutorial maps, tuned so the casual bot wins each in 3–5 turns at least 90% of the time
(`node scripts/tutorial-stats.ts`): **Millrace** 2 beetles, no waves, 4 turns; **Sluice** 2 beetles
(one on ice), waves `[0, 1, 0]`; **Reedbeds** 3 beetles and a spitter, waves `[1, 1, 0]` (no Siphon:
this replaces R-0.14's Reedbeds Siphon and Millrace's six beetles). calm16 (R-10.1b) leads Sluice and
Reedbeds with the calm turn: 5 turns, waves `[0, 0, 1, 0]` and `[0, 1, 1, 0]` (same fighting turns);
Millrace stays 4 turns, `[0, 0, 0]`.
**Amended by pace17 (one new idea a battle):** Sluice and Reedbeds bring no new Drowned or weather.
Both play **Rain only** (map `deck`, rain ×6: Millrace's weather, so not new) and **beetles only**
(map `enemyPool`). **Sluice** has one practice beetle (R-10.1c) on the ice at (4,4) and two opening
beetles, waves `[0, 0, 1, 0]`. **Reedbeds** has two practice beetles in a line at (2,4) and (2,3)
(a Rime lance north from (2,5) or (2,6) hits the first for 2 and freezes it, R-0.5 kit17; with Glacier the second freezes too) and one opening
beetle, waves `[0, 1, 1, 0]`; its spitter is gone. The Dredger's map deck (**mill-dam**) is Rain 4
and Gust 2, so Wind is the only new thing beside the boss; Frost and the spitter first come in the
second region (or later Reedwater battles outside the tutorial order). One weather intro card a
battle, so Wind arriving mid-fight gets its line the turn it comes (`ui/intro-card.ts`). This holds
for every Reedwater run: the three maps are the region's whatever the order.

**R-14.2 Between battles.** Wrights return at full HP. A won battle mends the glass: **+1 mark**, or
**+2** if no house was hit (a clean win), never above the max (`glassRestored`, sent only when the
glass changes). This includes the final. (P-32, D-020)

**R-14.3a Mend the glass.** On the charge-core screen a core may be spent on `mendGlass` instead of
an upgrade: +2 glass, up to the max (`glassRestored`). It is not offered when the glass is full.
The core screen is shown when the squad holds a core and either an upgrade is left to buy or the
glass is below the max. (D-020)

**R-14.3 Charge cores.** Each region boss drops **one charge core** and a page of the guild's records
(`coreGained`). A core buys one upgrade of your choice (any wright, not yet owned), or mends the glass
(R-14.3a). `skipUpgrade` spends nothing: the core is kept and can be spent on a later core screen.
So a full run buys at most 3 of the 6. The final also counts as a boss win: it adds a core,
the fourth page and the Bay to `regionsDone`, but the run ends at once (stage `won`), so that core is
never spent. (`run.ts:settleBattle`)

**R-14.4 Flow.** The stages are `chooseRegion`, `battle`, `reward`, `upgrade`, `won` and `lost`
(`RunStage`). `startBattle` is never legal: battles start from `chooseRegion` and `continue`.

- `chooseRegion`: the open regions are the free ones not yet done; once all three are done, the Bay
  is the only one (it is chosen with `chooseRegion` like the others). The action starts the
  region's first battle (stage `battle`). (`run.ts:openRegions`)
- A battle won → stage `reward`, with the mend (R-14.2) and, after a boss, the core (R-14.3). A
  battle lost → stage `lost`. The final won → stage `won`. (`run.ts:settleBattle`)
- `reward`: `continue` starts the region's next battle. After the region's boss it goes to
  `upgrade` if a core can be spent (the squad holds a core, and an upgrade is left to buy or the
  glass is below the max), else straight to `chooseRegion` (D-019, PD-11, D-020).
- `upgrade`: `pickUpgrade` and `mendGlass` each spend one core. The stage stays `upgrade` while a
  core can still be spent (a core kept from an earlier skip), and then goes to `chooseRegion`.
  `skipUpgrade` goes to `chooseRegion` at once and keeps the cores.

(`run.ts:applyRunAction`, `run.ts:legalRunActions`)

**R-14.5 Seeds.** A run has a seed string. Everything random is derived from it **by name**, so the
order you play regions in doesn't change what you meet:

- map choice for a region: shuffle the region's map pool with `createRng(seed + '/maps/' + region)`,
  take the first `region.battles`, then the boss map (`run.ts:regionMaps`);
- battle seed: `seed + '/battle/' + region + '/' + index`;
- each battle forks four streams from `createRng(battleSeed)`: `ai`, `weather`, `deck`, `spawn`.

**R-14.6 The Daily Squall** (D-006, D-014) is **one battle, not a run**. The rules' part is small:
`dailySeed(date)` in `rng.ts` gives `squallwright-daily:v1:YYYY-MM-DD` for a UTC date string (the
rules never read the clock), and `newBattle` takes the setup. The setup is made outside the rules,
in `src/game/daily/setup.ts:dailySetup`, from the date and the content alone, with no network:

- the map: every region's pool maps that are regular battles with a turn limit (never a boss map),
  sorted by id and dealt in shuffled cycles, so no map repeats until each has had its day;
- the loadout: one wright goes without and the other two bring one upgrade each (stream
  `fork(root, 'loadout')` of `createRng(dailySeed)`);
- the day's weather: one extra card of a kind already in the map's deck, never Calm (stream
  `fork(root, 'weather')`);
- a full glass of 7, the map's (or its region's) deck and enemy pool, and the battle seed
  `dailySeed + '/battle'`.

Everyone gets the same map, loadout, deck, spawns and AI rolls that day. The squall has no
`RunState` (`GameState.run` is null), touches no run save, and keeps its results in its own save
slot (architecture §7). `newRun` accepts `mode: 'daily'` and a date and stores them, but the shipped
game never starts a daily run. A standard run's seed is chosen by the app shell (`src/main.ts`, outside the rules).

**R-14.7 Difficulty** (difficulty20). Three levels, in one table, `DIFFICULTY` in
`src/rules/difficulty.ts`; nothing else holds the numbers:

| Level | `easyWaves` | `waveBonus` | `drownedHp` | What it means |
|---|---|---|---|---|
| Calm | yes | 0 | 0 | every wave halved, rounded down (the Easy path, R-0.16); chips keep "Kills" |
| Squall | no | 0 | 0 | the game as tuned (D-055); the default |
| Tempest | no | +1 | 0 | one more mark on every turn whose wave places any |

- `waveBonus` is added before Easy halves; turns with no wave stay empty. `drownedHp` adds max
  HP to regular Drowned in regular battles (stacking with a region's `hardy`); bosses never change.
- The level lives on the run (`RunState.difficulty`, absent = Squall, so old saves need no
  migration). Each run battle copies it when it starts (`BattleState.difficulty`), so a change
  mid-run (`withDifficulty`, from Settings) applies from the **next** battle.
- The Daily Squall is always Squall, and so are the tutorial lessons (a run whose `party` is
  still short): everyone plays the same day, and the lessons are tuned for the first-timer.
- A Calm battle starts with `easy: true`, so "Try again on Easy" is not offered.
- The app shell keeps the level in the settings slot (`Settings.difficulty`, default Squall) and
  asks **once**: "How stormy?" (the saved level lit) comes up at the first new run after a run
  has been played (the lifetime record's `runsStarted` is 1 or more), never on a first-timer's
  tutorial run. Answering it, or changing the level in Settings, sets `Settings.seenPicker`;
  after that a new run starts straight away at the saved level. Back on the sheet returns to
  the title and asks again next time. Reset progress clears `seenPicker`. Settings shows the
  same choice as a row at all times.

---

## 15. Randomness (R-15)

All randomness is `src/rules/rng.ts` (sfc32, FNV-1a string seeds, splitmix expansion, `fork(state,
label)` which never advances its parent). Player actions draw nothing. Draws happen only in:
telegraph (`ai`), spawn marks (`spawn`), card rolls and Fog (`weather`), deck shuffles (`deck`). The
stream states live in `BattleState.rng`, so a saved game resumes exactly.

---

## 16. Proposed decisions

Each is a choice where the design is silent. Accept by number.

| # | Decision | Why |
|---|---|---|
| P-01 | Coordinates (x col, y row, 0,0 north-west); N/E/S/W as R-1.3; iso screen mapping R-1.4. | Matches situations.md; one convention for rules and board. |
| P-02 | Tie-breaks use reading order and direction order N, E, S, W everywhere; AI ties use `rng.ai`. | Two engines must agree. |
| P-03 | Every wright: 3 HP, move 3. Water, wet and ice are walkable at cost 1. Wrights pass through wrights, not Drowned. | Situations use moves of up to 3, including a wade through water (sit. 3). |
| P-04 | Move then act; acting ends movement; free interleaving between wrights. | Into the Breach feel; simple undo. |
| P-05 | Bolt is a sky strike: 1–4 tiles in a line, ignores units in between, can't target houses, rock or mountains. | Sit. 2 bolts (2,1) over the beetle at (1,1). Lightning never hits houses, so no mis-tap costs glass. |
| P-06 | Chains: orthogonal BFS over conducting tiles; the chain is fixed first, then damage in reach order; each unit hit once. | Readable preview; matches every chain in the situations. |
| P-07 | Siphons drink all lightning (Bolt, Squall, Engine): no damage, +1 charge (max 2), attack 1 + charge; chains dead-end on them but other branches continue. | "Chains stop on it and feed it"; a fed Siphon visibly gets worse. |
| P-08 | Frozen = skips its attack, can't act, doesn't conduct, can't be eaten; thaws at round end. A frozen wright is immune; a frozen Drowned shatters (+2) on the next hit. Every frozen unit slides when pushed (R-6.6; squad8 changed "anchored" to "slides"). | Sit. 3 (ice block stops the chain), sit. 4 (the bump doesn't thaw it; it still skips). |
| P-09 | Rime reaches the first unit or water 1–4 tiles away in a straight line; it hits a Drowned for 2, then freezes it. Glacier adds the tile behind the target. (squad8: was adjacent only, no damage; osric9: 1–3 became 1–4.) | Consistent with every other ability. See F-1. |
| P-10 | (Pre-kit11; Gust is now a hurl, see the Gust row above, and Headwind = slam 4.) Gust: the 3 tiles in front, farthest first; terrain doesn't block wind. Headwind (upgrade) = 2 tiles. Crosswind = also push the units beside Osric outward. | Sit. 4, 6, 7, 9. |
| P-11 | Draft: the first unit 1–4 tiles away; legal only if it is 2–4 away; a Drowned takes 1, then pull up to 2 (never into Osric). Water ends any forced move (squad8: was pull 1; osric9: the yank's 1 and reach 4). | Sit. 2 (2 away), sit. 5 (3 away). |
| P-12 | Push procedure R-6: no chain-pushes; a bump hits each side, 2 to a Drowned and 1 to a wright or a boss (osric9: was 1 to both); board edges stop pushes without damage; chasm falls; water mires ground Drowned; ice slides (pushes only). | Design's tile rules, made exact. Edge = wall keeps the island readable. |
| P-13 | Houses are indestructible and every hit costs 1 glass, including repeat hits. | Sit. 7 line 2 hits one house twice for glass 2 → 0. |
| P-14 | Mountain has the same rules as rock (keep as a visual variant, or drop it). | The design only names rock. |
| P-15 | Weather acts on bands: Rain, Gust and Frost on 1 row/column (2 when wide); Squall on 3 marks (6); Fog hides 1 mark (2). | Sit. 4 (gust on row 3), sit. 5 (frost on the row 2 river), sit. 6 (rain on row 3). See X-2. |
| P-16 | Squall and Engine lightning chain exactly like a Bolt; Grounded doesn't protect from them. | One physics for lightning: "Every rule has a reason". |
| P-17 | Wet = your next two turns (decrement at the start of each weather step). | "Rows turn wet for 2 turns." |
| P-18 | Frost turns band water to ice and freezes non-fliers standing in it; ice is permanent. | Design table; sit. 5. |
| P-19 | Calm doubles the next card's footprint; no stacking. | Design table. |
| P-20 | One deck per region (R-9.6), seeded shuffle, discard reshuffled when empty, a card drawn every turn including turn 1. | Data-driven deck. |
| P-21 | Turn order R-10 exactly: telegraph after deploy; spawns marked and surfacing in the same turn; no marks on the final turn; the battle is won after the final turn's Drowned step. | Design turn order; sit. 1 and 7. |
| P-22 | Melee and line intents are relative and move with the unit; lob, flood and strikes are fixed tiles. | Sit. 3, 7, 9 ("swings at grass"); spitter "moving it won't change its aim". |
| P-23 | Telegraph AI scoring R-11.4 (house 10, wright 6, Drowned −10, closer to houses, avoid marks; Siphons like water; seeded ties). | Deterministic, readable, "goes for whatever is warm". |
| P-24 | Drowned numbers in R-11.1 (beetle 1 dmg move 3; spitter lob 1 at Chebyshev 2–4; shellback dmg 2, armor 2 (depth18; was 1); siphon flier; tidecaller flood reach 3). | Design gives HP only; sit. 5 and 7 spitter aims fit Chebyshev 2–4. |
| P-25 | Maelstrom ring = the 12 tiles around the mouth, diagonals included; pulled or pushed-in units are eaten (removed); no heal; frozen units resist. | Sit. 8 pulls the beetle at the diagonal (4,1). |
| P-26 | Maelstrom phase 2 = the Engine (10 HP, 3 telegraphed chaining strikes a turn); breaking it wins the run. | "First the eye, then the Engine itself as a board-wide hazard." |
| P-27 | Region bosses as R-11.7, marked provisional until M3. **Superseded by D-026:** the real bosses are R-11.7 to R-11.7f. | Unblocks content without locking design. |
| P-28 | A unit on a spawn mark at surfacing takes 1 (any side, modifiers apply) and the spawn is cancelled for good. | Sit. 1. |
| P-29 | A wright at 0 HP, fallen or eaten is out for the battle and returns at full HP next battle; all three down loses the run. | Sit. 8 "wright lost"; keeps glass as the run's only health. |
| P-30 | Undo a move until an ability resolves after it; Stillwater rewinds the turn as often as the player likes (D-032). | Design "Calm rewind / Stillwater: one hour per storm". |
| P-31 | Preview = applyAction on a copy; `forecastTurn` simulates endTurn with Fog-hidden marks removed. | "The board tells the truth"; Fog is the one sanctioned unknown. |
| P-32 | A won battle mends 1 glass, 2 if no house was hit (max 7); a core can mend 2 (D-020). | "Houses feed the barometer"; gives a reason to play clean. Open: Q-3. |
| P-33 | Seeds derived by name (R-14.5) so region order doesn't change the battles. | Daily fairness. |
| P-34 | The rules API is bound to content once: `createRules(content)` returns `applyAction(state, action)` etc. | Keeps the 2-argument `applyAction` in CLAUDE.md while rules never import content data (D-004). |
| P-35 | Loss (glass 0, all wrights down) stops resolution immediately; boss-defeat win is checked after each action and step; loss wins ties. | Deterministic end. |
| P-36 | A deploy phase: wrights are placed on the map's deploy tiles before turn 1; the Drowned telegraph after. | Into the Breach; makes turn 1 a real decision. |
| P-37 | Shatter is baseline (squad8): any damage to a frozen Drowned (bolt, gust, bump, attack, spawn block) is +2 and thaws it. The Splinter upgrade replaces the old Shatter upgrade. | "Frozen enemies take +2" vs "can't be hurt": see X-1. |
| P-38 | Grounded zeroes all Bolt damage to wrights, strike and chain. | "Turns off friendly fire for your lightning." |
| P-39 | Arc jumps exactly one non-conducting tile in a straight line; not ice, frozen units or Siphons. | Sit. 9; "ice breaks chains, including your own". |
| P-40 | Battles last 5 turns; region boss and final battles have no turn limit and end on the boss's defeat (or a loss). | Situations show "Turn n / 5"; bosses must be beaten to drop cores. |

## 17. Design contradictions (both readings, one recommendation)

| # | Contradiction | Reading A | Reading B | Recommend |
|---|---|---|---|---|
| X-1 | Rime: frozen units "can't be hurt"; Shatter: "frozen enemies take +2". | Shatter overrides immunity for Drowned. | Shatter adds 2 to the hit that lands after the thaw. | **A** (P-37), now baseline: frozen wrights are immune; a frozen Drowned takes +2 from the next hit and thaws. Keeps "freeze it, then hit it" a one-turn combo for every wright. |
| X-2 | Gust card "every unbraced unit slides" (board-wide) vs sit. 4 "gust east on row 3". | Board-wide. | Banded. | **Banded** (P-15): the situations are the spec, and a whole-board shove every Gust would swamp the board. Same for "Rows turn wet": 1 band, 2 after a Calm. |
| X-3 | Upgrades are charge cores "that wash up after each battle" vs "each region boss drops a charge core". | A core after every battle (12 per run for 6 upgrades). | One core per region boss (3 per run). | **B** (R-14.3): matches sit. 9 ("one charge core to spend before the next region") and makes the choice matter. See Q-2. |
| X-4 | "40-minute runs" and "5-minute battles" vs 3 regions × (3 battles + boss) + the Bay = 13 battles (~65 min). | Keep 3 + boss per region. | 2 + boss per region (10 battles). | **A** for now (it's stated twice); Q-1 for the user. **Settled by D-024: B** (2 + boss per region, 10 battles; R-14.1); now 9 battles (D-041). |
| X-5 | "Squall" is both a weather card and Osric's upgrade. | Keep both names. | Rename the upgrade (e.g. "Gale"). | **Rename the upgrade** (Q-5); ids stay distinct either way (`squall` upgrade vs `squall` card kind). |
| X-6 | Ice "slides units" and is "walkable". | Walkers slide too. | Only forced movement slides. | **B** (P-12): you never lose control of a walk; pushes on ice are the payoff. |
| X-7 | Grounded: "wrights immune to her chains" vs "turns friendly fire off for your lightning". | Chain only. | The whole Bolt. | **Whole Bolt** (P-38). |
| X-8 | "Chains stop on it" (Siphon). | The whole bolt is absorbed. | The chain dead-ends at the Siphon; other branches continue. | **B** (P-07): local and previewable. Sit. 3 holds either way. |

## 18. Situation conflicts (flagged)

All nine situations hold under these rules, with every rating as written (appendices A–I), and so do
the four boss situations (appendices J–M, `src/rules/situations/boss-fixtures.ts`). These are the
places where the situation text and the rules don't line up word for word:

| # | Situation | Issue | Recommended fix |
|---|---|---|---|
| F-1 | 2 ("Ice the river"), 4 ("Freeze the west beetle") | Hesper casts Rime on a **diagonal** tile with no move stated: (3,3)→(2,2) and (1,2)→(2,3). Rime is orthogonal (P-09). | **Situation fix:** add the move. Sit. 2: F → (3,2), then Rime (2,2). Sit. 4: F → (2,2), then freeze B1. Outcomes and ratings are unchanged (checked). Alternative rule fix: Rime reaches the 8 neighbours; not recommended (no other ability uses diagonals; Glacier's second tile gets odd). |
| F-2 | 5 (best line, "the frost freezes B1") | Drafting B1 to (1,2) already moves its melee swing to (1,3), which is empty grass. The frost does freeze it, but the house is safe even without the frost, so the line doesn't teach what the title says. | **Situation fix (soft):** to make the frost essential, give B1 a lob-style threat or put a wright on (1,3). Simplest: leave the situation as is; rating holds. |
| F-3 | 7 (best line, "stopped by the braced H") | With a 1-tile Gust, B moves to (2,3) and is not stopped by anything; H only matters under the Headwind upgrade (then B bumps H: B −1, H 0 from armor and frozen). | **Wording fix only:** "B → (2,3), next to the braced H." |
| F-4 | 6 | No Almanac card is given for this turn (the rain was last turn). | Fixture uses Calm. Add "Almanac: Calm" to the situation. |
| F-5 | 8, 9 | No Almanac card is given. | Fixture uses Calm. |
| F-6 | 3 ("Freeze it, then bolt") | Hesper's walk (5,2)→(2,2) must wade through (3,2) water; any land path is 9 steps. | None needed under P-03 (water is walkable). Flagged so nobody makes water impassable. |
| F-7 | 8 | The beetle B1 at (4,1) is only "adjacent" to the mouth diagonally. | None needed under P-25 (ring includes diagonals). Flagged because "adjacent" elsewhere is orthogonal. |

## 19. Open questions for the user

- **Q-1** Run length: 13 battles (3 regions × 4, plus the Bay) is about an hour at 5 minutes a battle.
  Keep it, or cut to 2 battles + boss per region to hit 40 minutes? Settled by D-024: 2 + boss per
  region, 10 battles (R-14.1). Since D-041 a run is 9 battles (3 in the Reedwater, 1 each in the
  other two regions).
- **Q-2** Charge cores: one per region boss (3 per run, 3 of 6 upgrades; recommended), or one per
  battle?
- **Q-3** Can the glass ever go back up? Settled by D-020: yes (R-14.2, R-14.3a).
- **Q-4** What does losing a wright cost? Proposed: out for that battle only; all three down ends the
  run (P-29).
- **Q-5** Rename Osric's "Squall" upgrade so it doesn't share a name with the Squall card?
- **Q-6** Rime range: settled by squad8 as a straight line, first unit or water 1–3 away; osric9 made it 1–4.
- **Q-7** The region bosses (Dredger, Anchor, Choir) and the Bay's structure are sketched (R-11.7,
  R-14.1). Do you want to shape them before M3? Settled by D-024 (the Bay) and D-026 (the bosses,
  R-11.7 to R-11.7f).

---

## Appendix: the situations, resolved

Notation: `S` Wren, `G` Osric, `F` Hesper (3 HP each). Each line lists the actions in order, then
`endTurn` and what each step does. "Kills / glass / wright damage" is the outcome the fixtures assert.
A–I are the nine situations (`src/rules/situations/fixtures.ts`); J–M are the region bosses
(`src/rules/situations/boss-fixtures.ts`, run by `bosses.test.ts`). The fixtures are listed in the
order 101, 102, 104, 103.

Every beetle and spitter in A–M starts **wounded at 2 HP** (of 3, R-11.1), so one bolt still kills it.
A line that kills the last Drowned wins on the spot (`shoreCleared`, R-12.3) and needs no End turn.
(Since D-035 that holds only when no wave is still coming; the walks below predate it.)

### A. Situation 1 — Block the surface (turn 1/5, glass 7, Calm, marks (4,1) and (1,1))

Board: house (2,4), rock (4,0). B beetle (2,3) 2 HP, melee (0,+1) → (2,4) house. K shellback (5,0) 3 HP, armor 2 (1 before depth18),
no intent (it can't be killed this turn by any line, so the shore stays held and the marks matter).

- **Kill the beetle (ok).** S at (2,0) bolts (2,3): 3 S, ground → hits B for 2 → B dies (kill 1).
  K is left, so no win. Weather: Calm. Drowned: none acts. Surface: (4,1) empty → beetle; (1,1)
  empty → beetle. → 1 kill, glass 7, 0 damage, 3 Drowned on the board. **ok ✓**
- **Block both spawns (bad).** G (3,2)→(4,1) (2 steps). F (0,2)→(1,1) (2 steps). Weather Calm. Drowned:
  B hits (2,4) house → glass 6. Surface: (4,1) holds G → G takes 1 (3→2), cancelled; (1,1) holds F →
  F 3→2, cancelled. → 0 kills, glass −1, 2 wright damage. **bad ✓**
- **Kill it and block both (best).** Bolt B (dies), G → (4,1), F → (1,1). No attacks. Both spawns
  blocked, G and F take 1 each. K is the only Drowned left; the battle goes on. → 1 kill, glass 7,
  2 damage, 1 Drowned on the board. **best ✓**

### B. Situation 2 — Get her out of the chain (turn 2/5, glass 4, Calm)

River: (1,1) (2,1) (2,2) (2,3) (3,3) (4,3). B1 (1,1) melee (−1,0) → (0,1) = S. B2 (2,3) → (2,4) house.
B3 (4,3) → (4,4) house. F at (3,3) in the river.

- **Bolt the river now (bad).** S (0,1) bolts (2,1): 2 E, over B1 (P-05). Water conducts → chain BFS from
  (2,1): N (2,0) g no; E (3,1) g no; S (2,2) ✓ depth 1; W (1,1) ✓ depth 1. From (2,2): S (2,3) ✓ 2.
  From (1,1): nothing new. From (2,3): E (3,3) ✓ 3. From (3,3): E (4,3) ✓ 4. Reach order (2,1),
  (2,2), (1,1), (2,3), (3,3), (4,3): B1 dies, B2 dies, F 3→1, B3 dies. The shore is clear: **won**
  on the bolt. → 3 kills, glass 4, 2 damage. **bad ✓** ("drops to 1 HP")
- **Draft her out, then bolt (best).** G (3,1) drafts S: (3,2) empty, (3,3) F at distance 2 → F pulled
  to (3,2) (ground; Draft pulls up to 2 but never into Osric). S bolts (2,1): same chain, F not on it
  → B1, B2, B3 die → **won** on the bolt. → 3 kills, 0 damage. **best ✓**
- **Ice the river (bad).** Under P-09 F must first step to (3,2) (F-1), then Rime (2,2) (water → ice).
  S bolts (2,1): (2,2) is ice → chain is (2,1), (1,1) only → B1 dies. Drowned: B2 hits (2,4), B3 hits
  (4,4) → glass 4→2. → 1 kill, glass −2. **bad ✓**

### C. Situation 3 — The Siphon drinks the bolt (turn 3/5, glass 5, Calm)

River: (1,1) (2,1) (3,1) (3,2) (3,3) (4,3). Q siphon (2,1) melee (0,+1) → (2,2). B1 (3,3) → (3,4) house.
B2 (4,3) → (4,4) house.

- **Bolt the river (bad).** S (0,1) bolts (1,1). Chain from (1,1): E (2,1) ✓ — Siphon: reached, not
  expanded. No other neighbours conduct. Effects: (1,1) empty; Q fed (charge 0→1, its intent becomes
  2 damage on (2,2), an empty tile). Drowned: Q hits (2,2) (nothing); B1 → house, B2 → house: glass
  5→3. → 0 kills, glass −2. **bad ✓**
- **Gust it out, then bolt (ok).** G (2,0) gusts S: Q, first in line, takes 1 (2→1); line (2,1),
  (2,2), (2,3), farthest first; only Q at (2,1) → (2,2) ground (fliers never mire). S bolts (1,1): chain (1,1) → (2,1) → (3,1) → (3,2) →
  (3,3) → (4,3): B1 and B2 die. Drowned: Q's melee moved with it: (2,2)+(0,1) = (2,3), grass.
  → 2 kills, 0 damage, glass 5, Q alive on 1. **ok ✓**
- **Frost the Siphon, then bolt (best).** F (5,2) → (4,2) → (3,2) (wading) → (2,2) (F-6); Rime Q
  (2,1, N of F): the frost bites for 2 → Q dies before it can drink. S bolts (1,1): chain (1,1) →
  (2,1) → … → (4,3): B1 and B2 die → **won** on the bolt. → 3 kills, 0 damage, glass 5. **best ✓**

### D. Situation 4 — Let the wind finish it (turn 3/5, glass 5, Gust E on row 3)

Chasm (5,1)–(5,4). Houses (2,4), (4,4). B1 (2,3) → (2,4), B2 (4,3) → (4,4). G (1,3) is on row 3.

- **Bolt the west beetle (best).** S (2,0) bolts (2,3), 3 S, ground → B1 dies. Weather: row 3 units
  leading first (x descending): B2 (4,3) → (5,3) chasm → falls (kill). G (1,3) → (2,3) (empty now).
  The shore is clear: **won** after the weather. → 2 kills, 0 damage. **best ✓**
- **Gust the whole row east (bad).** G (1,3) gusts E: B1, first in line, takes 1 (2→1); then line
  (2,3), (3,3), (4,3), farthest first: B2 → (5,3) falls; B1 → (3,3). Weather: B1 (3,3) → (4,3); G (1,3) → (2,3). Drowned: B1 melee (4,3)+(0,1) =
  (4,4) house → glass 4. → 1 kill, glass −1. **bad ✓**
- **Frost the west beetle (ok).** F steps (1,2) → (2,2) (F-1), then rimes B1 (2,3, S of her): the
  frost bites for 2 → B1 dies. Weather: B2 → (5,3) falls; G → (2,3). **Won** after the weather.
  → 2 kills, 0 damage. **ok ✓** (it works, but Hesper has to walk in; Wren bolts from where she is)

### E. Situation 5 — Let the frost lock them (turn 4/5, glass 4, Frost on row 2)

River (1,2)–(4,2). Houses (1,4), (4,4). B1 (1,3) → (1,4). B2 (4,3) → (4,4). P spitter (5,0) lob (1,4)
(Chebyshev 4, in range).

- **Bolt a beetle, frost the spitter (bad).** S (4,0) bolts (4,3), 3 S → B2 dies. F (5,1) rimes P
  (N of her): the frost bites for 2 → P dies. Weather: row 2 water → ice; nobody stands in it.
  Drowned: B1 → (1,4) house → glass 3. → 2 kills, glass −1. **bad ✓**
- **Draft one in, bolt the spitter (bad).** G (1,0) drafts S: (1,1) empty, (1,2) empty, (1,3) B1 at 3
  → the yank hits it for 1 (2→1), then it is pulled toward (1,1); it enters (1,2) water → mired, and the water ends the pull. S bolts (5,0), 1 E → P dies. Weather: (1,2)–(4,2) → ice; B1 stands
  in that water → frozen. Drowned: B1 frozen; B2 → (4,4) house → glass 3. → 1 kill, glass −1. **bad ✓**
- **Draft, bolt, freeze (best).** Draft B1 to (1,2) as above (mired). S bolts B2 → dies. F rimes P →
  P dies. Weather: B1 frozen. Drowned: B1 skips. → 2 kills, glass 4, every attack stopped. **best ✓**
  (F-2: B1's swing at (1,3) would have hit grass even without the frost.)

### F. Situation 6 — Soaked ground (turn 3/5, glass 5, row 3 wet, Calm)

Row 3 wet (`wet = 2`). Houses (0,4), (2,4), (5,4). B1 (0,3) → (0,4), B3 (5,3) → (5,4), P spitter (2,2)
lob (2,4). F (4,3) on the wet row.

- **Bolt the wet row (bad).** S (3,0) bolts (3,3), 3 S: wet conducts → the chain covers (0,3)–(5,3).
  B1 dies, F 3→1, B3 dies. Weather: Calm (wet 2→1 first). Drowned: P → (2,4) house → glass 4.
  → 2 kills, F −2, glass −1. **bad ✓**
- **Frost the spitter, bolt the row (best).** F (4,3) → (3,2) (2 steps, off the wet row) and rimes P
  (W of her): the frost bites for 2 → P dies. Bolt (3,3): B1, B3 die; nobody else on the row → **won**
  on the bolt. → 3 kills, 0 damage, glass 5. **best ✓**
- **Step off, shove it on, bolt (best).** F → (4,2). G (2,1) gusts S: line (2,2), (2,3), (2,4): P (2,2)
  → (2,3) wet ground (Gust's hit takes P to 1 first). Bolt (3,3): chain (0,3)–(5,3) hits P, B3, B1 →
  all die → **won** on the bolt. → 3 kills, 0 damage. **best ✓**

### G. Situation 7 — Last turn: ignore the kills (turn 5/5, glass 2, Calm)

Houses (1,4), (3,4), (4,4). H shellback (1,3) 3 HP melee 2 (0,+1) → (1,4). B (3,3) → (3,4). P spitter
(5,0) lob (4,4).

- **Take the kills (bad).** S (3,0) bolts B (3,3) → dies. F (0,3) freezes H (E of her). Drowned: H
  skips; P → (4,4) → glass 1. Final turn → won on glass 1. → 1 kill, glass −1. **bad ✓**
- **Shove the beetle down (bad).** S bolts P (5,0), 2 E → dies. F rimes H (2 − 2 armor = 0 since depth18, frozen).
  G (4,2) → (3,2), gusts S: B takes 1 (2→1); line (3,3), (3,4), (3,5): B (3,3) → (3,4) is a house →
  bump: B dies, house hit → glass 1. Drowned: H skips. Final turn → won on glass 1. → 2 kills,
  glass −1. **bad ✓** (a house is broken that didn't need to be)
- **Shove the beetle sideways (best).** S bolts P → dies. F rimes H. G (4,2) → (4,3), gusts W: B, first
  in line, takes 1 (2→1); line (3,3), (2,3), (1,3) farthest first: H braced → resists (frozen units
  slide now, R-6.6, but braced still holds); (2,3) empty; B (3,3) → (2,3).
  Drowned: H skips; B's swing (2,3)+(0,1) = (2,4) grass. Final turn → **won**, glass 2. **best ✓**
  (F-3: B isn't actually "stopped" by H with a 1-tile gust.)

### H. Situation 8 — The Maelstrom pulls (boss turn 3, glass 4, Calm)

Mouth (2,2)–(3,3), M 3/8 HP. Ring = the 12 tiles around it, including (1,2) (G) and the diagonal
(4,1) (B1). Houses (5,0), (0,5). B1 (4,1) → (3,1). B2 (5,1) melee (0,−1) → (5,0) house.

- **All-in on the boss (bad).** S (5,3) bolts (3,3), 2 W, a footprint tile → M 3→1. Drowned: M acts
  first: ring in reading order: B1 (4,1) eaten (kill), G (1,2) eaten (down; eating is not damage, so wright damage stays 0). B2 → (5,0) house →
  glass 3. → wright lost, glass −1. **bad ✓**
- **Step out, hit the boss (ok).** G (1,2) → (0,1) (out of the ring). S bolts M → 1. Drowned: M eats B1.
  B2 → house → glass 3. → 1 kill, glass −1. **ok ✓**
- **Step out, kill the outlier (best).** G → (0,1). S bolts (5,1), 2 N → B2 dies. Drowned: M eats B1.
  → 2 kills, 0 damage, glass 4. **best ✓**

### I. Situation 9 — Same turn, three upgrades (glass 5, Calm)

Water (1,1), (3,1), (4,1), (1,2). Houses (1,0), (3,2), (3,5). Chasm (5,4), (5,5). B1 (1,1) melee
(0,−1) → (1,0) house. B2 (3,1) → (3,2) house. B3 (3,4) → (3,5) house.

- **Take Arc (best).** S (5,1) bolts (4,1), 1 W. Chain: (4,1) → W (3,1) depth 1. From (3,1): N (3,0) g,
  E visited, S (3,2) house, W (2,1) ground → **Arc**: (2,1) is not ice/frozen/Siphon and (1,1) conducts →
  jump to (1,1) depth 2. From (1,1): S (1,2) ✓ depth 3. Hits B2, B1 → both die. G (1,4) gusts E: line
  (2,4), (3,4), (4,4): B3 takes 1 (2→1), → (4,4). Drowned: B3's swing (4,5) grass. → 2 kills,
  glass 5. **best ✓**
- **Take Grounded (bad).** Same bolt: no jump → chain (4,1), (3,1) → B2 dies. Gust B3 → (4,4).
  Drowned: B1 → (1,0) house → glass 4. → 1 kill, glass −1. **bad ✓**
- **Take Headwind (ok).** Bolt → B2 dies. G gusts E with 2 tiles: B3 (3,4) → (4,4) → (5,4) chasm → falls.
  Drowned: B1 → house → glass 4. → 2 kills, glass −1. **ok ✓**

### J. Situation 101 — Bolt the channel (Dredger, boss turn 1, glass 5, Calm)

6×6. Water (1,2)–(4,2) (the leat). House (2,4). D Dredger (2,2) 5/5 HP, conductive, `line` S length 4
for 1 with dig → (2,3), (2,4) house, (2,5) (the fourth tile is off the 6×6 board). B beetle (4,2) melee (+1,0) → (5,2). S (0,2), F (2,1),
G (4,4).

- **Bolt the leat (ok).** S bolts (1,2), 1 E, water. The Dredger conducts (R-11.7b): chain (1,2) →
  (2,2) → (3,2) → (4,2). D 5→3, B dies. Drowned: D digs (2,3) to water, hits the house (2,4) → glass 4,
  digs (2,5). → 1 kill, glass −1, 0 damage. **ok ✓**
- **Freeze it first: the ice breaks the wire (bad).** F (2,1) rimes D (S of her): 2 damage (5→3),
  frozen. S bolts (1,2): (2,2) holds an ice block → the chain is (1,2) alone, empty. Drowned: D
  frozen, skips; B swings at (5,2), empty. → 0 kills, glass 5, D 3, B alive. **bad ✓**
- **Bolt the leat, then freeze it (best).** Bolt (1,2) as above → D 3, B dies. F rimes D → D 1,
  frozen. Drowned: D frozen, skips. → 1 kill, glass 5, 0 damage. **best ✓**

### K. Situation 102 — Feed the chain (Anchor, boss turn 1, glass 5, Calm)

6×6, all ground but the house (0,2). A Anchor (3,2)–(4,3) at 10 of 16 HP (not wounded), size 2,
braced, can't be frozen; chain along row 2 (`dir` E, both ways), length 4, bite 1, drag 2. East from
(4,2): (5,2), empty. West from (3,2): (2,2), (1,2), (0,2) house. B beetle (2,1) melee (0,−1) → (2,0)
= G. G (2,0), S (3,5), F (5,5).

- **Bolt it and let the chain land (bad).** S bolts (3,3), a footprint tile → A 10→8. Drowned: A
  acts first: the east end catches nothing; the west end finds nothing on (2,2), (1,2) and catches
  the house (0,2) → glass 4. B hits G at (2,0): 3→2. → 0 kills, glass −1, 1 damage. **bad ✓**
- **Stand Osric in the chain (ok).** G (2,0) → (1,2). Bolt (3,3) → A 8. Drowned: the west end catches
  G at (1,2): the bite, G 3→2; then the drag E 2 (cause `drag`): to (2,2), then into A → bump: G 2→1,
  A 8→7. The house is untouched. B swings at (2,0), now empty. → 0 kills, glass 5, 2 damage.
  **ok ✓**
- **Gust the beetle into the chain (best).** G (2,0) gusts S: B takes 1 (2→1), then (2,1) → (2,2).
  Bolt (3,3) → A 8. Drowned: the west end catches B at (2,2): the bite kills it, and the chain is
  spent on it, so the house is safe. → 1 kill, glass 5, 0 damage, A 8. **best ✓**

### L. Situation 103 — Strike while they are linked (Choir, boss turn 1, glass 5, Calm)

6×6. Water (1,2)–(4,2) (the pool) and (4,4). House (0,0). Three singers, 8/8 HP each, conductive:
C1 (1,2) floods the 2×2 at (0,0) (the house); C2 (4,2) floods the 2×2 at (4,3); C3 (4,4) floods the
2×2 at (2,3). Turn 1 is odd, so all three flood (R-11.7f). S (1,5), F (1,1), G (4,5).

- **Bolt the pool (ok).** S bolts (1,2): chain (1,2) → (2,2) → (3,2) → (4,2) → C1 8→6, C2 8→6 (C3 on
  (4,4) isn't linked yet). Drowned: C1 floods (0,0)–(1,1): the house is hit → glass 4, the other
  ground turns to water; C2 floods (4,3), (5,3), (5,4) ((4,4) is already water), which links C3 to the
  pool; C3 floods (2,3)–(3,4). → 0 kills, glass −1. **ok ✓**
- **Freeze the house-singer first: the shatter thaws it (bad).** F (1,1) rimes C1 (S of her): 2
  damage (8→6), frozen. S bolts (1,2): the target is an ice block, so nothing chains, and C1
  shatters: 2 + 2 = 4 (6→2) and thaws. Drowned: the thawed C1 floods the house → glass 4; C2 and C3
  flood. → 0 kills, glass −1, C1 2, C2 8. **bad ✓**
- **Bolt the pool, then freeze the house-singer (best).** Bolt (1,2) → C1 6, C2 6, C3 8. F rimes C1
  → C1 4, frozen. Drowned: C1 skips; C2 and C3 flood. → 0 kills, glass 5. **best ✓**

### M. Situation 104 — Both ways at once (Anchor, boss turn 1, glass 5, Calm)

8×6, all ground but the houses (0,2) and (7,2) and a chasm (5,2). A Anchor (3,2)–(4,3) at 10 of 16
HP; chain along row 2 (`dir` E, both ways), length 4, bite 1, drag 2. East from (4,2): (5,2) chasm,
(6,2), (7,2) house. West from (3,2): (2,2), (1,2), (0,2) house. B beetle (6,3) melee (+1,0) → (7,3).
S (1,3), F (1,1), G (6,4).

- **Just bolt it: both chains land (bad).** S bolts (3,3) → A 10→8. Drowned: the east end passes
  over the chasm and catches the house (7,2) → glass 4; the west end catches the house (0,2) →
  glass 3. B swings at (7,3), empty. → 0 kills, glass −2, 0 damage. **bad ✓**
- **Gust the beetle into the east chain (ok).** G (6,4) gusts N: B takes 1 (2→1), (6,3) → (6,2).
  Bolt (3,3) → A 8. Drowned: the east end catches B at (6,2): the bite kills it. The west end catches
  the house (0,2) → glass 4. → 1 kill, glass −1, 0 damage. **ok ✓**
- **Feed the east chain, and hold the west one with ice (best).** Gust as above. S (1,3) → (1,2).
  S bolts (3,2), 2 E of her, a footprint tile → A 8. F (1,1) rimes S (S of her) → frozen (a wright
  takes no Rime damage). Drowned: the east end's bite kills B; the west end catches S at (1,2):
  frozen, she takes 0, and the drag slides her as an ice block (R-6.6) into the Anchor: she takes 0,
  A 8→7. Neither house is reached. → 1 kill, glass 5, 0 damage. **best ✓**
