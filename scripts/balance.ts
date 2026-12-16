// Balance report: the controller bot plays the real rules and content.
//
// 1. Battles: every Reedwater map, N seeds each, from a full glass. Win rate, turns, actions,
//    glass lost and an estimated battle length (D-014: player actions × 6 s + enemy-phase events
//    × 0.4 s, target about 5 minutes).
// 2. Full runs (D-020, D-022): the bot plays whole runs through the real run flow, so the glass
//    carries over, mending (R-14.2) is applied by the rules, and every run choice (region, reward,
//    the core screen) is the bot's own (`chooseBotAction`). Four lines:
//    - "Reedwater as played": the real run, `newRun` as the game starts it (the region's maps drawn
//      by seed, then the-eye, which ends the run);
//    - "Reedwater in order": every regular map in the region's pool order, then the boss map;
//    - "10-battle stand-in": the run length of D-013 (10 battles), the regular maps cycled, then
//      the boss map. No core is ever spent on these two: the-eye is the final;
//    - "3 regions + Bay": the D-013 route shape. Three free stand-in regions, each a copy of
//      Reedwater (its maps drawn by seed) ending in the-eye played as a region boss, which drops a
//      core spent on the core screen, then the Bay (the-eye as the final). 10 battles.
//    D-022 targets: the bot wins 45-65% of full runs, and most lost runs end at a boss or late.
//
//   pnpm balance            100 seeds per map and per run line
//   pnpm balance -- 20      20 seeds
//   pnpm balance -- 50 weir 50 seeds, one map (and no run lines)
//   BALANCE_BOT_OPTS='{"mendAt":4}' pnpm balance   bot options (BotOptions), for sweeps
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
const region: Any = pack.regions.reedwater;
const maps: Any[] = Object.values(pack.maps).filter(
  (m: Any) =>
    m.region === 'reedwater' && m.id !== 'sandbox' && (only.length === 0 || only.includes(m.id)),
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
    r.minutes += minutesOf(t);
    r.each.push(minutesOf(t));
  }
  rows.push(r);
}

const f = (x: number, n = seeds, d = 1) => (n === 0 ? '-' : (x / n).toFixed(d));
const pct = (x: number, n = seeds) => `${Math.round((100 * x) / n)}%`;
console.log(`Balance: ${seeds} seeds, controller bot, real rules and content\n`);
console.log(
  '| Map | Kind | Bot wins | Turns | Player actions | Enemy events | Glass lost | Lost in wins | Est. min | Median min | Ends |',
);
console.log('|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const ends = Object.entries(r.reasons)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  console.log(
    `| ${r.map} | ${r.kind} | ${pct(r.won)} | ${f(r.turns)} | ${f(r.actions)} | ${f(r.enemyEvents)} | ${f(r.glassLost)} | ${f(r.wonGlassLost, r.won)} | ${f(r.minutes)} | ${median(r.each).toFixed(1)} | ${ends} |`,
  );
}

// --- 2. Full runs -----------------------------------------------------------------------------

interface RunLine {
  name: string;
  /** Rules for the line's content. */
  rules: Any;
  /** Battles in a full run. */
  battles: number;
  /** A fresh run for seed `seed` (the real `newRun`, maybe with the maps set). */
  start(seed: string): Any;
}

function runLines(): RunLine[] {
  const regular: string[] = region.mapPool.slice();
  const cycled: string[] = [];
  for (let i = 0; cycled.length < 9; i++) cycled.push(regular[i % regular.length]!);
  const fixed = (name: string, order: string[]): RunLine => {
    // The region plays every map of the line in order: the regular maps are its battles, the last
    // one its boss. The run flow itself (glass carry-over, mending, stages) is the real one.
    const runRegion = { ...region, battles: order.length - 1, bossMap: order.at(-1) };
    const r = createRules({ ...pack, regions: { [region.id]: runRegion } });
    return {
      name,
      rules: r,
      battles: order.length,
      start(seed) {
        const state = r.newRun({ seed, mode: 'standard', date: null });
        state.run.regionMaps[region.id] = order.slice();
        return state;
      },
    };
  };

  // Three regions plus the Bay: each stand-in region is Reedwater with the-eye as its boss (kind
  // 'boss', so winning it drops a core and goes to the core screen); the Bay is the-eye as the final.
  const eye: Any = pack.maps[region.bossMap];
  const boss = { ...eye, id: `${eye.id}-boss`, kind: 'boss' };
  const stand: Record<string, Any> = {};
  for (const id of ['region-a', 'region-b', 'region-c']) {
    stand[id] = { ...region, id, name: id, order: 'free', bossMap: boss.id };
  }
  stand.bay = { ...region, id: 'bay', name: 'bay', order: 'last', battles: 0, mapPool: [] };
  const routeRules = createRules({
    ...pack,
    maps: { ...pack.maps, [boss.id]: boss },
    regions: stand,
  });
  return [
    {
      name: 'Reedwater as played',
      rules,
      battles: region.battles + 1,
      start: (seed) => rules.newRun({ seed, mode: 'standard', date: null }),
    },
    fixed('Reedwater in order', [...regular, region.bossMap]),
    fixed('10-battle stand-in', [...cycled, region.bossMap]),
    {
      name: '3 regions + Bay',
      rules: routeRules,
      battles: 3 * (region.battles + 1) + 1,
      start: (seed) => routeRules.newRun({ seed, mode: 'standard', date: null }),
    },
  ];
}

if (only.length === 0) {
  const table: string[] = [];
  const notes: string[] = [];
  for (const line of runLines()) {
    const runRules = line.rules;
    let won = 0;
    let glassLeft = 0;
    let glassEnd = 0;
    let battlesWon = 0;
    let wonGlassLost = 0;
    let actions = 0;
    let maxActions = 0;
    const t = tally();
    const lostAt: Record<string, number> = {};
    const lostIn: Record<string, number> = {};
    const cores: Record<string, number> = {};
    let stalled = 0;
    for (let i = 0; i < seeds; i++) {
      let state = line.start(`balance-run/${i}`);
      const rng = createRng(`balance-run-bot/${i}`);
      const runTally = tally();
      let runActions = 0;
      let battleNo = 0;
      for (let n = 0; n < 200; n++) {
        const stage = state.run.stage;
        if (stage === 'won' || stage === 'lost') break;
        if (stage === 'battle') {
          battleNo++;
          const before = state.run.glass;
          const kind = state.battle.kind;
          state = playBattle(runRules, state, rng, runTally);
          if (state.run.stage === 'battle') {
            stalled++; // hit the action cap: count it, and stop this run
            break;
          }
          if (state.run.stage === 'lost') {
            lostAt[battleNo] = (lostAt[battleNo] ?? 0) + 1;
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
      if (run.stage === 'won') won++;
      if (run.glass > 0) glassLeft++;
      glassEnd += run.glass;
      battlesWon += run.totals.battlesWon;
      t.mended += runTally.mended;
      t.actions += runTally.actions;
      t.enemyEvents += runTally.enemyEvents;
      // Every choice the bot made: player-phase actions plus run-stage actions.
      actions += runTally.actions + runActions;
      maxActions = Math.max(maxActions, runTally.actions + runActions);
    }
    table.push(
      `| ${line.name} | ${line.battles} | ${pct(won)} | ${pct(glassLeft)} | ${f(glassEnd)} | ${f(battlesWon)} | ${f(wonGlassLost, battlesWon)} | ${f(t.mended, battlesWon)} | ${f(minutesOf(t))} | ${f(actions, seeds, 0)} / ${maxActions} |`,
    );
    const list = (o: Record<string, number>, label = (k: string) => k) =>
      Object.entries(o)
        .sort((a, b) => (Number(a[0]) || 0) - (Number(b[0]) || 0) || b[1] - a[1])
        .map(([k, v]) => `${label(k)}: ${v}`)
        .join(', ');
    const spent = list(cores);
    notes.push(
      `${line.name}: runs lost at ${list(lostAt, (k) => `battle ${k}`) || 'none'}` +
        (Object.keys(lostIn).length ? ` (by kind: ${list(lostIn)})` : '') +
        (spent ? `; cores spent on ${spent}` : '') +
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
