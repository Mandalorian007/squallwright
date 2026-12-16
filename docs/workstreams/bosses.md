# Workstream: bosses (M3)

## Brief

You are the bosses lane of Stormwright, an Into-the-Breach-style weather-tactics game. Its rules are a pure, deterministic engine in src/rules: no DOM, no Math.random, seeded through rng.ts, `applyAction(state, action) → {state, events}`. The board must tell the truth, so every boss move is telegraphed before the player commits.

- Worktree: `.claude/worktrees/bosses`
- Branch: ws/bosses, fresh off main at fef6b93
- Follow docs/workstreams/_common.md.

Read first:
- CLAUDE.md
- docs/design.md: the bosses are on the region lines. Reedwater: the Dredger, which digs new channels each turn. Gale Cliffs: the Anchor, a Shellback grown so huge it never moves, so you move everything else. Rime Fens: the Choir, Tidecallers linked into one flood.
- docs/rules.md: all of it, especially R-10 to R-12, the Maelstrom and the Engine.
- docs/architecture.md
- src/rules/types.ts
- docs/workstreams/regions.md: the "Boss proposals" for the Anchor and the Choir.
- docs/workstreams/bay.md
- DECISIONS D-022 to D-025
- src/content/data/units.json and the boss maps: reedwater/mill-dam, gale-cliffs/blowhole, rime-fens/still-pool.

Save this brief as the top of a new docs/workstreams/bosses.md, with your Log below it.

**Goal: M3.** Build the three real region bosses, replacing the Maelstrom stand-ins on mill-dam, blowhole and still-pool. The-eye stays the Maelstrom-then-Engine final.

**1. Spec first.** Write the exact rules for each boss as a proposed rules.md section, "R-12.x proposals", in your doc. Do not edit docs/rules.md, which is PM-only. Each spec covers:
- HP, size and phases
- intent and telegraph, shown a turn ahead wherever it acts
- interaction with push, freeze, wet, ice and chains
- deterministic order of resolution
- what makes it fun to solve
- two or three scenario tests in the style of docs/situations.md

Keep each boss to one clear idea:
- **Dredger:** digs a channel. Tiles become water along a telegraphed line, which changes how chains run.
- **Anchor:** cannot be moved, and drags or bumps along a fixed visible line. Use the regions lane's proposal, or improve on it.
- **Choir:** linked Tidecallers that flood and frost. Bolts reach it only through water.

**2. Implement** in src/rules (new files where possible), with unit tests and scenario tests in src/rules/situations/ or alongside. Add the units to units.json and update the three boss maps.

Contract changes to src/rules/types.ts (for example new unit flags, intent kinds or event kinds) must be additive. List every one of them in your doc under "Contract changes for PM review". The PM reviews them at merge. Other lanes (render, fx, hud) will need to draw any new intent or event kinds, so list those under Requests with exact shapes.

**3. Balance (D-022/D-025).** Each boss wins 75–90% for the bot. The full real route stays at 45–65% (`pnpm balance -- 300`). Each boss lasts about 4–7 minutes for the bot (estimated). Use the existing bot. A bot2 lane is concurrently making the bot finish bosses better, so note which numbers are provisional.

**4. Determinism.** Use the soak (`pnpm soak:run 100`). Previews must equal results.

**Owns:**
- src/rules/** (new boss code, plus edits needed in resolution)
- additive types.ts changes, which need PM review
- src/content/data/units.json (boss entries)
- the three boss maps
- text.json `regions[*].boss` names
- your doc

Do not touch the render, fx, ui or scenes folders.

**Gate:** `pnpm check` (including all situations and boundaries) and `pnpm build`. Commit on ws/bosses only, and never touch main. Merge main often. Hand back a concise report with the specs summary, contract changes, requests and balance tables.

Coordinator update (mid-lane): bot2 has landed, so the bot now finishes bosses. Aim for each region boss at about 70–85% for this bot, treat the-eye as information only, and keep bosses out of spawn pools (`isBossUnit`).

---

## R-12.x proposals

Shared rules for the three region bosses. Each is "boss: true", so R-6/R-12 boss rules hold as for the Maelstrom unless a line below says otherwise:
- Bosses never take forced moves: they report `pushResisted` with reason `boss`.
- A direct strike on any footprint tile hits the boss once.
- A boss battle (`turnLimit` 0) is won when no boss Drowned is left (R-10.5).

**R-12.x.0 Telegraph order and the wounded rule**

- Bosses telegraph first in the telegraph step (existing `actOrder`), then the other Drowned.
- A region boss has no `nextPhase`. It does not use `bossPhase`, which is reserved for the Engine and its storm fx.
- Instead, a region boss is **wounded** when `hp × 2 ≤ maxHp`. Being wounded is read when the boss picks its intent, so it is always visible on the board a turn ahead. What wounded changes is listed per boss.

**R-12.x.1 Conductive bosses (an exception to R-7.3)**

- R-7.3 says boss footprints never conduct. A unit def with `conductive: true` is the exception: its footprint conducts exactly as the tile under it does.
- On water it conducts, so the chain runs on through it. On ground, or while frozen, it does not.
- Only bosses may be conductive (content validation).
- The R-11.4 conduct bonus (+2 for a destination tile that conducts) applies to conductive bosses as it does to drinkers. The Dredger therefore prefers to wade in its own channel.

**R-12.x.2 Size-2 line origin (a fix that matches the board)**

- A size-2 unit's line starts on the edge it faces. East starts at x + 2, west at x − 1, south at y + 2, north at y − 1.
- It runs along the footprint's top row (for E or W) or left column (for N or S).
- The overlay already drew lines this way, so the rules now agree with the board.

### R-12.1x The Dredger (Reedwater, mill-dam)

*One idea: it digs the wire that kills it.*

- **Stats:** HP 5, move 3, size 1, armor 0, not braced, freezable, `conductive`.
- **Attack:** a line, length 4, damage 1, dig. Wounded (2 HP or less): length 5.
- **Map (mill-dam):** the Dredger starts north of the leat with one beetle. One Drowned surfaces every turn while it lives (`spawnSchedule [1]`); they wade in along its channels.
- **Intent:** the ordinary R-11 line intent: move, then a telegraphed line in one direction. The R-11.4 values apply:
  - a house +10, a wright +6, another Drowned −10;
  - dig +1 per tile;
  - +2 for ending on a conducting tile.
- **Resolution (R-11 line, unchanged):** in line order, each tile is hit, then dug.
  - A house takes a hit.
  - A unit takes 1.
  - Ground becomes water (`tile` with cause `dig`).
- **Interactions:**
  - *Chains:* standing in water, it is part of the water's chain. A bolt anywhere on that body reaches it, and the chain carries on past it.
  - *Freeze:* a frozen Dredger skips its attack (R-8). Frozen, it no longer conducts, so the ice cuts the wire, and it takes no damage while frozen.
  - *Push:* resisted (boss). Bumps against it deal 1 to both.
  - *Ice:* it can walk on ice. Ice is not water, so it does not conduct there.
- **Why it is fun:** each turn it lengthens the river that wires it to your bolts. Order matters: bolt first, then freeze.
- **Scenario (fixture 101, "Bolt the channel"):** Dredger in a leat with a wading beetle, telegraphing a dig south onto a house.
  - ok: bolt the leat. The chain kills the beetle and deals 2 to the Dredger, but the dig still hits the house.
  - bad: freeze first, then bolt. The ice cuts the wire: nothing dies and no damage is dealt.
  - best: bolt, then freeze. The beetle dies, the Dredger takes 2, and the house is spared.

### R-12.2x The Anchor (Gale Cliffs, blowhole)

*One idea: you move everything else.*

- **Stats:** HP 12, move 0, size 2, braced, freezable. It never moves.
- **Map (blowhole):** the Anchor sits in the blowhole pool, with a house two tiles down its west lane and chasm on the cliff edges. A beetle starts beside it, and one Drowned surfaces on turns 1 and 2 (`spawnSchedule [1, 1, 0]`), to give it something to feed on.
- **Attack:** a line, length 4, damage 0, `drag: 2`. Wounded (6 HP or less): drag 3.
- **Intent:**
  - It picks one of four lines from its edges (R-12.x.2).
  - The AI values only the first thing the chain catches: a house 10, a wright 6, another Drowned −10, nothing 0.
  - It ignores the tiles behind what it catches.
- **Resolution (the chain):** walk the line from the edge.
  - The first unit (not the Anchor) or house stops the chain. Terrain does not stop it.
  - A house is hit (glass −1, cause `attack`).
  - A unit takes `damage` if above 0 (0 here). Then it is dragged `drag` tiles back toward the Anchor, through R-6 forced movement with cause `drag`.
  - Everything R-6 does applies to the drag:
    - It stops early at a blocker, and both take a bump (1 each). A unit dragged into the Anchor bumps it, so the Anchor takes 1.
    - A unit falls if dragged across a chasm, and is mired in a bog.
    - It slides on ice.
  - A braced unit resists the drag (`pushResisted`), but it was still caught, so the house behind it is shielded.
  - Nothing past the first catch is touched.
- **Interactions:**
  - *Push and gust:* the Anchor resists them. Everything else can be pushed into its lanes.
  - *Freeze:* a frozen Anchor skips its chain.
  - *Chains:* it never conducts.
- **Why it is fun:** a fixed, readable threat that you feed. Stand a wright in the lane to shield a house and bump the Anchor, or gust a Drowned into the lane. Push Drowned across a chasm, so the chain drags them over it and they fall.
- **Scenario (fixture 102, "Feed the chain"):** a west lane to a house, with a beetle beside the lane.
  - bad: just bolt. The Anchor takes 2 and the house is hit.
  - ok: step Osric into the lane. He is dragged into the Anchor and the bump deals 1. The house is safe, and Osric takes the bump.
  - best: gust the beetle into the lane. It is dragged into the Anchor, the Anchor takes 1 more, and no wright is hurt.

### R-12.3x The Choir (Rime Fens, still-pool)

*One idea: water links them, and water is how your bolts reach them.*

- **Stats:** three singers. Each has HP 8, move 0, size 1, is braced, freezable and `conductive`, and stands on water.
- **Map (still-pool):** two singers share the north pool, and the third stands in a southern channel that floods can link. There is one beetle, and one Drowned surfaces on turn 1 (`spawnSchedule [1, 0]`).
- **Attack:** a flood, size 2, reach 1, `frost: true`.
- **The song alternates by turn parity:**
  - The intent for an **odd** turn is an ordinary flood (R-11 flood: ground becomes water, a house is hit).
  - The intent for an **even** turn is **frost**: the telegraph is the same 2×2 with `frost: true`.
- **Frost resolution:** for each tile of the 2×2, in reading order:
  - Water becomes ice (`tile` with cause `frost`), unless a boss stands on it. The singers never freeze their own pool.
  - A non-flier, freezable, unfrozen unit standing on that water freezes (`freeze` with cause `frost`).
  - Ground, houses and other tiles are untouched. Frost never hits a house.
- **Frost AI value:** water to ice +1, a wright on that water +2, another Drowned in the 2×2 −10.
- **Interactions:**
  - *Chains:* every singer on one water body is hit by a single chain, so a bolt on the pool damages all linked singers.
  - *Flood turns* grow the pool and can link a lone singer.
  - *Frost turns* turn the pool into ice. That cuts links and strands your wrights in place.
  - *Freeze:* rime on a singer stops its song, but a frozen singer does not conduct, so it also cuts the link and takes no damage.
- **Why it is fun:** the board breathes. Strike on the flood turn while they are linked, freeze the singer aimed at a house, and avoid wading on a frost turn.
- **Scenario (fixture 103, "Strike while they are linked"):** two singers share a pool, the third is alone, and one flood is aimed at a house.
  - ok: bolt the pool. Both linked singers take 2, but the house is flooded.
  - bad: freeze the house-singer first. The ice takes the bolt, so nothing is damaged.
  - best: bolt, then freeze. Both linked singers take 2 and the house is safe.

---

## Contract changes for PM review

All are additive, in `src/rules/types.ts`.

1. `UnitDef.conductive?: boolean`: a boss whose footprint conducts like the tile under it (R-12.x.1).
2. `AttackDef` `{ kind: 'flood'; size: 2; reach: number; frost?: boolean }`: the Choir alternates flood and frost.
3. `AttackDef` `{ kind: 'line'; ...; drag?: number }`: the Anchor's chain.
4. `Intent` `{ kind: 'flood'; x: number; y: number; frost?: boolean }`.
5. `Intent` `{ kind: 'line'; dir; length; damage; dig; drag?: number }`. With `drag`, the line catches only the first unit or house (R-12.2x).
6. `Cause` gains `'drag'`, used by `push` and `bump` events from the chain.
7. Behaviour changes in `src/rules` (no type change):
   - `conducts()` honours `conductive`.
   - The size-2 line origin moves to the facing edge, matching the overlay. No existing content had a size-2 line attacker, so nothing else moves.
   - The R-11.4 conduct bonus extends to conductive bosses.

Out-of-lane edits, flagged for review:
- `src/content/validate.ts`: the new optional keys. `conductive` must be a bool and only on bosses. `frost` must be a bool. `drag` must be an int from 0 to BOARD.
- `src/content/regions.test.ts`: the boss-map expectations now describe the real bosses instead of the Maelstrom.
- `src/content/data/text.json`: the `units.dredger`, `units.anchor` and `units.singer` entries are required by validation.

## Requests

- **render (board / overlays):**
  - `Intent` line with `drag`: draw the chain from the facing edge to the first unit or house it will catch (not the full length). Add an arrow of `drag` tiles back toward the Anchor on the caught unit.
  - `Intent` flood with `frost: true`: draw the 2×2 in rime blue (cold), not as flood water.
  - Models for `dredger`, `anchor` (size 2) and `singer`. They currently fall back to the stand-in.
- **fx / audio:**
  - `push` and `bump` with cause `'drag'` (a chain rattle).
  - `tile` water→ice and `freeze`, both with cause `'frost'`, from the Choir.
- **hud / words:** intent and unit tooltips:
  - "Chain: drags the first thing it catches 2 tiles toward the Anchor."
  - "Frost: the pool freezes, and so does anyone standing in it."
  - "Conducts in water."
  - The `text.json` unit tips I wrote are a first pass for the words lane.
- **bot:** `isBossUnit` already covers all three: the Anchor is size 2, and the Dredger and singers are not in any spawn pool.


## Log

### Hand-back (M3)

**What landed**
- `src/rules/bosses.ts` (new):
  - the wounded rule
  - the line intent with wounded length or drag
  - frost parity, frost value and the frost song
  - the Anchor's chain catch, value and resolution
- `src/rules/drowned.ts`:
  - the size-2 line origin
  - the frost and chain options and values
  - the conduct bonus for conductive bosses
  - attack resolution for frost and the chain
- `src/rules/state.ts`: `conducts()` honours `conductive`.
- `src/rules/types.ts`: additive changes (see Contract changes).
- `src/content/data/units.json`: `dredger`, `anchor` and `singer`.
- The maps `reedwater/mill-dam`, `gale-cliffs/blowhole` and `rime-fens/still-pool`. Still-pool is redrawn as a pool, a channel and an ice ring.
- `text.json`: the region boss names and the three unit text entries.
- Out of lane, flagged: `src/content/validate.ts` and `src/content/regions.test.ts`.
- Tests:
  - `src/rules/situations/boss-fixtures.ts`: three situations, nine lines.
  - `src/rules/situations/bosses.test.ts`, which covers:
    - each situation line: it is legal, its preview equals the applied result, and its forecast equals endTurn
    - 18 unit tests
    - a seeded random walk on each real boss map

**How to see it:** start a run, or with the dev route, load `?scene=battle&map=mill-dam` (or blowhole, still-pool). Until render adds models, the bosses draw with the stand-in shape.

**Balance** (`pnpm balance -- 300`, after merging bot2 at 12ea785)

| Map | Bot wins | Turns | Glass lost | Lost 2+ | Est. min (median) |
|---|---|---|---|---|---|
| mill-dam (Dredger) | 93% | 8.5 | 2.3 | 49% | 5.4 (4.3) |
| blowhole (Anchor) | 99% | 7.0 | 1.3 | 36% | 4.5 (4.4) |
| still-pool (Choir) | 99% | 10.1 | 1.9 | 56% | 6.5 (6.6) |
| the-eye (info only) | 99% | 7.0 | 0.2 | 3% | 4.1 (4.0) |

| Run | Runs won |
|---|---|
| Reedwater as played | 87% |
| Gale Cliffs as played | 88% |
| Rime Fens as played | 81% |
| Drowned Bay as played | 98% |
| **Full run, real route** | **51%** (53% in `soak:run 100`) |

- Where runs are lost: 87 of 147 at a region boss, 59 in a regular battle, 1 at the final. The bosses do most of the killing (D-022).
- Each boss lasts 4.3–6.6 minutes (median), inside 4–7.

**Two targets conflict.** Each boss wins 70–85% from a full glass (the brief said 75–90%), while the route holds at 45–65%. The glass carries over, so runs reach the bosses with 3–5 glass, not 7.
- I tested bosses at 73–79% from full (Dredger HP 7 with a spawn every turn, Anchor HP 14 with a spawn every turn, singers HP 8 with reach 2): the route fell to **5%**. Bosses at 89–93% from full put it at 45–51%.
- For three bosses to leave the route at 45–65%, each must lose only about 10–15% of the runs that reach it, and that means about 90–99% from a full glass.
- I tuned to the route (the binding target in D-024) and report the from-full rates as they are. If the PM wants 70–85% from full, the run's mending (R-14.2) has to give more back before bosses, for example a full glass before each region boss. That is a contract change I have not made.

**Tuning notes**
- Boss HP mostly sets fight length. It barely moves the win rate, because the new bot always gets through the HP.
- Glass pressure decides wins: house hits per turn. The levers that move it, strongest first:
  1. endless surfacing (`spawnSchedule [1]`)
  2. flood reach (the Choir at reach 2 costs about 4 glass even in a win)
  3. the Dredger's move and line length
- The Anchor's own chain is easy for this bot to block. Its glass cost comes mostly from adds.
- Spawn schedules repeat their last entry. `[1]` surfaces forever, while `[1, 1, 0]` is two early spawns. Between those there is a cliff: mill-dam with `[1, 1, 1, 1, 0]` wins 100%, with `[1]` it wins 88–93%.
- All numbers are provisional on the bot. A better boss finisher raises them, and a smarter mend/upgrade policy raises the route.

**Determinism:** `pnpm soak:run 100` completed 100 of 100 runs:
- no throws
- deterministic across reloads
- saves round-trip
- previews tell the truth
- 53% won

**Verified vs assumed**
- Verified by tests and the soak:
  - the rules for all three bosses
  - preview equals apply on every situation line and on random walks
  - forecast equals endTurn
  - content validation
- Verified by balance only: the win and length numbers, for this bot.
- Assumed: how the bosses read on the board. The render lane still has to draw the chain catch and the frost 2×2 (Requests).

**Open issues**
- Region bosses have no visual of their own yet (render request).
- The Anchor's personal threat is light for this bot. A stronger version could chain both ways along its axis, or catch two things when wounded. I'd rather the PM see it on the board first.
- The words lane should rewrite my `text.json` unit tips.
