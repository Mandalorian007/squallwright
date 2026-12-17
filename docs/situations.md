# Squallwright: situations

Nine turns from across a run, cut down to 6×6 boards, plus four region-boss turns (Phase 7; one of them is 8×6). Each one has three lines of play, and exactly one of them is the best line. These are copied from the design board (https://claude.ai/artifact/HohLzNG3rVZumga9fhpRkq), where you can play them out. They are meant to be the rules engine's first headless test cases: set up the board, apply a line, and check the outcome.

## Conventions

**Rules summary (situation scale):** Bolt does 2 and chains through water and wet ground · Gust hits the first unit for 1, then pushes a line 1 tile · Draft reaches the first unit 2–4 away; a Drowned takes 1, then it is pulled up to 2 tiles · Rime reaches the first unit or water up to 4 away: a Drowned takes 2 and freezes · A frozen Drowned takes +2 from the next hit and thaws · Frozen units slide when pushed · Water stops a pushed Drowned · Ice breaks chains · A bump hits a Drowned for 2 and a wright or a boss for 1 · House hit is −1 glass · No Drowned left on the board wins the battle at once ("Shore cleared"); pending marks wash out.

**Drowned HP in the situations:** a beetle or spitter has 3 HP in a real battle, but every beetle and spitter on these boards starts **wounded at 2 HP**, so one bolt still kills it and each puzzle turns on where things stand, not on HP sums. A `2HP` below means 2 of 3.

**Changes for every-wright-kills (squad8).** Gust, Draft and Rime can now kill, shatter is baseline and an empty shore wins at once. Each situation that changed has a short note under its table saying which lines changed and why. The full resolution is in `docs/rules.md`, Appendix A–M.

**Changes for Osric's kills (osric9).** Draft hits a Drowned for 1 before it pulls (a wright takes nothing, so Draft still rescues) and reaches 2–4 tiles; a bump hits a Drowned for 2 (a wright or a boss still 1); Rime reaches 1–4. Every line's outcome in all thirteen situations is unchanged (the fixtures run on the new numbers and the scenario tests pass as written), so no rating moved. The notes that changed:
- **2. Get her out of the chain:** Draft on Hesper still does her no harm: the yank hits only the Drowned.
- **5. Let the frost lock them:** the drafted B1 takes the yank (2→1) and still stops mired at (1,2); it lives, so the frost still has to hold it.
- **7. Last turn: ignore the kills:** in "Shove the beetle down" the bump into the house now does 2 to B (it died either way); the house is still hit, so the line is still bad.
- **102 and 104 (the Anchor):** a Drowned dragged into the Anchor takes 2; the Anchor, a boss, still takes 1.

**Coordinates:** `(x, y)`, with x as the column (0 = left) and y as the row (0 = top). Maps are listed top row first.

**Map legend:** `g` moss/land · `w` water · `d` wet ground · `h` house · `c` chasm · `r` rock · `m` Maelstrom mouth

**Units:** wrights are **S** Stormcaller (Wren), **G** Galewright (Osric) and **F** Frostwarden (Hesper), 3 HP each. An enemy intent is either a melee offset `m:(dx,dy)` from the enemy's tile or an artillery target `a:(x,y)`.

**Outcome rating:** `best` / `ok` / `bad`. The outcome is measured as kills, houses hit (glass lost) and wright damage.

**The first battle (onboard1, D-030a).** These boards are puzzles; the battle a new player meets first is real Millrace (8×8). Its turn 1 threatens one house, the mill: on every seed a run can draw, the End turn forecast after deploy shows at most 1 house hit. The tutorial's line (seed `tut`, pinned by `src/game/tutorial/tutorial.test.ts`) is Hesper steps to (4,6); Osric moves to (2,4) and gusts (2,3), driving the beetle in the race back onto the one at the mill; Wren stands on the spawn mark at (1,4) and bolts (1,2), which chains through both. The turn ends with the mill unhit and the spawn blocked. Lose it anyway and the battle is offered again; it never ends the run.

---

## Phase 1: Opening
*Tempo. Spawns are marked a turn ahead: blocking them costs HP, letting them surface costs turns.*

### 1. Block the surface (Tempo · spawns)
Turn 1 / 5 · glass 7 · Almanac: Calm · spawn marks at (4,1), (1,1)

Two Drowned will surface on the marked tiles at the end of this turn. A wright standing on a mark blocks it but takes 1 damage. One beetle is already aimed at a house, and a shellback, too tough to kill this turn, waits in the corner behind a rock.

```
ggggrg
gggggg
gggggg
gggggg
gghggg
gggggg
```
Units: S(2,0) · G(3,2) · F(0,2) · beetle B(2,3) 2HP m:(0,1) · shellback K(5,0) 3HP armor 1, no intent yet · pending spawns N1 beetle (4,1), N2 beetle (1,1)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Kill the beetle | ok | S bolts B. Both spawns surface. | The house is safe, but two fresh Drowned surface beside the shellback: next turn starts three against three with nobody in position. 1 kill. |
| Block both spawns | bad | G → (4,1), F → (1,1). B hits the house. Spawns blocked, G and F take 1 each. | The house takes the hit. Glass −1 and 2 wright damage. |
| **Kill it and block both** | **best** | S bolts B; G → (4,1), F → (1,1); spawns blocked, G and F take 1 each. | Two points of wright damage keep two Drowned off the shore: next turn it is three wrights against one shellback. Early on, tempo is worth more than HP. |

*Changes for every-wright-kills (squad8):* the best line ended in a win (shore cleared) after the surface step, since no Drowned and no mark was left. Ratings unchanged.

*Changes for the shore-clear win (tune10):* an empty shore now wins the moment the last Drowned dies, and pending marks wash out. On the old board, bolting the beetle won at once and the marks never mattered, so the board gained the shellback K in the top-right corner and a rock at (4,0) that shields it from a frost down the top row. No line can kill it this turn (every reachable turn was searched: Hesper can't reach a line to it, and Wren and Osric together do at most 2 to an armored, braced shellback), so the shore stays held and the marks still surface. The best line no longer wins the battle; it leaves one Drowned instead of three. Ratings unchanged. A sharper best line also exists: Wren steps to (2,1) and bolts B, Osric steps to (5,1) and drafts her onto the mark at (4,1), Hesper steps to (1,1) and rimes Wren, who is frozen and blocks for nothing. That is 1 kill, no glass and 1 wright damage.

---

## Phase 2: Mid-battle
*Positioning and chains. What is standing in the water matters more than what you aim at.*

### 2. Get her out of the chain (Friendly fire)
Turn 2 / 5 · glass 4 · Almanac: Calm

Three Drowned stand in one river, and your Frostwarden is wading in it. A bolt into the river hits everything the water touches, her included.

```
gggggg
gwwggg
ggwggg
ggwwwg
gghghg
gggggg
```
Units: S(0,1) · G(3,1) · F(3,3) · B1 beetle (1,1) m:(-1,0) · B2 beetle (2,3) m:(0,1) · B3 beetle (4,3) m:(0,1)

River chain from a bolt at (2,1): (2,1) → (1,1),(2,2) → (2,3) → (3,3) → (4,3)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Bolt the river now | bad | S bolts (2,1); the chain hits B1, B2, B3 and F. | Three kills and the shore is cleared, but the Frostwarden drops to 1 HP. |
| **Draft her out, then bolt** | **best** | G drafts F to (3,2); S bolts the river. | 3 kills, no damage: shore cleared on the bolt. |

*Changes for every-wright-kills (squad8):* both bolt lines kill the last Drowned, so the battle is won on the bolt (shore cleared) with no End turn. Ratings unchanged: the bad line still costs Hesper 2 HP.
| Ice the river to shield her | bad | F → (3,2) then Rime (2,2); the bolt only reaches B1; B2 and B3 hit houses. | 1 kill, glass −2. |

### 3. The Siphon drinks the bolt (Enemy types · Siphon)
Turn 3 / 5 · glass 5 · Almanac: Calm

A Siphon sits at the head of the river. Any chain that reaches it stops there and feeds it. Two beetles downstream are aimed at houses.

```
gggggg
gwwwgg
gggwgg
gggwwg
ggghhg
gggggg
```
Units: S(0,1) · G(2,0) · F(5,2) · Q siphon (2,1) m:(0,1) · B1 beetle (3,3) m:(0,1) · B2 beetle (4,3) m:(0,1)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Bolt the river | bad | S bolts (1,1); the chain reaches Q at (2,1) and is absorbed. Both beetles hit houses. | 0 kills, glass −2. |
| Gust it out, then bolt | ok | G gusts Q down to (2,2) (Q takes 1); S bolts (1,1); the chain runs (1,1)→(2,1)→(3,1)→(3,2)→(3,3)→(4,3). Q swings at grass. | 2 kills, no damage, Q left on 1 HP. |
| **Frost the Siphon, then bolt** | **best** | F → (2,2) and rimes Q: the frost bites for 2 and kills it. S bolts (1,1) and the chain runs the whole river. | 3 kills, no damage: shore cleared. |

*Changes for every-wright-kills (squad8):* was "Freeze it, then bolt" (bad: the ice block stopped the chain). Rime now does 2, which kills the 2 HP Siphon before it can drink, so it is the best line. "Gust it out" drops to ok because it leaves the Siphon alive. The lesson is still "don't feed the Siphon".

---

## Phase 3: Weather turns
*The forecast. Set it up and the weather takes an action for you.*

### 4. Let the wind finish it (Forecast · gust)
Turn 3 / 5 · glass 5 · Almanac: Gust east on row 3

Two beetles are lined up over two houses. The forecast wind pushes everything on row 3 one tile east before enemies attack, and there is a chasm on the right edge.

```
gggggg
gggggc
gggggc
gggggc
gghghc
gggggg
```
Units: S(2,0) · G(1,3) · F(1,2) · B1 beetle (2,3) m:(0,1) · B2 beetle (4,3) m:(0,1)

| Line | Rating | Plays | Result |
|---|---|---|---|
| **Bolt the west beetle** | **best** | S bolts B1. Weather: G → (2,3), B2 → (5,3) and falls. | 2 kills, no damage. |
| Gust the whole row east | bad | G gusts row 3 east: B2 falls, B1 → (3,3). Weather: G → (2,3), B1 → (4,3), which is over the east house. | 1 kill, glass −1. |
| Frost the west beetle | ok | F → (2,2) then rimes B1: the frost bites for 2 and kills it. Weather: B2 falls; G → (2,3). | 2 kills, no damage: shore cleared, but Hesper had to walk in. |

*Changes for every-wright-kills (squad8):* "Freeze the west beetle" (bad) became "Frost the west beetle" (ok): Rime's 2 damage kills the wounded beetle. The best line (bolt it) now wins after the weather step, shore cleared. In "Gust the whole row east" B1 also takes Gust's 1 (2→1); still bad.

### 5. Let the frost lock them (Forecast · frost)
Turn 4 / 5 · glass 4 · Almanac: Frost (river (1..4, 2) freezes)

Frost is forecast: the river freezes before enemies act, and anything standing in it is frozen and skips its attack. Three attacks are coming, two of them at the west house.

```
gggggg
gggggg
gwwwwg
gggggg
ghgghg
gggggg
```
Units: S(4,0) · G(1,0) · F(5,1) · B1 beetle (1,3) m:(0,1) · B2 beetle (4,3) m:(0,1) · P spitter (5,0) a:(1,4)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Bolt a beetle, frost the spitter | bad | S bolts B2; F rimes P and kills it; the frost catches nothing; B1 hits the west house. | 2 kills, glass −1. |
| Draft one in, bolt the spitter | bad | G drafts B1 to (1,2); S bolts P; the frost freezes B1; B2 hits its house. | 1 kill, glass −1. |
| **Draft, bolt, freeze** | **best** | G drafts B1 to (1,2), where the water stops it; S bolts B2; F rimes P and kills it; the frost freezes B1. | Every attack stopped, 2 kills. |

*Changes for every-wright-kills (squad8):* Rime now kills the 2 HP spitter instead of freezing it (+1 kill in two lines). Draft pulls up to 2, but water ends a forced move, so B1 still stops mired at (1,2). Ratings unchanged.

### 6. Soaked ground (Forecast · rain)
Turn 3 / 5 · glass 5 · Almanac: Calm · last turn's rain left row 3 wet

Two beetles stand on the wet row, a spitter is aimed at the middle house, and your Frostwarden is standing on the wet row too.

```
gggggg
gggggg
gggggg
dddddd
hghggh
gggggg
```
Units: S(3,0) · G(2,1) · F(4,3) · B1 beetle (0,3) m:(0,1) · B3 beetle (5,3) m:(0,1) · P spitter (2,2) a:(2,4)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Bolt the wet row | bad | S bolts (3,3); the chain covers all of row 3 and hits B1, B3 and F (−2). P hits the house. | 2 kills, Frostwarden −2, glass −1. |
| **Frost the spitter, bolt the row** | **best** | F → (3,2), off the wet row, and rimes P: the frost kills it. S bolts row 3. | 3 kills, no damage: shore cleared. |
| **Step off, shove it on, bolt** | **best** | F → (4,2); G gusts P to (2,3) (P takes 1); S bolts row 3 and hits B1, P and B3. | 3 kills, no damage: shore cleared. |

*Changes for every-wright-kills (squad8):* "Freeze the spitter" (ok) became "Frost the spitter" (best): Rime kills the 2 HP spitter. Both lines now win on the bolt. **Flag:** this situation now has two best lines (one Hesper, one Osric), which breaks "exactly one best line". The fixtures accept it; the PM may want a tie-break (for example, make P 3 HP here so only the shove-and-bolt line kills it).

---

## Phase 4: Final turn
*Objectives. On the last turn only damage to the valley counts.*

### 7. Last turn: ignore the kills (Objectives)
Turn 5 / 5 · glass 2 · Almanac: Calm

Final turn: survive it and the battle is won, so kills are worth nothing. Three attacks are aimed at three houses. The Shellback is braced and can't be pushed.

```
gggggg
gggggg
gggggg
gggggg
ghghhg
gggggg
```
Units: S(3,0) · G(4,2) · F(0,3) · H shellback (1,3) 3HP m:(0,1) · B beetle (3,3) m:(0,1) · P spitter (5,0) a:(4,4)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Take the kills | bad | S bolts B; F freezes H; P's shell lands. | A kill that's worth nothing, finishes on glass 1. |
| Shove the beetle down | bad | S bolts P; F rimes H; G → (3,2) and gusts B down: Gust's hit and the bump kill B, but the bump breaks the house (−1). | 2 kills, but glass ends on 1. |
| **Shove the beetle sideways** | **best** | S bolts P; F rimes H; G → (4,3) and gusts west: B takes 1 and moves to (2,3), next to the braced H. B swings at grass. | Glass holds at 2: battle won. |

*Changes for every-wright-kills (squad8):* "Shove the beetle down" no longer loses: Gust's 1 plus the bump kill the beetle, but the house still breaks, so it is still bad (glass 1, not 2). In the best line H holds because it is braced; frozen units now slide, so the resist reason is `braced`, not `frozen`.

---

## Phase 5: Boss
*The Maelstrom rewrites positioning for everyone, its own minions included.*

### 8. The Maelstrom pulls (Boss · pull)
Boss · turn 3 · glass 4 · Almanac: Calm · the boss pulls adjacent units in

The Maelstrom is down to 3 of 8. At the start of the enemy turn it drags every adjacent unit (the ring around its 2×2 mouth) into its mouth, wrights and Drowned alike. Your Galewright is on the edge, and one beetle is out of its reach.

```
gggggh
gggggg
ggmmgg
ggmmgg
gggggg
hggggg
```
Units: S(5,3) · G(1,2) · F(0,4) · M Maelstrom (center 2.5,2.5) 3/8 HP, pull · B1 beetle (4,1) m:(-1,0) · B2 beetle (5,1) m:(0,-1)

| Line | Rating | Plays | Result |
|---|---|---|---|
| All-in on the boss | bad | S bolts M (to 1). M pulls G and B1 in. B2 hits the house. | Wright lost, glass −1. |
| Step out, hit the boss | ok | G → (0,1); S bolts M; M pulls in B1; B2 hits the house. | 1 kill, glass −1. |
| **Step out, kill the outlier** | **best** | G → (0,1); S bolts B2; M pulls in B1. | 2 kills, no damage. The boss can wait for a turn when it's alone. |

---

## Phase 6: Between battles
*Build. The same turn plays out differently with each upgrade.*

### 9. Same turn, three upgrades (Build · upgrades)
Next battle · glass 5 · Almanac: Calm · pick one upgrade

You have one charge core to spend before the next region, where the rivers are broken into short pools. Each upgrade plays this opening turn differently.

```
ghgggg
gwgwwg
gwghgg
gggggg
gggggc
ggghgc
```
Units: S(5,1) · G(1,4) · F(0,3) · B1 beetle (1,1) m:(0,-1) · B2 beetle (3,1) m:(0,1) · B3 beetle (3,4) m:(0,1)

| Line | Rating | Plays | Result |
|---|---|---|---|
| **Take Arc** | **best** | Bolt (4,1) → (3,1) → jumps the gap at (2,1) → (1,1) → (1,2), hitting B2 and B1. G gusts B3 to (4,4) (B3 takes 1); it swings at grass. | 2 kills, no damage. |

*Changes for every-wright-kills (squad8):* Gust's 1 leaves B3 on 1 HP. Ratings unchanged. The Shatter upgrade is gone (shatter is baseline); Hesper's replacement is Splinter.
| Take Grounded | bad | The chain stops at the gap: only B2. G gusts B3 aside; B1 hits its house. | 1 kill, glass −1. |
| Take Squall | ok | Bolt kills B2 only. A two-tile gust pushes B3 to (5,4) into the chasm. B1 hits its house. | 2 kills, glass −1. Better on chasm-heavy maps. |


---

## Phase 7: Region bosses
*Each region ends on a boss (D-026, [rules.md](rules.md) R-11.7). Bosses act first and have no turn limit: the battle is won when no boss is left. These four are fixtures 101–104 in `src/rules/situations/boss-fixtures.ts`, checked by `bosses.test.ts` the same way as the nine. A boss intent is a line `l:(dir,length,damage)` from the boss or a flood `f:(x,y)` on the 2×2 with that top-left tile.*

### 101. Bolt the channel (Dredger · conduction)
Boss turn 1 · glass 5 · Almanac: Calm

The Dredger stands in its own leat and digs a channel south through a house. Unlike other bosses it conducts: a bolt in its water reaches it and runs on. Ice is still ice.

```
gggggg
gggggg
gwwwwg
gggggg
gghggg
gggggg
```
Units: S(0,2) · G(4,4) · F(2,1) · D Dredger (2,2) 5/5 HP, l:(S,4,1) with dig (the fourth tile is off this board) · B beetle (4,2) 2HP m:(1,0)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Bolt the leat | ok | S bolts (1,2): the chain runs through D to B. D digs (2,3), hits the house and digs (2,5). | D 5→3, B dies. Glass −1. |
| Freeze it first: the ice breaks the wire | bad | F rimes D, then S bolts (1,2). The frozen Dredger stops the chain. | Rime does 2 (D 5→3), but the bolt hits nothing. D skips; B swings at empty ground. 0 kills. |
| **Bolt the leat, then freeze it** | **best** | S bolts (1,2); then F rimes D. | D 5→3→1, B dies, and the frozen Dredger skips its dig. 1 kill, glass 5. Order matters: wire first, ice second. |

*Changes for every-wright-kills (squad8):* Rime's 2 damage on the Dredger in both Rime lines. Ratings unchanged.

### 102. Feed the chain (Anchor · forced movement)
Boss turn 1 · glass 5 · Almanac: Calm

The Anchor never moves and can't be frozen. It throws its chain both ways along one row or column. Each end flies over terrain to the first thing on its line: a house is hit; a unit is bitten for 1 and dragged 2 back toward the Anchor. Give it something to catch before the house.

```
gggggg
gggggg
hggggg
gggggg
gggggg
gggggg
```
Units: S(3,5) · G(2,0) · F(5,5) · A Anchor (3,2)–(4,3) 10/16 HP (size 2, on ground), braced, can't be frozen, l:(E,4,1) drag 2, both ways along row 2 (east from (4,2), west from (3,2)) · B beetle (2,1) 2HP m:(0,-1)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Bolt it and let the chain land | bad | S bolts A. The east end catches nothing; the west end reaches the house; B hits G. | A 10→8. Glass −1, 1 wright damage. |
| Stand Osric in the chain | ok | G → (1,2); S bolts A. The west end bites G and drags him into A. | A 8→7 from the bump; G 3→1 (bite, then bump). B swings at the tile G left. House safe. |
| **Gust the beetle into the chain** | **best** | G gusts B south to (2,2) (B takes 1); S bolts A. The west end's bite kills B, and the chain is spent on it. | B dies; A 8. 1 kill, glass 5, no wright damage. |

*Changes for every-wright-kills (squad8):* Gust's 1 means the bite kills B before the drag, so there is no bump on A (A ends at 8, not 7). Ratings unchanged.

### 104. Both ways at once (Anchor · two lanes)
Boss turn 1 · glass 5 · Almanac: Calm

Both ends of the chain have a house to reach. East, the chain flies over a chasm on its way. One answer per lane: something to catch, or something it can't move.

```
gggggggg
gggggggg
hggggcgh
gggggggg
gggggggg
gggggggg
```
Units: S(1,3) · F(1,1) · G(6,4) · A Anchor (3,2)–(4,3) 10/16 HP, l:(E,4,1) drag 2, both ways along row 2 · B beetle (6,3) 2HP m:(1,0)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Just bolt it: both chains land | bad | S bolts A. The east end passes over the chasm to the house (7,2); the west end reaches the house (0,2). | A 10→8. Glass −2. |
| Gust the beetle into the east chain | ok | G gusts B north to (6,2) (B takes 1); S bolts A. The east end's bite kills B. The west end still reaches its house. | A 8, B dies. 1 kill, glass −1. |
| **Feed the east chain, and hold the west one with ice** | **best** | G gusts B to (6,2). S → (1,2) and bolts A from there; F rimes S. The east end's bite kills B; the west end catches S, frozen: she takes nothing, and the drag slides her into A. | A 8→7 from the bump, B dies. 1 kill, glass 5, no wright damage. |

*Changes for every-wright-kills (squad8):* Gust's 1 lets the bite kill B (no fall). Frozen units now slide, so frozen Wren is dragged into the Anchor instead of resisting; she still takes 0 and still shields the west house, and A takes the bump. Ratings unchanged.

### 103. Strike while they are linked (Choir · chains)
Boss turn 1 · glass 5 · Almanac: Calm

Three singers, all bosses. On odd turns they flood; on even turns they sing frost. Two of them share the pool now, and the floods will link the third.

```
hggggg
gggggg
gwwwwg
gggggg
ggggwg
gggggg
```
Units: S(1,5) · G(4,5) · F(1,1) · C1 singer (1,2) 8/8 HP f:(0,0) · C2 singer (4,2) 8/8 HP f:(4,3) · C3 singer (4,4) 8/8 HP f:(2,3)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Bolt the pool | ok | S bolts (1,2): the chain links C1 and C2. All three flood; C1's flood takes the house. | C1 8→6, C2 8→6. Glass −1. |
| Freeze the house-singer first: the shatter thaws it | bad | F rimes C1, then S bolts (1,2). The bolt lands on the ice block: no chain, and C1 shatters and thaws. | C1 8→6→2, C2 untouched. The thawed C1 floods the house. Glass −1. |
| **Bolt the pool, then freeze the house-singer** | **best** | S bolts (1,2); then F rimes C1. | C1 to 4, C2 to 6, and C1 skips its flood. Glass 5. |

*Changes for every-wright-kills (squad8):* Rime does 2 to a singer. In the bad line the bolt now shatters the frozen C1 (+2) and thaws it, so it floods the house: still bad, now for a new reason (the ice is spent before the Drowned step). Ratings unchanged.

---

**Note for the engine:** a few of these lines were scripted by hand for the board and may simplify the rules a little. When the real engine resolves these, treat the outcome ratings as the spec, and flag any line where the rules as written give a different result.
