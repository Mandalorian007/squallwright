# Stormwright: situations

Nine turns from across a run, cut down to 6×6 boards, plus four region-boss turns (Phase 7; one of them is 8×6). Each one has three lines of play, and exactly one of them is the best line. These are copied from the design board (https://claude.ai/artifact/HohLzNG3rVZumga9fhpRkq), where you can play them out. They are meant to be the rules engine's first headless test cases: set up the board, apply a line, and check the outcome.

## Conventions

**Rules summary (situation scale):** Bolt does 2 and chains through water and wet ground · Gust pushes a line 1 tile · Draft pulls 1 tile · Rime freezes a unit or water · Ice breaks chains · Bump does 1 to both · House hit is −1 glass.

**Coordinates:** `(x, y)`, with x as the column (0 = left) and y as the row (0 = top). Maps are listed top row first.

**Map legend:** `g` moss/land · `w` water · `d` wet ground · `h` house · `c` chasm · `r` rock · `m` Maelstrom mouth

**Units:** wrights are **S** Stormcaller (Wren), **G** Galewright (Osric) and **F** Frostwarden (Hesper), 3 HP each. An enemy intent is either a melee offset `m:(dx,dy)` from the enemy's tile or an artillery target `a:(x,y)`.

**Outcome rating:** `best` / `ok` / `bad`. The outcome is measured as kills, houses hit (glass lost) and wright damage.

---

## Phase 1: Opening
*Tempo. Spawns are marked a turn ahead: blocking them costs HP, letting them surface costs turns.*

### 1. Block the surface (Tempo · spawns)
Turn 1 / 5 · glass 7 · Almanac: Calm · spawn marks at (4,1), (1,1)

Two Drowned will surface on the marked tiles at the end of this turn. A wright standing on a mark blocks it but takes 1 damage. One beetle is already aimed at a house.

```
gggggg
gggggg
gggggg
gggggg
gghggg
gggggg
```
Units: S(2,0) · G(3,2) · F(0,2) · beetle B(2,3) 2HP m:(0,1) · pending spawns N1 beetle (4,1), N2 beetle (1,1)

| Line | Rating | Plays | Result |
|---|---|---|---|
| Kill the beetle | ok | S bolts B. Both spawns surface. | The house is safe, but two fresh Drowned surface and next turn starts two against three with nobody in position. 1 kill. |
| Block both spawns | bad | G → (4,1), F → (1,1). B hits the house. Spawns blocked, G and F take 1 each. | The house takes the hit. Glass −1 and 2 wright damage. |
| **Kill it and block both** | **best** | S bolts B; G → (4,1), F → (1,1); spawns blocked, G and F take 1 each. | Two points of wright damage buys an empty board. Early on, tempo is worth more than HP. |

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
| Bolt the river now | bad | S bolts (2,1); the chain hits B1, B2, B3 and F. | Three kills, but the Frostwarden drops to 1 HP. |
| **Draft her out, then bolt** | **best** | G drafts F to (3,2); S bolts the river; F keeps her action. | 3 kills, no damage, and the Frostwarden still has her action. |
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
| **Gust it out, then bolt** | **best** | G gusts Q down to (2,2); S bolts (1,1); the chain runs (1,1)→(2,1)→(3,1)→(3,2)→(3,3)→(4,3). Q swings at grass. | 2 kills, no damage. |
| Freeze it, then bolt | bad | F → (2,2) and freezes Q; ice stops the bolt at (1,1); both beetles hit houses. | Glass −2. |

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
| Freeze the west beetle | bad | F → (2,2) then freeze B1. Weather: B2 falls; G bumps into the ice block (G −1). B1 skips its attack. | 1 kill, Galewright −1, frozen beetle survives. |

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
| Bolt a beetle, freeze the spitter | bad | S bolts B2; F freezes P; the frost catches nothing; B1 hits the west house. | 1 kill, glass −1. |
| Draft one in, bolt the spitter | bad | G drafts B1 to (1,2); S bolts P; the frost freezes B1; B2 hits its house. | 1 kill, glass −1. |
| **Draft, bolt, freeze** | **best** | G drafts B1 to (1,2); S bolts B2; F freezes P; the frost freezes B1. | Every attack stopped, 1 kill. |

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
| Freeze the spitter, bolt the row | ok | F → (3,2) and freezes P; S bolts row 3. | 2 kills, no damage, but the spitter is still on the board. |
| **Step off, shove it on, bolt** | **best** | F → (4,2); G gusts P to (2,3); S bolts row 3 and hits B1, P and B3. | 3 kills, no damage. |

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
| Shove the beetle down | bad | S bolts P; F freezes H; G → (3,2) and gusts B down: it bumps the house (−1), then B attacks it again. | Glass hits 0. |
| **Shove the beetle sideways** | **best** | S bolts P; F freezes H; G → (4,3) and gusts west: B → (2,3), next to the braced H. B swings at grass. | Glass holds at 2: battle won. |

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
| **Take Arc** | **best** | Bolt (4,1) → (3,1) → jumps the gap at (2,1) → (1,1) → (1,2), hitting B2 and B1. G gusts B3 to (4,4); it swings at grass. | 2 kills, no damage. |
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
| Freeze it first: the ice breaks the wire | bad | F rimes D, then S bolts (1,2). The frozen Dredger stops the chain. | Nothing is hit. D skips; B swings at empty ground. 0 kills, D unhurt. |
| **Bolt the leat, then freeze it** | **best** | S bolts (1,2); then F rimes D. | D 5→3, B dies, and the frozen Dredger skips its dig. 1 kill, glass 5. Order matters: wire first, ice second. |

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
| **Gust the beetle into the chain** | **best** | G gusts B south to (2,2); S bolts A. The west end bites B and drags it into A. | B dies (bite, then bump); A 8→7. 1 kill, glass 5, no wright damage. |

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
| Gust the beetle into the east chain | ok | G gusts B north to (6,2); S bolts A. The east end bites B and drags it onto the chasm: it falls. The west end still reaches its house. | A 8, B dies. 1 kill, glass −1. |
| **Feed the east chain, and hold the west one with ice** | **best** | G gusts B to (6,2). S → (1,2) and bolts A from there; F rimes S. The east end drags B into the chasm; the west end catches S, frozen: no bite, no drag. | A 8, B dies. 1 kill, glass 5, no wright damage. |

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
| Freeze the house-singer first: the ice takes the bolt | bad | F rimes C1, then S bolts (1,2). The bolt lands on ice. | No damage at all. C1 skips; the others flood. Glass 5. |
| **Bolt the pool, then freeze the house-singer** | **best** | S bolts (1,2); then F rimes C1. | C1 and C2 to 6, and C1 skips its flood. Glass 5. |

---

**Note for the engine:** a few of these lines were scripted by hand for the board and may simplify the rules a little. When the real engine resolves these, treat the outcome ratings as the spec, and flag any line where the rules as written give a different result.
