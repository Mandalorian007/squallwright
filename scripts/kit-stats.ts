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
//   node scripts/kit-stats.ts --bot=hint,casual   some bots only (hint, strong, novice, casual)
//   node scripts/kit-stats.ts --houses per map: won, won clean, 3-star, house hits by cause, turn
//   node scripts/kit-stats.ts --maps   also a per-map table (battles, turns, turn-1 wins)
//   node scripts/kit-stats.ts --extras=all   every run's pool also holds the star-unlocked upgrades
//   node scripts/kit-stats.ts 40 --battles [map ids]   every map as a lone battle from a full
//     glass, 40 seeds per map and bot: turns, turn-1 wins, glass lost, heroes who never acted
//
// length12: four players. `hint` is the player who taps Hint and Confirm until the Hint says End
// turn (src/game/controller/assist.ts `hintPlan`, the same plan-follow the scene uses): the
// strongest measure we have of a human who reads the board, and the one battle length is tuned on
// (a cold critic using the Hint beat bosses in 2 turns while the novice bot needed 3). `strong` is
// the controller bot's full search, `novice` and `casual` the human proxies of pnpm balance.
// Each report also gives the kill share (killing blows inside each hero's abilities; weather and
// Drowned-on-Drowned kills are left out of the share), the turn-1 wins and the tutorial's turns.

import { runnerImport } from 'vite';

// biome-ignore lint/suspicious/noExplicitAny: the modules are typed in the app, not here.
type Any = any;
async function load(id: string): Promise<Any> {
  const { module } = await runnerImport<Record<string, unknown>>(id, { logLevel: 'silent' });
  return module;
}

const args = process.argv.slice(2);
const seeds = Number(args.find((a) => /^\d+$/.test(a)) ?? 30);
// difficulty20: --difficulty=calm|squall|tempest plays every run at that level (default Squall).
const difficulty = args.find((a) => a.startsWith('--difficulty='))?.slice(13) ?? 'squall';
// unlocks21: --extras=all puts every star-unlocked upgrade in each run's pool (default: none).
const extrasArg = args.find((a) => a.startsWith('--extras='))?.slice(9) ?? 'none';
const content = await load('./src/content/index.ts');
const { createRules } = await load('./src/rules/index.ts');
const { createRng } = await load('./src/rules/rng.ts');
const { chooseBotAction } = await load('./src/game/controller/bot.ts');
const { hintPlan } = await load('./src/game/controller/assist.ts');
const { battleStars } = await load('./src/rules/goals.ts');
const pack = content.loadContent();
const extras =
  extrasArg === 'all'
    ? Object.values(pack.upgrades as Record<string, Any>)
        .filter((u) => u.extra)
        .map((u) => u.id)
    : extrasArg === 'none'
      ? []
      : extrasArg.split(',');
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
    if (m.kind === 'battle' && (m.id !== 'millrace' || process.env.KIT_TUT))
      m.spawnSchedule = sched;
}
// KIT_TURNS=4 sets every regular battle's turn limit (battles13 sweep; pair with KIT_SPAWN).
if (process.env.KIT_TURNS) {
  for (const m of Object.values(pack.maps) as Any[])
    if (m.kind === 'battle' && (m.id !== 'millrace' || process.env.KIT_TUT))
      m.turnLimit = Number(process.env.KIT_TURNS);
}
// KIT_SHIFT=1 (calm16 sweep): every regular battle but the tutorial gets one more turn at the
// front, the calm one: turn limit +1, a 0 before its schedule, its star turn +1.
if (process.env.KIT_SHIFT) {
  for (const m of Object.values(pack.maps) as Any[]) {
    if (m.kind !== 'battle' || m.id === 'millrace') continue;
    m.turnLimit += 1;
    m.spawnSchedule = [0, ...m.spawnSchedule];
    if (m.starTurn !== undefined) m.starTurn += 1;
  }
}
// KIT_EXTRA=1 adds that many beetles to every regular battle but the tutorial, on the free
// spawn-zone tiles farthest from any house (a sweep for battle length: more to do, little threat).
const extra = Number(process.env.KIT_EXTRA ?? 0);
if (extra > 0) {
  for (const m of Object.values(pack.maps) as Any[]) {
    if (m.kind !== 'battle' || m.id === 'millrace') continue;
    const houses: { x: number; y: number }[] = [];
    m.rows.forEach((r: string, y: number) => {
      [...r].forEach((c, x) => {
        if (c === 'h') houses.push({ x, y });
      });
    });
    const far = (p: Any) =>
      Math.min(...houses.map((h) => Math.abs(h.x - p.x) + Math.abs(h.y - p.y)));
    const free = m.spawnZone
      .filter((p: Any) => !m.units.some((u: Any) => u.x === p.x && u.y === p.y))
      .sort((a: Any, b: Any) => far(b) - far(a));
    m.units = [
      ...m.units,
      ...free.slice(0, extra).map((p: Any) => ({ def: 'beetle', x: p.x, y: p.y })),
    ];
  }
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
  /** Killing blows inside each hero's abilities (wren, osric, hesper). */
  kills: Record<string, number>;
  /** Regular battles won on turn 1. */
  turn1: number;
  /** Per map: battles, turns, wins, turn-1 wins. */
  maps: Record<string, { n: number; turns: number; won: number; t1: number; glass: number }>;
  /** Hint bot: player turns where a hero ended the turn without acting. */
  idle: number;
  turnsSeen: number;
  /** Glass lost in regular battles, in boss and final battles. */
  glassReg: number;
  glassBoss: number;
  /** bossfeel15: weak-spot uses per boss map, and boss player turns where one was reachable. */
  exploit: Record<string, number>;
  reach: Record<string, { turns: number; yes: number }>;
  /**
   * kit17: per run tier (r1 = the tutorial region, r2 and r3 the next two, bay the finale), the
   * battles fought (retries included), won, and won with 3 stars, regular and boss apart.
   */
  tiers: Record<string, { n: number; won: number; three: number; clean: number }>;
  /**
   * stars18 --houses: per map, battles won, won clean (no house hit), won with 3 stars, and the
   * house hits by cause (attack, bump, flood, ...) and by battle turn.
   */
  houses: Record<
    string,
    {
      n: number;
      won: number;
      clean: number;
      three: number;
      hits: number;
      cause: Record<string, number>;
      turn: Record<number, number>;
    }
  >;
}

/**
 * bossfeel15: did this ability use spring its boss's weak spot (the inspect card's tip)? The
 * Dredger mired, the Anchor's chain frozen, a bolt through the river into the Maelstrom or the
 * Engine, one bolt on two or more Choir singers. Returns the boss def's id, or null.
 */
function exploitHit(b: Any, events: Any[]): string | null {
  const defOf = new Map<string, string>(b.units.map((u: Any) => [u.id, u.def]));
  const ex = (id: string) => pack.units[defOf.get(id) ?? '']?.exploit;
  const singers = new Set<string>();
  const cast = events.find((e) => e.type === 'cast');
  const on = (u: Any, p: Any) =>
    p.x >= u.x && p.x < u.x + u.size && p.y >= u.y && p.y < u.y + u.size;
  for (const e of events) {
    // The Eye: a bolt on the river that reaches the Maelstrom or the Engine through the water.
    if (e.type === 'damage' && e.source === 'bolt' && e.amount > 0 && cast) {
      const u = b.units.find((x: Any) => x.id === e.unit);
      if (u && (u.def === 'maelstrom' || u.def === 'engine') && !on(u, cast.target)) return u.def;
    }
    if (e.type === 'mired' && ex(e.unit) === 'mire') return defOf.get(e.unit)!;
    if (e.type === 'freeze' && e.cause === 'rime' && ex(e.unit) === 'chainFreeze')
      return defOf.get(e.unit)!;
    if (e.type === 'damage' && e.amount > 0 && defOf.get(e.unit) === 'singer') singers.add(e.unit);
  }
  return singers.size >= 2 ? 'singer' : null;
}

/** bossfeel15: can any one hero (a move, then an ability) spring the weak spot this turn? */
function reachable(state: Any): boolean {
  const b = state.battle;
  for (const w of b.units.filter((u: Any) => u.side === 'wright' && !u.acted && !u.frozen)) {
    const starts = [state];
    for (const m of rules.legalActions(state))
      if (m.type === 'move' && m.unit === w.id) starts.push(rules.previewAction(state, m).state);
    for (const st of starts) {
      for (const x of rules.legalActions(st)) {
        if (x.type !== 'ability' || x.unit !== w.id) continue;
        if (exploitHit(st.battle, rules.previewAction(st, x).events)) return true;
      }
    }
  }
  return false;
}

function record(a: Acc, b: Any, act: Any, events: Any[]): void {
  if (act.type !== 'ability') return;
  if (b.kind !== 'battle') {
    const hit = exploitHit(b, events);
    if (hit) a.exploit[b.mapId] = (a.exploit[b.mapId] ?? 0) + 1;
  }
  const side = new Map<string, string>(b.units.map((u: Any) => [u.id, u.side]));
  // depth18: regular battles after Act I get their own rows (r2+), so one-action kills there show.
  const late = b.kind === 'battle' && b.regionId !== 'reedwater' ? '@r2+' : '';
  const key = `${act.ability}${b.kind === 'battle' ? late : '@boss'}`;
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
  a.kills[act.unit] = (a.kills[act.unit] ?? 0) + kills;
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
    kills: {},
    turn1: 0,
    maps: {},
    idle: 0,
    turnsSeen: 0,
    glassReg: 0,
    glassBoss: 0,
    exploit: {},
    reach: {},
    tiers: {},
    houses: {},
  };
  const opts = { ...bot, undoChance: 0, rewindChance: 0 };
  // The Hint player: follow the hint's plan (a move, then its planned follow-up), End turn when
  // the Hint says so. Everything outside the player phase is the strong bot.
  let planned: { plan: Any; seq: number } | null = null;
  const choose = (state: Any, rng: Any): Any => {
    const b = state.battle;
    if (!bot.hint || b?.phase !== 'player' || state.run.stage !== 'battle') {
      planned = null;
      return chooseBotAction(rules, state, rng, opts);
    }
    const prev = planned && planned.seq === b.seq ? planned.plan : null;
    planned = null;
    const plan = hintPlan(rules, state, prev);
    if (plan?.kind === 'step' && plan.action) {
      if (plan.action.type === 'move' && plan.follow) {
        const p = rules.previewAction(state, plan.action);
        planned = { plan, seq: p.state.battle?.seq ?? -1 };
      }
      return plan.action;
    }
    return rules.legalActions(state).find((x: Any) => x.type === 'endTurn') ?? null;
  };
  let reachSeen = '';
  for (let i = 1; i <= seeds; i++) {
    let state = rules.newRun({
      seed: `kills-run/${i}`,
      mode: 'standard',
      date: null,
      difficulty,
      ...(extras.length ? { extras } : {}),
    });
    const rng = createRng(`kills-bot/${i}`);
    for (let n = 0; n < 6000; n++) {
      const stage = state.run.stage;
      if (stage === 'lost' || stage === 'won') break;
      const b = state.battle;
      // bossfeel15 --reach: at the start of each boss player turn (seeds 1-20), is the weak spot
      // in reach of one hero?
      if (
        showReach &&
        i <= 20 &&
        b &&
        b.kind !== 'battle' &&
        b.phase === 'player' &&
        b.units.every((u: Any) => u.side !== 'wright' || (!u.moved && !u.acted)) &&
        reachSeen !== `${i}/${b.mapId}/${b.turn}`
      ) {
        reachSeen = `${i}/${b.mapId}/${b.turn}`;
        a.reach[b.mapId] ??= { turns: 0, yes: 0 };
        a.reach[b.mapId].turns++;
        if (reachable(state)) a.reach[b.mapId].yes++;
      }
      const act = choose(state, rng);
      if (!act) break;
      if (act.type === 'endTurn' && b) {
        a.turnsSeen++;
        if (b.units.some((u: Any) => u.side === 'wright' && !u.acted && !u.frozen && u.hp > 0))
          a.idle++;
      }
      const res = rules.applyAction(state, act);
      if (b && stage === 'battle') record(a, b, act, res.events);
      if (b && stage === 'battle') {
        a.houses[b.mapId] ??= { n: 0, won: 0, clean: 0, three: 0, hits: 0, cause: {}, turn: {} };
        const h = a.houses[b.mapId];
        for (const e of res.events) {
          if (e.type !== 'houseHit') continue;
          h.hits++;
          h.cause[e.cause] = (h.cause[e.cause] ?? 0) + 1;
          h.turn[b.turn] = (h.turn[b.turn] ?? 0) + 1;
        }
      }
      const after = res.state;
      if (b && after.battle && after.battle.glass < b.glass) {
        a.maps[b.mapId] ??= { n: 0, turns: 0, won: 0, t1: 0, glass: 0 };
        const mg = a.maps[b.mapId];
        mg.glass += b.glass - after.battle.glass;
        if (b.kind === 'battle') a.glassReg += b.glass - after.battle.glass;
        else a.glassBoss += b.glass - after.battle.glass;
      }
      // A battle just ended: count it.
      if (b && b.phase !== 'won' && b.phase !== 'lost' && after.battle) {
        const p = after.battle.phase;
        if (p === 'won' || p === 'lost') {
          a.battles++;
          if (p === 'won') a.won++;
          a.maps[after.battle.mapId] ??= { n: 0, turns: 0, won: 0, t1: 0, glass: 0 };
          const m = a.maps[after.battle.mapId];
          m.n++;
          m.turns += after.battle.turn;
          if (p === 'won') m.won++;
          if (p === 'won' && after.battle.turn === 1) m.t1++;
          const tier = `r${Math.min(state.run.regionsDone.length + 1, 4)}${after.battle.kind === 'battle' ? '' : '-boss'}`;
          a.tiers[tier] ??= { n: 0, won: 0, three: 0, clean: 0 };
          a.tiers[tier].n++;
          if (p === 'won') a.tiers[tier].won++;
          if (p === 'won' && battleStars(after.battle) === 3) a.tiers[tier].three++;
          if (p === 'won' && after.battle.stats.housesHit === 0) a.tiers[tier].clean++;
          a.houses[after.battle.mapId] ??= {
            n: 0,
            won: 0,
            clean: 0,
            three: 0,
            hits: 0,
            cause: {},
            turn: {},
          };
          const hm = a.houses[after.battle.mapId];
          hm.n++;
          if (p === 'won') hm.won++;
          if (p === 'won' && after.battle.stats.housesHit === 0) hm.clean++;
          if (p === 'won' && battleStars(after.battle) === 3) hm.three++;
          if (after.battle.kind === 'battle') {
            a.regular++;
            a.regularTurns += after.battle.turn;
            if (p === 'won' && after.battle.turn === 1) a.turn1++;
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

/** One battle on `mapId` from a full glass, played by `bot` (the same chooser as the runs). */
function lone(
  bot: Any,
  mapId: string,
  i: number,
): { turns: number; won: boolean; glass: number; idle: number; clean: boolean; three: boolean } {
  const setup = content.setupForMap(pack, mapId, { seed: `kit-lone/${mapId}/${i}` });
  let state: Any = rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle({ ...setup, difficulty }),
  });
  const rng = createRng(`kit-lone-bot/${mapId}/${i}`);
  const opts = { ...bot, undoChance: 0, rewindChance: 0 };
  const acted = new Set<string>();
  let planned: { plan: Any; seq: number } | null = null;
  for (let n = 0; n < 400 && state.battle.phase === 'player'; n++) {
    const b = state.battle;
    let act: Any;
    if (bot.hint) {
      const prev: Any = planned && planned.seq === b.seq ? planned.plan : null;
      planned = null;
      const plan: Any = hintPlan(rules, state, prev);
      if (plan?.kind === 'step' && plan.action) {
        act = plan.action;
        if (act.type === 'move' && plan.follow)
          planned = { plan, seq: rules.previewAction(state, act).state.battle?.seq ?? -1 };
      } else act = { type: 'endTurn' };
    } else act = chooseBotAction(rules, state, rng, opts);
    if (!act) break;
    if (act.type === 'ability') acted.add(act.unit);
    state = rules.applyAction(state, act).state;
  }
  const b = state.battle;
  return {
    turns: b.turn,
    won: b.phase === 'won',
    glass: setup.glass - b.glass,
    idle: 3 - acted.size,
    clean: b.phase === 'won' && b.stats.housesHit === 0,
    three: battleStars(b) === 3,
  };
}

const pc = (x: number, n: number) => (n ? `${Math.round((100 * x) / n)}%` : '-');
const f2 = (x: number, n: number) => (n ? (x / n).toFixed(2) : '-');
const ALL_BOTS: Record<string, Any> = {
  hint: { skill: 'strong', hint: true },
  strong: { skill: 'strong' },
  novice: { skill: 'novice' },
  casual: { skill: 'novice', blindChance: 0.65, noise: 8 },
};
const botArg = args.find((x) => x.startsWith('--bot='))?.slice(6);
const BOTS = Object.fromEntries(
  Object.entries(ALL_BOTS).filter(([k]) => !botArg || botArg.split(',').includes(k)),
);
const showMaps = args.includes('--maps');
const showReach = args.includes('--reach');
const showHouses = args.includes('--houses');
if (args.includes('--battles')) {
  const ids = args.filter((x) => !x.startsWith('--') && !/^\d+$/.test(x));
  const maps = (Object.values(pack.maps) as Any[]).filter(
    (m) => !m.dev && (ids.length ? ids.includes(m.id) : true),
  );
  const head = Object.keys(BOTS)
    .map((k) =>
      (showHouses ? `${k} won/clean/3★/turns/glass` : `${k} turns/t1/glass/idle`).padEnd(34),
    )
    .join('');
  console.log(`Lone battles, ${seeds} seeds each, from a full glass\n  ${'map'.padEnd(14)}${head}`);
  const tot: Record<string, { n: number; turns: number; t1: number; glass: number; won: number }> =
    {};
  for (const m of maps) {
    let line = `  ${m.id.padEnd(14)}`;
    for (const [k, bot] of Object.entries(BOTS)) {
      let turns = 0,
        t1 = 0,
        glass = 0,
        idle = 0,
        won = 0,
        clean = 0,
        three = 0;
      for (let i = 1; i <= seeds; i++) {
        const r = lone(bot, m.id, i);
        turns += r.turns;
        glass += r.glass;
        idle += r.idle;
        if (r.won) won++;
        if (r.clean) clean++;
        if (r.three) three++;
        if (r.won && r.turns === 1) t1++;
      }
      const key = `${k}/${m.kind === 'battle' ? 'regular' : 'boss'}`;
      tot[key] ??= {
        n: 0,
        turns: 0,
        t1: 0,
        glass: 0,
        won: 0,
      };
      const t = tot[key];
      t.n += seeds;
      t.turns += turns;
      t.t1 += t1;
      t.glass += glass;
      t.won += won;
      line += (
        showHouses
          ? `${pc(won, seeds)} / ${pc(clean, seeds)} / ${pc(three, seeds)} / ${f2(turns, seeds)} / ${f2(glass, seeds)}`
          : `${f2(turns, seeds)} / ${pc(t1, seeds)} / ${f2(glass, seeds)} / ${f2(idle, seeds)}`
      ).padEnd(34);
    }
    console.log(line);
  }
  for (const [k, t] of Object.entries(tot))
    console.log(
      `  ${k.padEnd(16)} turns ${f2(t.turns, t.n)}  turn-1 wins ${pc(t.t1, t.n)}  glass lost ${f2(t.glass, t.n)}  won ${pc(t.won, t.n)}`,
    );
  process.exit(0);
}
for (const [skill, bot] of Object.entries(BOTS)) {
  const a = play(bot);
  console.log(`\n=== ${skill} bot, seeds 1-${seeds}: full runs ===`);
  console.log(
    `  runs won ${a.runsWon}/${seeds}, battles ${a.battles} won ${pc(a.won, a.battles)}, regular turns/battle ${f2(a.regularTurns, a.regular)}, boss turns/battle ${f2(a.bossTurns, a.boss)}`,
  );
  const kt = (a.kills.wren ?? 0) + (a.kills.osric ?? 0) + (a.kills.hesper ?? 0);
  const tut = a.maps.millrace;
  console.log(
    `  kill share Bolt/Gust/Rime ${pc(a.kills.wren ?? 0, kt)} / ${pc(a.kills.osric ?? 0, kt)} / ${pc(a.kills.hesper ?? 0, kt)}, regular turn-1 wins ${pc(a.turn1, a.regular)}, tutorial turns ${tut ? f2(tut.turns, tut.n) : '-'} (turn-1 wins ${tut ? pc(tut.t1, tut.n) : '-'}), turns ended with a hero idle ${pc(a.idle, a.turnsSeen)}, glass lost/battle regular ${f2(a.glassReg, a.regular)} boss ${f2(a.glassBoss, a.boss)}`,
  );
  console.log(
    `  by region (won / no house hit / 3-star, of fought): ${Object.entries(a.tiers)
      .sort()
      .map(([k, t]) => `${k} ${pc(t.won, t.n)}/${pc(t.clean, t.n)}/${pc(t.three, t.n)} of ${t.n}`)
      .join(', ')}`,
  );
  if (showMaps) {
    for (const [id, m] of Object.entries(a.maps).sort()) {
      console.log(
        `    ${id.padEnd(14)} ${String(m.n).padStart(4)}  turns ${f2(m.turns, m.n)}  won ${pc(m.won, m.n).padStart(4)}  t1 ${pc(m.t1, m.n).padStart(4)}  glass lost ${f2(m.glass, m.n)}`,
      );
    }
  }
  if (showHouses) {
    console.log(
      '    map (region)              n  won  clean  3-star  hits/battle  by cause; by turn',
    );
    const reg = (id: string) => pack.maps[id]?.region ?? '?';
    for (const [id, h] of Object.entries(a.houses).sort(
      ([x], [y]) => reg(x).localeCompare(reg(y)) || x.localeCompare(y),
    )) {
      if (!h.n) continue;
      const cause = Object.entries(h.cause)
        .map(([k, v]) => `${k} ${v}`)
        .join(' ');
      const turn = Object.entries(h.turn)
        .map(([k, v]) => `t${k} ${v}`)
        .join(' ');
      console.log(
        `    ${`${id} (${reg(id)})`.padEnd(24)} ${String(h.n).padStart(4)} ${pc(h.won, h.n).padStart(4)} ${pc(h.clean, h.n).padStart(6)} ${pc(h.three, h.n).padStart(7)} ${f2(h.hits, h.n).padStart(12)}  ${cause}; ${turn}`,
      );
    }
  }
  const bossMaps = Object.entries(a.maps).filter(([id]) => pack.maps[id]?.kind !== 'battle');
  console.log(
    `  weak spot uses/fight: ${bossMaps.map(([id, m]) => `${id} ${f2(a.exploit[id] ?? 0, m.n)}`).join(', ')}`,
  );
  if (showReach)
    console.log(
      `  weak spot in reach (boss turns, seeds 1-20): ${Object.entries(a.reach)
        .map(([id, r]) => `${id} ${pc(r.yes, r.turns)} of ${r.turns}`)
        .join(', ')}`,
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
