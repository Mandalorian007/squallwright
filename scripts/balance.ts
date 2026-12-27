// Balance report: the controller bot plays the real rules and content.
//
// 1. Battles: every region's maps, N seeds each, from a full glass. Win rate, turns, actions,
//    glass lost, the share of battles that lost 2 or more glass (D-022) and an estimated length (D-014: player actions × 6 s + enemy-phase events
//    × 0.4 s, target about 5 minutes).
// 2. Full runs (D-020): the bot plays whole runs through the real run flow, so the glass carries
//    over and mending (R-14.2) is applied by the rules. Two lines:
//    - "Reedwater in order": every regular map in the region's pool order, then the boss map;
//    - "10-battle stand-in": the run length of D-013 (10 battles), the regular maps cycled, then
//      the boss map. Only Reedwater exists yet, so this stands in for three regions plus the Bay.
//    - "<Region> in order" for every region: its whole pool in order, then its boss map, as a run
//      of that region alone from a full glass; "<Region> as played": the region as a run plays it
//      (its battle count, maps drawn from its pool, then the boss);
//    - "Full run, real route": the real run flow over every region, the bot choosing the order of
//      the free ones, then the Drowned Bay's final (D-024).
//
//   pnpm balance            100 seeds per map and per run line
//   pnpm balance -- 20      20 seeds
//   pnpm balance -- 50 weir 50 seeds, one map (and no run lines)
//   pnpm balance -- gale-cliffs   one region's maps and its run line (ids mix freely)
//   pnpm balance -- 100 --bot=novice   one bot only (strong or novice; default both)
//   BALANCE_BOT_OPTS='{"mendAt":4}' pnpm balance   bot options (BotOptions), for sweeps
//   BALANCE_PATCH='{"maps":{"mill-dam":{"spawnCap":2}}}' pnpm balance   patch content, for sweeps
//   BALANCE_BOT=./path/to/bot.ts pnpm balance      another bot module (before/after tables)
//
// Two bots play everything (balance2): the strong bot, and the novice, a human proxy that is
// greedy, one-ply and sometimes blind to threats (BotOptions.skill). The strong bot's win rates sit
// near 100% on most maps and hide the curve a player meets, so the tables give both, then:
// 3. Difficulty: both bots side by side per map, with a hand-play length (turns × 40-60 s).
// 4. The route by position: for each of the real route's battles, how many runs reached it, how
//    many of those won it, and the glass going in and lost there.
//
// Every run choice (region order, reward, the core screen) is the bot's own (`chooseBotAction`,
// see `chooseRunAction` in src/game/controller/bot.ts): this script has no stage logic.
//
// The game modules are loaded through Vite's module runner, so `@game/*`, JSON imports and
// extensionless paths resolve exactly as they do in the app and the tests.

import { runnerImport } from 'vite';

type Mod = Record<string, unknown>;
// biome-ignore lint/suspicious/noExplicitAny: the modules are typed in the app, not here.
type Any = any;

async function load(id: string): Promise<Any> {
  const { module } = await runnerImport<Mod>(id, { logLevel: 'silent' });
  return module;
}

const args = process.argv.slice(2);
const seeds = Number(args.find((a) => /^\d+$/.test(a)) ?? 100);
const only = args.filter((a) => !/^\d+$/.test(a) && !a.startsWith('--'));
const botArg = args.find((a) => a.startsWith('--bot='))?.slice(6) ?? 'both';
// difficulty20: --difficulty=calm|squall|tempest plays every battle at that level (default Squall).
const difficulty = args.find((a) => a.startsWith('--difficulty='))?.slice(13) ?? 'squall';

const content = await load('./src/content/index.ts');
const { createRules, GLASS_MAX } = await load('./src/rules/index.ts');
const { createRng } = await load('./src/rules/rng.ts');
const { chooseBotAction } = await load(process.env.BALANCE_BOT ?? './src/game/controller/bot.ts');
// Optional bot options for sweeps, e.g. BALANCE_BOT_OPTS='{"mendAt":4}' (see BotOptions).
const baseOpts = JSON.parse(process.env.BALANCE_BOT_OPTS ?? '{}');
// The casual targets (docs/design.md) are checked against three players: the strong bot, the
// novice (a first-run player who reads the attacks) and the casual (a novice who ignores the
// coming turn 65% of the time, noise 8). `clueless` (blind 100%, noise 10) is a floor, on request.
const bots: { name: string; opts: Any }[] = [
  { name: 'strong', opts: { ...baseOpts, skill: 'strong' } },
  { name: 'novice', opts: { ...baseOpts, skill: 'novice' } },
  { name: 'casual', opts: { ...baseOpts, skill: 'novice', blindChance: 0.65, noise: 8 } },
  { name: 'clueless', opts: { ...baseOpts, skill: 'novice', blindChance: 1, noise: 10 } },
].filter((b) =>
  botArg === 'both'
    ? b.name !== 'clueless'
    : botArg === 'all' || botArg.split(',').includes(b.name),
);
if (bots.length === 0)
  throw new Error(
    `--bot=${botArg}: use strong, novice, casual, clueless, a comma list, both or all`,
  );
/** --runs: skip the per-map tables. --battles: skip the run lines. */
const runsOnly = args.includes('--runs');
const battlesOnly = args.includes('--battles');
/** Seconds a player turn takes by hand (brief: about 40-60 s), for the session-length columns. */
const HAND_S = [40, 60] as const;

const pack = content.loadContent();
// Optional content patch for sweeps: top-level keys of each named map, unit or region are replaced.
// BALANCE_PATCH='{"maps":{"mill-dam":{"spawnCap":2}},"units":{"dredger":{"hp":4}}}'
const patch = JSON.parse(process.env.BALANCE_PATCH ?? '{}');
for (const section of Object.keys(patch)) {
  for (const [id, over] of Object.entries(patch[section])) {
    if (!pack[section]?.[id]) throw new Error(`BALANCE_PATCH: no ${section}.${id}`);
    pack[section][id] = { ...pack[section][id], ...(over as object) };
  }
}
const rules = createRules(pack);
const maps: Any[] = Object.values(pack.maps).filter(
  (m: Any) => !m.dev && (only.length === 0 || only.includes(m.id) || only.includes(m.region)),
);

/** Player actions and enemy-phase events of one or more battles, and the glass they mended. */
interface Tally {
  actions: number;
  enemyEvents: number;
  mended: number;
  /** Player turns ended. */
  turns: number;
}
const tally = (): Tally => ({ actions: 0, enemyEvents: 0, mended: 0, turns: 0 });
const minutesOf = (t: Tally) => (t.actions * 6 + t.enemyEvents * 0.4) / 60;

/**
 * Play the bot with `r` (a RulesApi) until the battle in `state` ends, or, in a run, until the
 * run leaves the battle stage (which settles the battle and applies mending). `t` collects counts.
 */
function playBattle(r: Any, state: Any, rng: Any, t: Tally, botOpts: Any): Any {
  for (let n = 0; n < 3000; n++) {
    const b = state.battle;
    if (!b) break;
    if (state.run ? state.run.stage !== 'battle' : b.phase === 'won' || b.phase === 'lost') break;
    const a = chooseBotAction(r, state, rng, botOpts);
    if (!a) break;
    const res = r.applyAction(state, a);
    if (b.phase === 'player') t.actions++;
    if (a.type === 'endTurn') t.turns++;
    if (a.type === 'endTurn' || a.type === 'confirmDeploy') {
      // Everything after the player's commit until the next player step is the enemy phase.
      const k = res.events.findIndex((e: Any) => e.type === 'step' && e.step === 'player');
      t.enemyEvents += (k < 0 ? res.events : res.events.slice(0, k)).filter(
        (e: Any) => e.type !== 'step',
      ).length;
    }
    for (const e of res.events) {
      if (e.type === 'glassRestored') t.mended += e.glassAfter - e.glassBefore;
    }
    state = res.state;
  }
  return state;
}

// --- 1. Battles -------------------------------------------------------------------------------

interface Row {
  map: string;
  kind: string;
  won: number;
  turns: number;
  actions: number;
  enemyEvents: number;
  glassLost: number;
  wonGlassLost: number;
  /** Battles that lost 2 or more glass (D-022: at least a third should). */
  lost2: number;
  minutes: number;
  /** Minutes of each battle, for the median. */
  each: number[];
  /** The turn each won battle ended on, for the boss-length table (refine3 #6). */
  wonTurns: number[];
  reasons: Record<string, number>;
}

const median = (xs: number[]) => {
  const ys = xs.slice().sort((a, b) => a - b);
  return ys.length === 0 ? 0 : ys[(ys.length - 1) >> 1]!;
};

const f = (x: number, n = seeds, d = 1) => (n === 0 ? '-' : (x / n).toFixed(d));
const pct = (x: number, n = seeds) => (n === 0 ? '-' : `${Math.round((100 * x) / n)}%`);
const list = (o: Record<string, number>) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
/** A hand-play length: `turns` player turns at 40-60 s each, in minutes. */
const hand = (turns: number) =>
  `${((turns * HAND_S[0]) / 60).toFixed(0)}-${((turns * HAND_S[1]) / 60).toFixed(0)}`;

function battleRows(botOpts: Any): Row[] {
  const rows: Row[] = [];
  for (const map of maps) {
    const r: Row = {
      map: map.id,
      kind: map.kind,
      won: 0,
      turns: 0,
      actions: 0,
      enemyEvents: 0,
      glassLost: 0,
      wonGlassLost: 0,
      lost2: 0,
      minutes: 0,
      each: [],
      wonTurns: [],
      reasons: {},
    };
    for (let i = 0; i < seeds; i++) {
      const setup = content.setupForMap(pack, map.id, {
        seed: `balance/${map.id}/${i}`,
        glassMax: GLASS_MAX,
      });
      const t = tally();
      const state = playBattle(
        rules,
        { version: 1, run: null, battle: rules.newBattle({ ...setup, difficulty }) },
        createRng(`balance-bot/${map.id}/${i}`),
        t,
        botOpts,
      );
      const b = state.battle;
      const res = b.result ?? { outcome: 'none', reason: 'cap' };
      if (b.phase === 'won') {
        r.won++;
        r.wonGlassLost += setup.glass - b.glass;
        r.wonTurns.push(b.turn);
      }
      r.reasons[res.reason] = (r.reasons[res.reason] ?? 0) + 1;
      r.turns += b.turn;
      r.actions += t.actions;
      r.enemyEvents += t.enemyEvents;
      r.glassLost += setup.glass - b.glass;
      if (setup.glass - b.glass >= 2) r.lost2++;
      r.minutes += minutesOf(t);
      r.each.push(minutesOf(t));
    }
    rows.push(r);
  }
  return rows;
}

console.log(`Balance: ${seeds} seeds, real rules and content\n`);
const allRows: Record<string, Row[]> = {};
for (const bot of runsOnly ? [] : bots) {
  const rows = battleRows(bot.opts);
  allRows[bot.name] = rows;
  console.log(`Battles, ${bot.name} bot, from a full glass\n`);
  console.log(
    '| Map | Kind | Bot wins | Turns | Player actions | Enemy events | Glass lost | Lost 2+ | Lost in wins | Est. min | Median min | Ends |',
  );
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    console.log(
      `| ${r.map} | ${r.kind} | ${pct(r.won)} | ${f(r.turns)} | ${f(r.actions)} | ${f(r.enemyEvents)} | ${f(r.glassLost)} | ${pct(r.lost2)} | ${f(r.wonGlassLost, r.won)} | ${f(r.minutes)} | ${median(r.each).toFixed(1)} | ${list(r.reasons)} |`,
    );
  }
  console.log('');
}

// --- 1b. Boss length (refine3 #6: a novice finishes every boss in 3-5 turns) ------------------

for (const bot of runsOnly ? [] : bots) {
  const rows = (allRows[bot.name] as Row[]).filter((r) => r.kind !== 'battle');
  if (rows.length === 0) continue;
  console.log(`Boss length, ${bot.name} bot: the turn each win ended on (target 3-5)\n`);
  console.log('| Map | Kind | Wins | Mean | Median | Min | Max | In 3-5 | Under 3 | Over 5 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const ts = r.wonTurns;
    const n = ts.length;
    const mean = n ? ts.reduce((a, b) => a + b, 0) / n : 0;
    const inBand = ts.filter((t) => t >= 3 && t <= 5).length;
    console.log(
      `| ${r.map} | ${r.kind} | ${pct(r.won)} | ${mean.toFixed(1)} | ${median(ts)} | ${n ? Math.min(...ts) : '-'} | ${n ? Math.max(...ts) : '-'} | ${pct(inBand, n)} | ${pct(ts.filter((t) => t < 3).length, n)} | ${pct(ts.filter((t) => t > 5).length, n)} |`,
    );
  }
  console.log('');
}

// --- 3. Difficulty: both bots side by side ----------------------------------------------------

if (allRows.strong && allRows.novice) {
  const strong = allRows.strong as Row[];
  const novice = allRows.novice as Row[];
  console.log(
    'Difficulty, from a full glass (the novice is the human proxy; hand min = strong-bot turns × 40-60 s)\n',
  );
  console.log(
    '| Region | Map | Kind | Strong wins | Novice wins | Strong glass lost | Novice glass lost | Novice lost 2+ | Turns | Hand min |',
  );
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (let i = 0; i < strong.length; i++) {
    const s = strong[i] as Row;
    const n = novice[i] as Row;
    const region = (maps[i] as Any).region;
    console.log(
      `| ${region} | ${s.map} | ${s.kind} | ${pct(s.won)} | ${pct(n.won)} | ${f(s.glassLost)} | ${f(n.glassLost)} | ${pct(n.lost2)} | ${f(s.turns)} | ${hand(s.turns / seeds)} |`,
    );
  }
  console.log('');
}

// --- 2. Full runs -----------------------------------------------------------------------------

const runRegions: Any[] = Object.values(pack.regions).filter(
  (r: Any) => only.length === 0 || only.includes(r.id),
);

/** One position of the real route (battle 1..n): who reached it and what it cost. */
interface Slot {
  reached: number;
  won: number;
  glassIn: number;
  glassLost: number;
  turns: number;
  kinds: Record<string, number>;
}

function runLines(bot: { name: string; opts: Any }, gentle: Record<string, number> | null): void {
  const botOpts = bot.opts;
  /** A run line: its rules, how many battles it has, and when it counts as won. */
  interface Line {
    name: string;
    battles: number;
    rules: Any;
    /** Set up the new run (fix a region's maps), or nothing. */
    prep(state: Any): void;
    /** Won: the run is won, or this line's last region is done. */
    won(run: Any): boolean;
    /** The real route: also report it battle by battle. */
    route?: boolean;
  }
  const lines: Line[] = [];
  const doneWith = (id: string) => (run: Any) =>
    run.stage === 'won' || run.regionsDone.includes(id);
  for (const region of runRegions) {
    // Every map of the pool in order, then the boss: one run of this region alone.
    const order: string[] = [...region.mapPool, region.bossMap];
    const one = (o: string[]) => {
      const runRegion = { ...region, battles: o.length - 1, bossMap: o.at(-1) };
      return createRules({ ...pack, regions: { [region.id]: runRegion } });
    };
    if (process.env.BALANCE_LONG)
      lines.push({
        name: `${region.name} in order`,
        battles: order.length,
        rules: one(order),
        prep: (st) => {
          st.run.regionMaps[region.id] = order.slice();
        },
        won: doneWith(region.id),
      });
    // The region as a run plays it: its own battle count from its pool, then the boss.
    lines.push({
      name: `${region.name} as played`,
      battles: region.battles + 1,
      rules: createRules({ ...pack, regions: { [region.id]: region } }),
      prep: () => {},
      won: doneWith(region.id),
    });
    if (region.id !== 'reedwater' || !process.env.BALANCE_LONG) continue;
    const cycled: string[] = [];
    for (let i = 0; cycled.length < 9; i++) cycled.push(region.mapPool[i % region.mapPool.length]!);
    const stand = [...cycled, region.bossMap];
    lines.push({
      name: '10-battle stand-in',
      battles: stand.length,
      rules: one(stand),
      prep: (st) => {
        st.run.regionMaps[region.id] = stand.slice();
      },
      won: doneWith(region.id),
    });
  }
  if (only.length === 0) {
    // Every region in one run, the real route (R-14.1, D-024): the bot picks the order of the
    // free regions, then the Bay holds the final.
    const all = Object.values(pack.regions) as Any[];
    lines.push({
      name: 'Full run, real route',
      battles: all.reduce((n, r) => n + r.battles + 1, 0),
      rules,
      prep: () => {},
      won: (run) => run.stage === 'won',
      route: true,
    });
    // A proposal, measured without changing the rules (balance2): the same route, but each
    // region plays the gentler of its drawn maps first (by the novice's glass lost above).
    if (gentle && process.env.BALANCE_LONG) {
      const rank = gentle;
      lines.push({
        name: 'Full run, gentler map first (proposal)',
        battles: all.reduce((n, r) => n + r.battles + 1, 0),
        rules,
        prep: (st) => {
          for (const id of Object.keys(st.run.regionMaps)) {
            const ms: string[] = st.run.regionMaps[id];
            const battles = ms.slice(0, -1).sort((a, b) => (rank[a] ?? 0) - (rank[b] ?? 0));
            st.run.regionMaps[id] = [...battles, ms.at(-1) as string];
          }
        },
        won: (run) => run.stage === 'won',
        route: true,
      });
    }
  }

  const table: string[] = [];
  const notes: string[] = [];
  const routes: { name: string; slots: Slot[]; turnsWon: number; wonRuns: number }[] = [];
  for (const line of lines) {
    const runRules = line.rules;
    let won = 0;
    let glassLeft = 0;
    let glassEnd = 0;
    let battlesWon = 0;
    let wonGlassLost = 0;
    let minutes = 0;
    const t = tally();
    const lostAt: Record<string, number> = {};
    const lostIn: Record<string, number> = {};
    const cores: Record<string, number> = {};
    const bySlot: Slot[] = [];
    let actions = 0;
    let maxActions = 0;
    let stalled = 0;
    let turnsWon = 0;
    for (let i = 0; i < seeds; i++) {
      let state = runRules.newRun({
        seed: `balance-run/${i}`,
        mode: 'standard',
        date: null,
        difficulty,
      });
      line.prep(state);
      const rng = createRng(`balance-run-bot/${i}`);
      const runTally = tally();
      let runActions = 0;
      let fought = 0;
      for (let n = 0; n < 400; n++) {
        const stage = state.run.stage;
        if (stage === 'lost' || line.won(state.run)) break;
        if (stage === 'battle') {
          const before = state.run.glass;
          const kind = state.battle.kind;
          const mapId: string = state.battle.mapId;
          const turnsBefore = runTally.turns;
          state = playBattle(runRules, state, rng, runTally, botOpts);
          // biome-ignore lint/suspicious/noAssignInExpressions: fill the slot on first use.
          const slot = (bySlot[fought] ??= {
            reached: 0,
            won: 0,
            glassIn: 0,
            glassLost: 0,
            turns: 0,
            kinds: {},
          });
          fought++;
          slot.reached++;
          slot.glassIn += before;
          slot.glassLost += before - state.battle.glass;
          slot.turns += runTally.turns - turnsBefore;
          slot.kinds[mapId] = (slot.kinds[mapId] ?? 0) + 1;
          if (state.run.stage === 'battle') {
            stalled++; // hit the action cap: count it, and stop this run
            break;
          }
          if (state.run.stage === 'lost') {
            const at = state.run.totals.battlesWon + 1;
            lostAt[at] = (lostAt[at] ?? 0) + 1;
            lostIn[kind] = (lostIn[kind] ?? 0) + 1;
          } else {
            slot.won++;
            wonGlassLost += before - state.battle.glass;
          }
          continue;
        }
        const a = chooseBotAction(runRules, state, rng, botOpts);
        if (!a) break;
        if (a.type === 'pickUpgrade' || a.type === 'mendGlass' || a.type === 'skipUpgrade') {
          const k = a.type === 'pickUpgrade' ? a.upgrade : a.type === 'mendGlass' ? 'mend' : 'skip';
          cores[k] = (cores[k] ?? 0) + 1;
        }
        runActions++;
        state = runRules.applyAction(state, a).state;
      }
      const run = state.run;
      if (line.won(run)) {
        won++;
        turnsWon += runTally.turns;
      }
      if (run.glass > 0) glassLeft++;
      glassEnd += run.glass;
      battlesWon += run.totals.battlesWon;
      minutes += minutesOf(runTally);
      t.mended += runTally.mended;
      t.turns += runTally.turns;
      // Every choice the bot made: player-phase actions plus run-stage actions.
      actions += runTally.actions + runActions;
      maxActions = Math.max(maxActions, runTally.actions + runActions);
    }
    if (line.route) routes.push({ name: line.name, slots: bySlot, turnsWon, wonRuns: won });
    table.push(
      `| ${line.name} | ${line.battles} | ${pct(won)} | ${pct(glassLeft)} | ${f(glassEnd)} | ${f(battlesWon)} | ${f(wonGlassLost, battlesWon)} | ${f(t.mended, battlesWon)} | ${f(minutes)} | ${f(actions, seeds, 0)} / ${maxActions} |`,
    );
    const where = Object.entries(lostAt)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([k, v]) => `battle ${k}: ${v}`)
      .join(', ');
    notes.push(
      `${line.name}: runs lost at ${where || 'none'}` +
        (Object.keys(lostIn).length ? ` (by kind: ${list(lostIn)})` : '') +
        (Object.keys(cores).length ? `; cores spent on ${list(cores)}` : '') +
        (stalled ? `; ${stalled} stalled at the action cap` : ''),
    );
  }
  console.log(
    `\nFull runs, ${bot.name} bot: ${seeds} seeds, glass carried over, mending applied by the rules, bot run choices\n`,
  );
  console.log(
    '| Run | Battles | Runs won | Glass left | Glass at end | Battles won | Lost per won battle | Mended per win | Est. min | Actions (mean / max) |',
  );
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const l of table) console.log(l);
  console.log('');
  for (const n of notes) console.log(n);

  // --- 4. The route by position ---------------------------------------------------------------
  for (const { name, slots, turnsWon, wonRuns } of routes) {
    console.log(`\n${name} by position, ${bot.name} bot (of the runs that reached each battle)\n`);
    console.log('| Battle | Reached | Won it | Glass going in | Glass lost there | Turns | Maps |');
    console.log('|---|---|---|---|---|---|---|');
    slots.forEach((s, i) => {
      const top = Object.entries(s.kinds).sort((a, b) => b[1] - a[1]);
      const mapsShown = top.length > 2 ? `${top.length} maps` : top.map(([k]) => k).join(', ');
      console.log(
        `| ${i + 1} | ${s.reached} | ${pct(s.won, s.reached)} | ${f(s.glassIn, s.reached)} | ${f(s.glassLost, s.reached)} | ${f(s.turns, s.reached)} | ${mapsShown} |`,
      );
    });
    if (wonRuns === 0) continue;
    const perWon = turnsWon / wonRuns;
    console.log(
      `\nSession length, ${bot.name} bot: a won run is ${perWon.toFixed(0)} player turns, about ${hand(perWon)} min by hand at ${HAND_S[0]}-${HAND_S[1]} s a turn, before the screens between battles.`,
    );
  }
}

// How gentle each map is: the novice's mean glass lost on it (the strong bot's, without a novice).
const easeRows = allRows.novice ?? allRows.strong;
const gentle: Record<string, number> = {};
for (const r of easeRows ?? []) gentle[r.map] = r.glassLost / seeds;
if (runRegions.length > 0 && !battlesOnly) for (const bot of bots) runLines(bot, gentle);
