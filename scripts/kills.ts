// Kill-share report (squad8): who lands the killing blows. The controller bot plays real runs on
// the real rules and content; every Drowned death and every point of damage to a Drowned inside
// a wright's ability is credited to that wright, and the rest (weather, Drowned hitting Drowned,
// spawn blocks) to "other".
//
//   node scripts/kills.ts            seeds 1-30, both bots: battle 1 and full runs
//   node scripts/kills.ts 50         seeds 1-50
//   BALANCE_PATCH='{"units":{"beetle":{"hp":3}}}' node scripts/kills.ts   patch content
//
// Battle 1 is the first battle of a real run (the bot picks Reedwater first). Full runs play the
// real route until the run is won or lost.

import { runnerImport } from 'vite';

// biome-ignore lint/suspicious/noExplicitAny: the modules are typed in the app, not here.
type Any = any;
async function load(id: string): Promise<Any> {
  const { module } = await runnerImport<Record<string, unknown>>(id, { logLevel: 'silent' });
  return module;
}

const args = process.argv.slice(2);
const seeds = Number(args.find((a) => /^\d+$/.test(a)) ?? 30);
const content = await load('./src/content/index.ts');
const { createRules } = await load('./src/rules/index.ts');
const { createRng } = await load('./src/rules/rng.ts');
const { chooseBotAction } = await load('./src/game/controller/bot.ts');

const pack = content.loadContent();
const patch = JSON.parse(process.env.BALANCE_PATCH ?? '{}');
for (const section of Object.keys(patch)) {
  for (const [id, over] of Object.entries(patch[section])) {
    if (!pack[section]?.[id]) throw new Error(`BALANCE_PATCH: no ${section}.${id}`);
    pack[section][id] = { ...pack[section][id], ...(over as object) };
  }
}
const rules = createRules(pack);
const WHO = ['wren', 'osric', 'hesper', 'other'] as const;

interface Acc {
  battles: number;
  won: number;
  glassLost: number;
  turns: number;
  early: number;
  kills: Record<string, number>;
  dmg: Record<string, number>;
  /** Killing blows landed by each ability (bolt, gust, draft, rime). */
  byAbility: Record<string, number>;
}
const acc = (): Acc => ({
  battles: 0,
  won: 0,
  glassLost: 0,
  turns: 0,
  early: 0,
  kills: { wren: 0, osric: 0, hesper: 0, other: 0 },
  dmg: { wren: 0, osric: 0, hesper: 0, other: 0 },
  byAbility: { bolt: 0, gust: 0, draft: 0, rime: 0 },
});

/** Credit the events of one action. */
function credit(a: Acc, b: Any, action: Any, events: Any[]): void {
  const side = new Map<string, string>(b.units.map((u: Any) => [u.id, u.side]));
  const who = action.type === 'ability' ? action.unit : 'other';
  for (const e of events) {
    if (e.type === 'surface') side.set(e.unit, 'drowned');
    if (e.type === 'damage' && side.get(e.unit) === 'drowned') a.dmg[who] += e.amount;
    if (e.type === 'death' && e.side === 'drowned') {
      a.kills[who]++;
      if (action.type === 'ability') a.byAbility[action.ability]++;
    }
  }
}

/** Play one battle to its end; returns the state. */
function playBattle(state: Any, rng: Any, a: Acc, opts: Any): Any {
  const glassIn = state.battle.glass;
  for (let n = 0; n < 3000; n++) {
    const b = state.battle;
    if (!b) break;
    if (state.run ? state.run.stage !== 'battle' : b.phase === 'won' || b.phase === 'lost') break;
    const act = chooseBotAction(rules, state, rng, opts);
    if (!act) break;
    const res = rules.applyAction(state, act);
    credit(a, b, act, res.events);
    state = res.state;
  }
  const b = state.battle;
  a.battles++;
  if (b.phase === 'won') a.won++;
  if (b.phase === 'won' && b.kind === 'battle' && b.turn < b.turnLimit) a.early++;
  a.glassLost += glassIn - b.glass;
  a.turns += b.turn;
  return state;
}

function report(name: string, a: Acc, runsWon?: number, runs?: number): void {
  const k = WHO.reduce((s, w) => s + a.kills[w]!, 0);
  const kw = k - a.kills.other!;
  const d = WHO.reduce((s, w) => s + a.dmg[w]!, 0);
  const pc = (x: number, n: number) => (n ? `${Math.round((100 * x) / n)}%` : '-');
  console.log(`\n${name}: ${a.battles} battles, won ${pc(a.won, a.battles)}`);
  if (runs !== undefined) console.log(`  runs won ${runsWon}/${runs}`);
  console.log(
    `  glass lost/battle ${(a.glassLost / a.battles).toFixed(2)}, turns/battle ${(a.turns / a.battles).toFixed(2)}, early wins ${a.early}`,
  );
  console.log(`  kills ${k} (${(k / a.battles).toFixed(1)}/battle), damage ${d}`);
  for (const w of WHO) {
    console.log(
      `  ${w.padEnd(7)} kills ${String(a.kills[w]).padStart(4)} ${pc(a.kills[w]!, k).padStart(4)} (of wright kills ${w === 'other' ? '-' : pc(a.kills[w]!, kw)})  damage ${String(a.dmg[w]).padStart(4)} ${pc(a.dmg[w]!, d).padStart(4)}`,
    );
  }
  console.log(
    `  by ability: ${Object.entries(a.byAbility)
      .map(([id, n]) => `${id} ${n} ${pc(n, k)}`)
      .join(', ')}`,
  );
}

for (const skill of ['strong', 'novice']) {
  const opts = { skill };
  const first = acc();
  const all = acc();
  let runsWon = 0;
  for (let i = 1; i <= seeds; i++) {
    let state = rules.newRun({ seed: `kills-run/${i}`, mode: 'standard', date: null });
    const rng = createRng(`kills-bot/${i}`);
    let fought = 0;
    for (let n = 0; n < 400; n++) {
      const stage = state.run.stage;
      if (stage === 'lost' || stage === 'won') break;
      if (stage === 'battle') {
        const a = acc();
        state = playBattle(state, rng, a, opts);
        for (const t of [all, ...(fought === 0 ? [first] : [])]) {
          t.battles += a.battles;
          t.won += a.won;
          t.early += a.early;
          t.glassLost += a.glassLost;
          t.turns += a.turns;
          for (const w of WHO) {
            t.kills[w]! += a.kills[w]!;
            t.dmg[w]! += a.dmg[w]!;
          }
          for (const id of Object.keys(a.byAbility)) t.byAbility[id]! += a.byAbility[id]!;
        }
        fought++;
        if (state.run.stage === 'battle') break;
        continue;
      }
      const act = chooseBotAction(rules, state, rng, opts);
      if (!act) break;
      state = rules.applyAction(state, act).state;
    }
    if (state.run.stage === 'won') runsWon++;
  }
  console.log(`\n=== ${skill} bot, seeds 1-${seeds} ===`);
  report('Battle 1', first);
  report('Full runs', all, runsWon, seeds);
}
