// Per-ability feel report (kit11): what one use of each ability does, on average, in real runs.
// The controller bot plays full runs on the real rules and content (no undo, no rewind, so every
// ability use counted is one that stood). For each use it reads the use's own events:
//
//   dmg/use     damage dealt to the Drowned (boss damage included)
//   kill%       uses that sank at least one Drowned
//   kills/use   Drowned sunk per use
//   hit≥2%      uses that hurt two or more Drowned
//   dud%        uses that neither hurt nor sank a Drowned (a push that only moved one counts as a dud)
//   moved/use   tiles of Drowned motion (push, slide, fall) per use
//   self%       uses that froze, pushed or hurt a wright
//   bumps/use   collisions per use; falls: Drowned dropped into a chasm
//
//   node scripts/kit-stats.ts          seeds 1-30, strong, novice and casual bots
//   node scripts/kit-stats.ts 50       seeds 1-50
//   node scripts/kit-stats.ts --kit11  the kit11 rework (src/content/kit11.ts)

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
const kit11 = args.includes('--kit11');
const { withKit11 } = await load('./src/content/kit11.ts');
const pack = kit11 ? withKit11(content.loadContent()) : content.loadContent();
// BALANCE_PATCH='{"units":{"anchor":{"hp":18}}}' patches content, as in kills.ts.
const patch = JSON.parse(process.env.BALANCE_PATCH ?? '{}');
for (const section of Object.keys(patch)) {
  for (const [id, over] of Object.entries(patch[section])) {
    if (!pack[section]?.[id]) throw new Error(`BALANCE_PATCH: no ${section}.${id}`);
    pack[section][id] = { ...pack[section][id], ...(over as object) };
  }
}
// KIT_SPAWN='[1,1,0,0]' sets every regular battle's spawn schedule (a sweep for battle length).
if (process.env.KIT_SPAWN) {
  const sched = JSON.parse(process.env.KIT_SPAWN);
  for (const m of Object.values(pack.maps) as Any[])
    if (m.kind === 'battle') m.spawnSchedule = sched;
}
const rules = createRules(pack);

interface Use {
  n: number;
  dmg: number;
  kills: number;
  killUses: number;
  multi: number;
  duds: number;
  moved: number;
  self: number;
  bumps: number;
  falls: number;
}
const use = (): Use => ({
  n: 0,
  dmg: 0,
  kills: 0,
  killUses: 0,
  multi: 0,
  duds: 0,
  moved: 0,
  self: 0,
  bumps: 0,
  falls: 0,
});

interface Acc {
  battles: number;
  won: number;
  regular: number;
  regularTurns: number;
  boss: number;
  bossTurns: number;
  runsWon: number;
  by: Record<string, Use>;
}

function record(a: Acc, b: Any, act: Any, events: Any[]): void {
  if (act.type !== 'ability') return;
  const side = new Map<string, string>(b.units.map((u: Any) => [u.id, u.side]));
  const key = `${act.ability}${b.kind === 'battle' ? '' : '@boss'}`;
  if (!a.by[key]) a.by[key] = use();
  const u = a.by[key];
  const hurt = new Set<string>();
  let kills = 0;
  let moved = 0;
  let self = false;
  for (const e of events) {
    const s = side.get(e.unit);
    if (e.type === 'damage' && s === 'drowned' && e.amount > 0) {
      u.dmg += e.amount;
      hurt.add(e.unit);
    }
    if (e.type === 'death' && e.side === 'drowned') kills++;
    if (e.type === 'push' && s === 'drowned') moved++;
    if (e.type === 'bump') u.bumps++;
    if (e.type === 'fall' && s === 'drowned') u.falls++;
    if (s === 'wright' && e.unit !== act.unit) {
      if (e.type === 'push' || e.type === 'freeze') self = true;
      if (e.type === 'damage' && e.amount > 0) self = true;
    }
    if (s === 'wright' && e.unit === act.unit && e.type === 'damage' && e.amount > 0) self = true;
  }
  u.n++;
  u.kills += kills;
  if (kills > 0) u.killUses++;
  if (hurt.size >= 2) u.multi++;
  if (hurt.size === 0 && kills === 0) u.duds++;
  u.moved += moved;
  if (self) u.self++;
}

function play(bot: Any): Acc {
  const a: Acc = {
    battles: 0,
    won: 0,
    regular: 0,
    regularTurns: 0,
    boss: 0,
    bossTurns: 0,
    runsWon: 0,
    by: {},
  };
  const opts = { ...bot, undoChance: 0, rewindChance: 0 };
  for (let i = 1; i <= seeds; i++) {
    let state = rules.newRun({ seed: `kills-run/${i}`, mode: 'standard', date: null });
    const rng = createRng(`kills-bot/${i}`);
    for (let n = 0; n < 6000; n++) {
      const stage = state.run.stage;
      if (stage === 'lost' || stage === 'won') break;
      const b = state.battle;
      const act = chooseBotAction(rules, state, rng, opts);
      if (!act) break;
      const res = rules.applyAction(state, act);
      if (b && stage === 'battle') record(a, b, act, res.events);
      const after = res.state;
      // A battle just ended: count it.
      if (b && b.phase !== 'won' && b.phase !== 'lost' && after.battle) {
        const p = after.battle.phase;
        if (p === 'won' || p === 'lost') {
          a.battles++;
          if (p === 'won') a.won++;
          if (after.battle.kind === 'battle') {
            a.regular++;
            a.regularTurns += after.battle.turn;
          } else {
            a.boss++;
            a.bossTurns += after.battle.turn;
          }
        }
      }
      state = after;
      // A lost battle is retried by the run flow; stop a run that keeps losing.
      if (a.battles > seeds * 40) break;
    }
    if (state.run.stage === 'won') a.runsWon++;
  }
  return a;
}

const pc = (x: number, n: number) => (n ? `${Math.round((100 * x) / n)}%` : '-');
const f2 = (x: number, n: number) => (n ? (x / n).toFixed(2) : '-');
const BOTS: Record<string, Any> = {
  strong: { skill: 'strong' },
  novice: { skill: 'novice' },
  casual: { skill: 'novice', blindChance: 0.65, noise: 8 },
};
for (const [skill, bot] of Object.entries(BOTS)) {
  const a = play(bot);
  console.log(
    `\n=== ${kit11 ? 'kit11' : 'classic'}, ${skill} bot, seeds 1-${seeds}: full runs ===`,
  );
  console.log(
    `  runs won ${a.runsWon}/${seeds}, battles ${a.battles} won ${pc(a.won, a.battles)}, regular turns/battle ${f2(a.regularTurns, a.regular)}, boss turns/battle ${f2(a.bossTurns, a.boss)}`,
  );
  console.log(
    '  ability       uses  dmg/use  kill%  kills/use  hit≥2%  dud%  moved/use  self%  bumps/use  falls',
  );
  for (const [id, u] of Object.entries(a.by).sort()) {
    console.log(
      `  ${id.padEnd(12)} ${String(u.n).padStart(5)}  ${f2(u.dmg, u.n).padStart(7)}  ${pc(u.killUses, u.n).padStart(5)}  ${f2(u.kills, u.n).padStart(9)}  ${pc(u.multi, u.n).padStart(6)}  ${pc(u.duds, u.n).padStart(4)}  ${f2(u.moved, u.n).padStart(9)}  ${pc(u.self, u.n).padStart(5)}  ${f2(u.bumps, u.n).padStart(9)}  ${u.falls}`,
    );
  }
}
