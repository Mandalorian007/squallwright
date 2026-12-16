// Balance report: the controller bot plays every region's maps with the real rules and content,
// N seeds each, and prints the win rate, turns, actions, glass lost and an estimated battle length
// (D-014: player actions × 6 s + enemy-phase events × 0.4 s, target about 5 minutes).
//
//   pnpm balance            100 seeds per map
//   pnpm balance -- 20      20 seeds per map
//   pnpm balance -- 50 weir 50 seeds, one map
//   pnpm balance -- gale-cliffs   one region (map ids and region ids mix freely)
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
const { chooseBotAction } = await load('./src/game/controller/bot.ts');

const pack = content.loadContent();
const rules = createRules(pack);
const maps: Any[] = Object.values(pack.maps).filter(
  (m: Any) =>
    !m.dev && (only.length === 0 || only.includes(m.id) || only.includes(m.region)),
);

interface Row {
  map: string;
  kind: string;
  won: number;
  turns: number;
  actions: number;
  enemyEvents: number;
  glassLost: number;
  minutes: number;
  reasons: Record<string, number>;
}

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
    minutes: 0,
    reasons: {},
  };
  for (let i = 0; i < seeds; i++) {
    const setup = content.setupForMap(pack, map.id, { seed: `balance/${map.id}/${i}` });
    let state: Any = { version: 1, run: null, battle: rules.newBattle(setup) };
    const rng = createRng(`balance-bot/${map.id}/${i}`);
    let actions = 0;
    let enemyEvents = 0;
    for (let n = 0; n < 3000; n++) {
      const phase = state.battle.phase;
      if (phase === 'won' || phase === 'lost') break;
      const a = chooseBotAction(rules, state, rng);
      if (!a) break;
      const res = rules.applyAction(state, a);
      if (phase === 'player') actions++;
      if (a.type === 'endTurn' || a.type === 'confirmDeploy') {
        // Everything after the player's commit until the next player step is the enemy phase.
        const k = res.events.findIndex((e: Any) => e.type === 'step' && e.step === 'player');
        enemyEvents += (k < 0 ? res.events : res.events.slice(0, k)).filter(
          (e: Any) => e.type !== 'step',
        ).length;
      }
      state = res.state;
    }
    const b = state.battle;
    const res = b.result ?? { outcome: 'none', reason: 'cap' };
    if (b.phase === 'won') r.won++;
    r.reasons[res.reason] = (r.reasons[res.reason] ?? 0) + 1;
    r.turns += b.turn;
    r.actions += actions;
    r.enemyEvents += enemyEvents;
    r.glassLost += setup.glass - b.glass;
    r.minutes += (actions * 6 + enemyEvents * 0.4) / 60;
  }
  rows.push(r);
}

const f = (x: number, d = 1) => (x / seeds).toFixed(d);
console.log(`Balance: ${seeds} seeds per map, controller bot, real rules and content\n`);
console.log(
  '| Map | Kind | Bot wins | Turns | Player actions | Enemy events | Glass lost | Est. min | Ends |',
);
console.log('|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const ends = Object.entries(r.reasons)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  console.log(
    `| ${r.map} | ${r.kind} | ${Math.round((100 * r.won) / seeds)}% | ${f(r.turns)} | ${f(r.actions)} | ${f(r.enemyEvents)} | ${f(r.glassLost)} | ${f(r.minutes)} | ${ends} |`,
  );
}
