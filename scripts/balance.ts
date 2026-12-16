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
//    - "Every region, Reedwater last": the real run flow over every region, the bot choosing the
//      order of the free ones, Reedwater last because its boss is the final until the Bay exists.
//
//   pnpm balance            100 seeds per map and per run line
//   pnpm balance -- 20      20 seeds
//   pnpm balance -- 50 weir 50 seeds, one map (and no run lines)
//   pnpm balance -- gale-cliffs   one region's maps and its run line (ids mix freely)
//   BALANCE_BOT_OPTS='{"mendAt":4}' pnpm balance   bot options (BotOptions), for sweeps
//   BALANCE_BOT=./path/to/bot.ts pnpm balance      another bot module (before/after tables)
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
const only = args.filter((a) => !/^\d+$/.test(a) && a !== '--');

const content = await load('./src/content/index.ts');
const { createRules } = await load('./src/rules/index.ts');
const { createRng } = await load('./src/rules/rng.ts');
const { chooseBotAction } = await load(process.env.BALANCE_BOT ?? './src/game/controller/bot.ts');
// Optional bot options for sweeps, e.g. BALANCE_BOT_OPTS='{"mendAt":4}' (see BotOptions).
const botOpts = JSON.parse(process.env.BALANCE_BOT_OPTS ?? '{}');

const pack = content.loadContent();
const rules = createRules(pack);
const maps: Any[] = Object.values(pack.maps).filter(
  (m: Any) => !m.dev && (only.length === 0 || only.includes(m.id) || only.includes(m.region)),
);

/** Player actions and enemy-phase events of one or more battles, and the glass they mended. */
interface Tally {
  actions: number;
  enemyEvents: number;
  mended: number;
}
const tally = (): Tally => ({ actions: 0, enemyEvents: 0, mended: 0 });
const minutesOf = (t: Tally) => (t.actions * 6 + t.enemyEvents * 0.4) / 60;

/**
 * Play the bot with `r` (a RulesApi) until the battle in `state` ends, or, in a run, until the
 * run leaves the battle stage (which settles the battle and applies mending). `t` collects counts.
 */
function playBattle(r: Any, state: Any, rng: Any, t: Tally): Any {
  for (let n = 0; n < 3000; n++) {
    const b = state.battle;
    if (!b) break;
    if (state.run ? state.run.stage !== 'battle' : b.phase === 'won' || b.phase === 'lost') break;
    const a = chooseBotAction(r, state, rng, botOpts);
    if (!a) break;
    const res = r.applyAction(state, a);
    if (b.phase === 'player') t.actions++;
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
  reasons: Record<string, number>;
}

const median = (xs: number[]) => {
  const ys = xs.slice().sort((a, b) => a - b);
  return ys.length === 0 ? 0 : ys[(ys.length - 1) >> 1]!;
};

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
    reasons: {},
  };
  for (let i = 0; i < seeds; i++) {
    const setup = content.setupForMap(pack, map.id, { seed: `balance/${map.id}/${i}` });
    const t = tally();
    const state = playBattle(
      rules,
      { version: 1, run: null, battle: rules.newBattle(setup) },
      createRng(`balance-bot/${map.id}/${i}`),
      t,
    );
    const b = state.battle;
    const res = b.result ?? { outcome: 'none', reason: 'cap' };
    if (b.phase === 'won') {
      r.won++;
      r.wonGlassLost += setup.glass - b.glass;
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

const f = (x: number, n = seeds, d = 1) => (n === 0 ? '-' : (x / n).toFixed(d));
const pct = (x: number, n = seeds) => `${Math.round((100 * x) / n)}%`;
console.log(`Balance: ${seeds} seeds, controller bot, real rules and content\n`);
console.log(
  '| Map | Kind | Bot wins | Turns | Player actions | Enemy events | Glass lost | Lost 2+ | Lost in wins | Est. min | Median min | Ends |',
);
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const ends = Object.entries(r.reasons)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  console.log(
    `| ${r.map} | ${r.kind} | ${pct(r.won)} | ${f(r.turns)} | ${f(r.actions)} | ${f(r.enemyEvents)} | ${f(r.glassLost)} | ${pct(r.lost2)} | ${f(r.wonGlassLost, r.won)} | ${f(r.minutes)} | ${median(r.each).toFixed(1)} | ${ends} |`,
  );
}

// --- 2. Full runs -----------------------------------------------------------------------------

const runRegions: Any[] = Object.values(pack.regions).filter(
  (r: Any) => only.length === 0 || only.includes(r.id),
);
if (runRegions.length > 0) {
  /** A run line: its rules, how many battles it has, and when it counts as won. */
  interface Line {
    name: string;
    battles: number;
    rules: Any;
    /** Set up the new run (fix a region's maps), or nothing. */
    prep(state: Any): void;
    /** Won: the run is won, or this line's last region is done. */
    won(run: Any): boolean;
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
    if (region.id !== 'reedwater') continue;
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
  if (only.length === 0 && pack.regions.reedwater) {
    // The route as D-024 sets it: every free region (2 battles, then its boss) in the bot's order,
    // then the Drowned Bay with the final alone. Until content has a region with order 'last', it
    // is stood in: the Bay holds the-eye as the final, and Reedwater's boss is the-eye played as a
    // region boss (kind 'boss', so it drops a core) until Reedwater gets its own boss map.
    const hasBay = (Object.values(pack.regions) as Any[]).some((r) => r.order === 'last');
    let routePack: Any = pack;
    if (!hasBay) {
      const reed: Any = pack.regions.reedwater;
      const eye: Any = pack.maps[reed.bossMap];
      const boss = { ...eye, id: `${eye.id}-boss`, kind: 'boss' };
      routePack = {
        ...pack,
        maps: { ...pack.maps, [boss.id]: boss },
        regions: {
          ...pack.regions,
          reedwater: { ...reed, bossMap: boss.id },
          bay: { ...reed, id: 'bay', name: 'Bay', order: 'last', battles: 0, mapPool: [] },
        },
      };
    }
    const routeRegions = Object.values(routePack.regions) as Any[];
    lines.push({
      name: hasBay ? 'Route (D-024)' : 'Route (D-024, stand-in Bay)',
      battles: routeRegions.reduce((n, r) => n + r.battles + 1, 0),
      rules: createRules(routePack),
      prep: () => {},
      won: (run) => run.stage === 'won',
    });
    // Every region in one run, the real flow (the bot picks the order of the free ones), with
    // Reedwater last because its boss is the run's final until the Bay exists.
    const regions: Any = {};
    for (const r of Object.values(pack.regions) as Any[])
      regions[r.id] = r.id === 'reedwater' ? { ...r, order: 'last' } : r;
    const all = Object.values(regions) as Any[];
    lines.push({
      name: 'Every region, Reedwater last',
      battles: all.reduce((n, r) => n + r.battles + 1, 0),
      rules: createRules({ ...pack, regions }),
      prep: () => {},
      won: (run) => run.stage === 'won',
    });
  }

  const table: string[] = [];
  const notes: string[] = [];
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
    let actions = 0;
    let maxActions = 0;
    let stalled = 0;
    for (let i = 0; i < seeds; i++) {
      let state = runRules.newRun({ seed: `balance-run/${i}`, mode: 'standard', date: null });
      line.prep(state);
      const rng = createRng(`balance-run-bot/${i}`);
      const runTally = tally();
      let runActions = 0;
      for (let n = 0; n < 400; n++) {
        const stage = state.run.stage;
        if (stage === 'lost' || line.won(state.run)) break;
        if (stage === 'battle') {
          const before = state.run.glass;
          const kind = state.battle.kind;
          state = playBattle(runRules, state, rng, runTally);
          if (state.run.stage === 'battle') {
            stalled++; // hit the action cap: count it, and stop this run
            break;
          }
          if (state.run.stage === 'lost') {
            const at = state.run.totals.battlesWon + 1;
            lostAt[at] = (lostAt[at] ?? 0) + 1;
            lostIn[kind] = (lostIn[kind] ?? 0) + 1;
          } else wonGlassLost += before - state.battle.glass;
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
      if (line.won(run)) won++;
      if (run.glass > 0) glassLeft++;
      glassEnd += run.glass;
      battlesWon += run.totals.battlesWon;
      minutes += minutesOf(runTally);
      t.mended += runTally.mended;
      // Every choice the bot made: player-phase actions plus run-stage actions.
      actions += runTally.actions + runActions;
      maxActions = Math.max(maxActions, runTally.actions + runActions);
    }
    table.push(
      `| ${line.name} | ${line.battles} | ${pct(won)} | ${pct(glassLeft)} | ${f(glassEnd)} | ${f(battlesWon)} | ${f(wonGlassLost, battlesWon)} | ${f(t.mended, battlesWon)} | ${f(minutes)} | ${f(actions, seeds, 0)} / ${maxActions} |`,
    );
    const where = Object.entries(lostAt)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([k, v]) => `battle ${k}: ${v}`)
      .join(', ');
    const list = (o: Record<string, number>) =>
      Object.entries(o)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} ${v}`)
        .join(', ');
    notes.push(
      `${line.name}: runs lost at ${where || 'none'}` +
        (Object.keys(lostIn).length ? ` (by kind: ${list(lostIn)})` : '') +
        (Object.keys(cores).length ? `; cores spent on ${list(cores)}` : '') +
        (stalled ? `; ${stalled} stalled at the action cap` : ''),
    );
  }
  console.log(
    `\nFull runs: ${seeds} seeds, glass carried over, mending applied by the rules, bot run choices\n`,
  );
  console.log(
    '| Run | Battles | Runs won | Glass left | Glass at end | Battles won | Lost per won battle | Mended per win | Est. min | Actions (mean / max) |',
  );
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const l of table) console.log(l);
  console.log('');
  for (const n of notes) console.log(n);
}
