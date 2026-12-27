// A seeded bot (wave 1 brief, item 4): plays legal actions with simple sense. It prefers kills and
// damage to the Drowned, avoids house hits and hurting its own wrights (now, and in the coming
// Drowned turn, read from the forecast), blocks spawn marks when it can, and otherwise wanders.
// Used by the soak test, `?bot=1`, `pnpm balance` and the run soak.
//
// Between battles it plays the run (R-14.4) by fixed rules, so a run's choices depend only on the
// state: it picks regions in the design's order (Reedwater first, the easiest), continues from a
// reward, and on the core screen mends the glass when it is low, else buys the best upgrade left
// (see `chooseRunAction`).
//
// It is stateless: every call looks at the state, so it can pick up any battle at any point. All
// its choices come from `rng` (advanced in place) and the rules' own previews, so the same state
// and rng state always give the same action.

import { loadContent } from '../../content';
import { heroOf, REGIONS, STORY_REGION_IDS, WRIGHT_IDS } from '../../content/registry';
import { autoDeployActions, createRules, isCalmTurn as rulesCalm } from '../../rules';
import { createRng, nextFloat, type RngState } from '../../rules/rng';
import type {
  Action,
  BattleState,
  GameState,
  Preview,
  RegionId,
  RulesApi,
  Unit,
  UpgradeId,
} from '../../rules/types';

export interface BotOptions {
  /** Chance to undo a move it may undo (exercises undoMove). Default 0.04. */
  undoChance?: number;
  /** Chance per decision to spend Stillwater when it may (exercises rewind). Default 0.02. */
  rewindChance?: number;
  /** Moves sampled per wright and looked one ability ahead. Default 4. */
  moveSamples?: number;
  /**
   * On the core screen, spend the core on "Mend the glass" at this glass or below.
   * Default: the glass max minus MEND_MISSING (5 of 7).
   */
  mendAt?: number;
  /** Upgrades to buy, best first. Default UPGRADE_PRIORITY. */
  upgradePriority?: readonly UpgradeId[];
  /** Regions to play, first first. Default REGION_ORDER. */
  regionOrder?: readonly RegionId[];
  /**
   * How well it plays battles. 'strong' (the default) is everything described above. 'novice' is
   * the human proxy for `pnpm balance` (see `chooseNoviceAction`): greedy, one-ply, and
   * sometimes blind to the coming Drowned turn. Run choices are the same for both.
   */
  skill?: 'strong' | 'novice';
  /** Novice only: the chance, per decision, that it ignores the coming turn's threats. Default NOVICE_BLIND. */
  blindChance?: number;
  /** Novice only: random noise added to every score, so near-ties go either way. Default NOVICE_NOISE. */
  noise?: number;
}

/**
 * The novice's chance per decision to ignore the forecast, and the noise on its scores. Set so
 * that it plays like a first-run player in the one hand-played fight on record (critic2: the
 * Dredger took the glass from 7 to 2 by hand, where the strong bot loses under 2):
 * docs/archive/workstreams/balance2.md has the sweep.
 */
export const NOVICE_BLIND = 0.35;
export const NOVICE_NOISE = 4;
/** Moves the novice looks at per wright. */
export const NOVICE_MOVES = 3;

/**
 * Regions in the order the bot plays them: the design's route order, which is meant to be the
 * difficulty ramp (Reedwater is the opening region, D-022). A region not listed comes after these,
 * in the order the rules offer it (content order). The Bay is never offered until the rest are done.
 * All six orders of the three regions came within noise of each other on the D-024 route line of
 * `pnpm balance` (20-25% of runs won, 200 seeds), so the design's order stands.
 */
export const REGION_ORDER: readonly RegionId[] = STORY_REGION_IDS.filter(
  (id) => REGIONS[id].botOrder !== null,
).sort((a, b) => (REGIONS[a].botOrder ?? 0) - (REGIONS[b].botOrder ?? 0));

/**
 * Mend the glass with a core when at least this many marks are missing, so the full +2 lands
 * (R-14.3a): at 5 of 7 or below. On the three-region line of `pnpm balance` (400 seeds) runs won
 * rose with the threshold, 17% mending at 2 or below to 19% at 5 or below: for this bot an upgrade
 * is worth about one point of the-eye's win rate, and two marks of glass about five
 * (docs/archive/workstreams/bot.md has the sweep).
 */
export const MEND_MISSING = 2;

/**
 * Upgrades the bot buys, best first. Measured: each upgrade alone moves the bot's win rate on
 * the-eye and on the regular maps by about a point (300 seeds), within noise, except Headwind,
 * which costs it about 3 (a two-tile push throws Drowned past the bumps the bot planned).
 * So: the reach upgrades first (Arc and Crosswind hit more Drowned per action, and Glacier freezes
 * two), then Shatter, then Grounded (the bot already avoids bolting its own wrights), Headwind last.
 * (Measured on the classic kit; kit11's Headwind is a +1 slam, not re-swept.) unlocks21's extras
 * slot in by what they add: Hoarfrost (+1 lance) after Glacier, Gale (+1 reach) after Shatter,
 * Insulated (no shock to allies) near the end, as the bot already avoids shocking them.
 */
export const UPGRADE_PRIORITY: readonly UpgradeId[] = [
  'arc',
  'crosswind',
  'glacier',
  'hoarfrost',
  'splinter',
  'gale',
  'grounded',
  'insulate',
  'headwind',
];

const rankOf = <T>(order: readonly T[], x: T) => {
  const i = order.indexOf(x);
  return i < 0 ? order.length : i;
};

/**
 * The run-stage choice (no battle in play): `legal` are the rules' legal actions for `state`.
 * Deterministic: it draws no randomness, so the same state always gets the same answer.
 * - chooseRegion: the first open region in REGION_ORDER, else the first offered.
 * - reward: continue.
 * - upgrade (the core screen): mendGlass if the glass is at or below `mendAt` (default: 2 marks
 *   or more missing); else the best open
 *   upgrade by `upgradePriority`; else mendGlass if it is offered (a core spent on +2 beats a
 *   core wasted); else skip.
 * Returns null when no run action is legal (the run is won or lost).
 */
export function chooseRunAction(
  state: GameState,
  legal: readonly Action[],
  opts: BotOptions = {},
): Action | null {
  const regions = legal.filter((a) => a.type === 'chooseRegion');
  if (regions.length) {
    let best = regions[0] as Action;
    for (const a of regions) {
      if (a.type !== 'chooseRegion' || best.type !== 'chooseRegion') continue;
      const order = opts.regionOrder ?? REGION_ORDER;
      if (rankOf(order, a.region) < rankOf(order, best.region)) best = a;
    }
    return best;
  }
  const cont = legal.find((a) => a.type === 'continue');
  if (cont) return cont;

  const mend = legal.find((a) => a.type === 'mendGlass');
  const run = state.run;
  const mendAt = opts.mendAt ?? (run ? run.glassMax - MEND_MISSING : 0);
  if (mend && run && run.glass <= mendAt) return mend;
  const priority = opts.upgradePriority ?? UPGRADE_PRIORITY;
  let pick: Action | null = null;
  for (const a of legal) {
    if (a.type !== 'pickUpgrade') continue;
    if (
      pick?.type !== 'pickUpgrade' ||
      rankOf(priority, a.upgrade) < rankOf(priority, pick.upgrade)
    )
      pick = a;
  }
  if (pick) return pick;
  if (mend) return mend;
  return legal.find((a) => a.type === 'skipUpgrade') ?? legal[0] ?? null;
}

/**
 * Boss units (R-12.3: a boss battle is won by killing every one). The bot can't see content, so
 * it goes by what the state shows: a size-2 Drowned (the Maelstrom, the Engine), or, in a boss or
 * final battle, a Drowned of a kind the battle never spawns (bosses are placed by the map, never
 * drawn from the enemy pool).
 */
export function isBossUnit(b: BattleState, u: Unit): boolean {
  if (u.side !== 'drowned') return false;
  if (u.size === 2) return true;
  return b.kind !== 'battle' && !b.enemyPool.some((p) => p.def === u.def);
}

/** A boss is on the board: the bot plays to finish it (see chooseBotAction). */
export const bossInPlay = (b: BattleState) => b.units.some((u) => isBossUnit(b, u));

/**
 * Score per point of damage to a boss. Higher than a wright's hurt (6), so a wright pays 1 HP to
 * bump the Engine when nothing else can reach it, and a bolt on the boss outweighs a stray hit on
 * a lesser Drowned.
 */
export const BOSS_DAMAGE = 7;

/** How good a preview is for the wrights. Positive: worth doing. */
export function scorePreview(before: BattleState, p: Preview): number {
  const boss = new Set(before.units.filter((u) => isBossUnit(before, u)).map((u) => u.id));
  const side = new Map(before.units.map((u) => [u.id, u.side]));
  let enemyDamage = 0;
  let bossDamage = 0;
  for (const e of p.events) {
    if (e.type !== 'damage' || side.get(e.unit) !== 'drowned') continue;
    if (boss.has(e.unit)) bossDamage += e.hpBefore - e.hpAfter;
    else enemyDamage += e.hpBefore - e.hpAfter;
  }
  const s = p.summary;
  const end = p.state.battle?.phase;
  const lost = end === 'lost' ? 1000 : 0;
  const won = end === 'won' ? 500 : 0;
  return (
    10 * s.kills +
    2 * enemyDamage +
    BOSS_DAMAGE * bossDamage -
    25 * s.housesHit -
    6 * s.wrightDamage -
    40 * s.wrightsDown -
    lost +
    won
  );
}

const onMark = (b: BattleState, x: number, y: number) =>
  b.spawns.some((m) => m.x === x && m.y === y);

/**
 * calm16 (R-10.1b): the calm opening turn, with no Drowned but bosses on the board and the
 * opening marks waiting to rise. Nothing can be hit, so the bot sets up: it walks toward the rings.
 */
export const isCalmTurn = (b: BattleState): boolean =>
  rulesCalm(b) ||
  (b.spawns.length > 0 && !b.units.some((u) => u.side === 'drowned' && !isBossUnit(b, u)));

/**
 * How far (x, y) is from being set up on a calm turn: the Manhattan distance to the nearest
 * mark, past 2 (two tiles off is in reach of every hero next turn; closer gains nothing).
 */
function setupDistance(b: BattleState, x: number, y: number): number {
  let d = Number.POSITIVE_INFINITY;
  for (const m of b.spawns) d = Math.min(d, Math.abs(m.x - x) + Math.abs(m.y - y));
  return Number.isFinite(d) ? Math.max(0, d - 2) : 0;
}

/**
 * What the coming Drowned turn will cost if the turn ended in `state` (from `forecastTurn`):
 * house hits, wright damage, wrights down, a loss. 0 outside the player phase.
 */
export function threatOf(rules: RulesApi, state: GameState): number {
  if (state.battle?.phase !== 'player') return 0;
  const f = rules.forecastTurn(state);
  const s = f.summary;
  const lost = f.state.battle?.phase === 'lost' ? 1000 : 0;
  return 25 * s.housesHit + 6 * s.wrightDamage + 40 * s.wrightsDown + lost;
}

/**
 * How good an action is for the wrights: its own result (scorePreview) plus how much it lowers
 * the coming turn's threat. Positive: worth doing.
 */
export function scoreAction(
  rules: RulesApi,
  state: GameState,
  action: Action,
  baseThreat = threatOf(rules, state),
): { score: number; preview: Preview } {
  const preview = rules.previewAction(state, action);
  const b = state.battle as BattleState;
  const score = scorePreview(b, preview) + baseThreat - threatOf(rules, preview.state);
  return { score, preview };
}

/**
 * Would this Rime leave a boss frozen before the bolts land? A frozen boss takes no bolt damage
 * (R-8.1) and stays frozen until round end (R-8.2), so freezing it first wastes the turn's
 * lightning (D-020). Freezing it after Wren has acted (or when she can't) is still fine.
 * kit17: Rime targets no boss but the Anchor (whose ice is on its chain, so bolts still land);
 * this stays as a cheap guard for any size-2 Drowned frozen by the lance or Glacier. `after` is the action's preview state: any size-2 Drowned
 * frozen there that wasn't before is a boss frozen early.
 */
export function freezesBossEarly(b: BattleState, a: Action, after: BattleState | null): boolean {
  if (a.type !== 'ability' || a.ability !== 'rime') return false;
  const wren = b.units.find((u) => u.id === heroOf('bolt'));
  if (!wren || wren.acted || wren.frozen) return false;
  const was = new Set(b.units.filter((u) => u.frozen).map((u) => u.id));
  return (after?.units ?? []).some(
    (u) => u.side === 'drowned' && u.size === 2 && u.frozen && !was.has(u.id),
  );
}

/**
 * kit17: would this Rime freeze a hero who can still act? The lance's ice shields a hero but ends
 * its turn (R-8.3), so the bot and the Hint only shield a hero that has already acted.
 */
export function freezesReadyAlly(b: BattleState, a: Action): boolean {
  if (a.type !== 'ability' || a.ability !== 'rime') return false;
  const v = b.units.find((u) => u.x === a.x && u.y === a.y);
  return v?.side === 'wright' && !v.acted && !v.frozen;
}

/** Best positive ability among `actions` for the state, with its score; ties broken by rng. */
function bestAbility(
  rules: RulesApi,
  state: GameState,
  actions: Action[],
  rng: RngState,
): { action: Action; score: number } | null {
  const base = threatOf(rules, state);
  const b = state.battle as BattleState;
  let best: { action: Action; score: number } | null = null;
  for (const a of actions) {
    if (a.type !== 'ability' || freezesReadyAlly(b, a)) continue;
    const { score: raw, preview } = scoreAction(rules, state, a, base);
    if (freezesBossEarly(b, a, preview.state.battle)) continue;
    if (raw <= 0) continue;
    const score = raw + nextFloat(rng) * 0.01;
    if (!best || score > best.score) best = { action: a, score };
  }
  return best;
}

/** Choose the next action, or null when there is nothing to do (the battle or run is over). */
export function chooseBotAction(
  rules: RulesApi,
  state: GameState,
  rng: RngState,
  opts: BotOptions = {},
): Action | null {
  const legal = rules.legalActions(state);
  if (legal.length === 0) return null;
  const b = state.battle;
  const pick = <T>(xs: T[]): T => xs[Math.floor(nextFloat(rng) * xs.length)] as T;
  const first = (type: Action['type']) => legal.find((a) => a.type === type) ?? null;

  // Deploy (D-032): the rules' own auto-deploy, one action at a time, ending in confirmDeploy.
  if (b?.phase === 'deploy') {
    const auto = autoDeployActions(state)[0];
    const key = auto ? JSON.stringify(auto) : '';
    const ok = auto ? legal.find((a) => JSON.stringify(a) === key) : undefined;
    return ok ?? first('confirmDeploy') ?? pick(legal);
  }

  if (b?.phase !== 'player') return chooseRunAction(state, legal, opts);
  if (opts.skill === 'novice') return chooseNoviceAction(rules, state, legal, rng, opts);

  // Player phase.
  const rewind = first('rewind');
  if (rewind && nextFloat(rng) < (opts.rewindChance ?? 0.02)) return rewind;
  const undos = legal.filter((a) => a.type === 'undoMove');
  if (undos.length && nextFloat(rng) < (opts.undoChance ?? 0.04)) return pick(undos);

  // In a boss fight the bot looks harder: every move, not a sample, and it never steps into a
  // worse spot. A boss battle has no turn limit, so a wright lost to a careless step can leave
  // nothing on the board able to hurt the boss, and the fight stalls (docs/archive/workstreams/bot2.md).
  const boss = bossInPlay(b);
  const units = new Map<string, Unit>(b.units.map((u) => [u.id, u]));

  // 1. A worthwhile ability from where the wrights stand. In a boss fight, if that wright could
  //    still move, compare moving first: acting ends its movement, so casting from a tile the
  //    enemy is about to hit leaves it there.
  const now = bestAbility(rules, state, legal, rng);
  if (now) {
    const u = now.action.type === 'ability' ? units.get(now.action.unit) : undefined;
    if (boss && u && !u.moved) {
      const first = bestMove(rules, state, legal, u, rng, Number.POSITIVE_INFINITY);
      if (first && first.score > now.score) return first.action;
    }
    return now.action;
  }

  // 2. A move for a wright that hasn't moved: sample a few (all of them in a boss fight), look one
  //    ability ahead, prefer blocking a spawn mark; otherwise wander. In a boss fight a move must
  //    not leave the wrights worse off, and it leans toward the boss.
  const samples = boss ? Number.POSITIVE_INFINITY : (opts.moveSamples ?? 4);
  //    A wright that has already acted may still move (D-032): it only steps when that is plainly
  //    better (out of a telegraphed hit, onto a spawn mark), never to wander.
  for (const unit of WRIGHT_IDS) {
    const u = units.get(unit);
    if (!u || u.moved || u.frozen) continue;
    const best = bestMove(rules, state, legal, u, rng, samples);
    if (!best) continue;
    if (u.acted ? best.score > 1 : !boss || best.score >= 0) return best.action;
  }

  return first('endTurn') ?? pick(legal);
}

/** Manhattan distance from (x, y) to the nearest boss footprint tile, or 0 with no boss. */
function bossDistance(b: BattleState, x: number, y: number): number {
  let d = Number.POSITIVE_INFINITY;
  for (const u of b.units) {
    if (!isBossUnit(b, u)) continue;
    const dx = Math.max(u.x - x, 0, x - (u.x + u.size - 1));
    const dy = Math.max(u.y - y, 0, y - (u.y + u.size - 1));
    d = Math.min(d, dx + dy);
  }
  return Number.isFinite(d) ? d : 0;
}

/**
 * The best move for `u` among `samples` drawn from its legal moves (every move, in order, when
 * samples is infinite): its own score, plus the best ability it sets up, plus 8 for blocking
 * a spawn mark. In a boss fight, each tile nearer the boss is worth 0.5, so wandering drifts
 * toward where the bolts reach.
 */
function bestMove(
  rules: RulesApi,
  state: GameState,
  legal: readonly Action[],
  u: Unit,
  rng: RngState,
  samples: number,
): { action: Action; score: number } | null {
  const b = state.battle as BattleState;
  const moves = legal.filter((a) => a.type === 'move' && a.unit === u.id);
  if (!moves.length) return null;
  // Sampling draws from rng exactly as the pre-boss bot did, so regular battles play unchanged.
  const all = !Number.isFinite(samples);
  const n = all ? moves.length : samples;
  const boss = all && bossInPlay(b);
  const calm = !bossInPlay(b) && isCalmTurn(b);
  const base = threatOf(rules, state);
  let best: { action: Action; score: number } | null = null;
  for (let i = 0; i < n; i++) {
    const m = all ? moves[i] : moves[Math.floor(nextFloat(rng) * moves.length)];
    if (m?.type !== 'move') continue;
    const { score: own, preview } = scoreAction(rules, state, m, base);
    let score = own + (onMark(b, m.x, m.y) && u.hp > 1 ? 8 : 0);
    if (boss) score -= 0.5 * (bossDistance(b, m.x, m.y) - bossDistance(b, u.x, u.y));
    // calm16: on the calm turn a step toward the rings is worth 1 a tile (a boss fight leans on
    // the boss already).
    else if (calm) score -= setupDistance(b, m.x, m.y) - setupDistance(b, u.x, u.y);
    const next = rules
      .legalActions(preview.state)
      .filter((a) => a.type === 'ability' && a.unit === u.id);
    const follow = bestAbility(rules, preview.state, next, rng);
    if (follow) score += follow.score;
    score += nextFloat(rng) * 0.01;
    if (!best || score > best.score) best = { action: m, score };
  }
  return best;
}

/** Manhattan distance from (x, y) to the nearest footprint tile of `units`, or 0 with none. */
function unitsDistance(units: readonly Unit[], x: number, y: number): number {
  let d = Number.POSITIVE_INFINITY;
  for (const u of units) {
    const dx = Math.max(u.x - x, 0, x - (u.x + u.size - 1));
    const dy = Math.max(u.y - y, 0, y - (u.y + u.size - 1));
    d = Math.min(d, dx + dy);
  }
  return Number.isFinite(d) ? d : 0;
}

// calm16: on the calm turn, with no Drowned yet, the novice walks toward the rings instead.
const drownedDistance = (b: BattleState, x: number, y: number) =>
  isCalmTurn(b)
    ? setupDistance(b, x, y)
    : unitsDistance(
        b.units.filter((u) => u.side === 'drowned'),
        x,
        y,
      );

/** The Drowned whose attack hits a house in the coming turn's forecast (never a boss: see dist). */
function houseThreats(rules: RulesApi, state: GameState): Unit[] {
  const b = state.battle as BattleState;
  const ids = new Set<string>();
  let last: string | null = null;
  for (const e of rules.forecastTurn(state).events) {
    if (e.type === 'attack') last = e.unit;
    else if (e.type === 'houseHit' && last) ids.add(last);
  }
  return b.units.filter((u) => ids.has(u.id) && !isBossUnit(b, u));
}

/**
 * The novice's player-phase choice: a stand-in for a first-run player, so `pnpm balance` can show
 * a difficulty the strong bot hides. It differs from the strong bot in three ways:
 * - **Shallow.** It takes the best ability it can cast from where it stands before it thinks
 *   about moving. When it does move, it looks at NOVICE_MOVES random moves per wright (never
 *   every move, even against a boss) and judges each by the best cast that same wright has from
 *   there. It never plans across wrights or turns.
 * - **Sometimes blind.** With `blindChance` per decision it ignores the forecast: it sees only
 *   what the action itself does (kills, damage, its own house hits), not what the Drowned do next.
 * - **Noisy.** Every score gets up to `noise` of random weight, so it often takes a decent action
 *   over the best one.
 * Otherwise it wants what a new player wants: hurt the Drowned (the boss first), walk toward
 * the Drowned about to hit a house (when it is paying attention), else toward the boss or the
 * nearest Drowned, and stand on spawn marks. It never undoes or rewinds, and it freezes a boss whenever that
 * scores, wasting the bolts. Deterministic for a given state and rng state, like the strong bot.
 */
function chooseNoviceAction(
  rules: RulesApi,
  state: GameState,
  legal: readonly Action[],
  rng: RngState,
  opts: BotOptions,
): Action | null {
  const b = state.battle as BattleState;
  const blind = nextFloat(rng) < (opts.blindChance ?? NOVICE_BLIND);
  const noise = opts.noise ?? NOVICE_NOISE;
  const base = blind ? 0 : threatOf(rules, state);
  const score = (a: Action) => {
    const preview = rules.previewAction(state, a);
    const own = scorePreview(b, preview);
    return blind ? own : own + base - threatOf(rules, preview.state);
  };

  // A move, seen with open eyes, is worth what it does plus the best thing that wright could then
  // do from there (walk up, then bolt: one wright's turn, which any player sees as one step).
  // Blind, it is just a step.
  const moveScore = (m: Action) => {
    const preview = rules.previewAction(state, m);
    const own = scorePreview(b, preview);
    if (blind) return own;
    const after = threatOf(rules, preview.state);
    let follow = 0;
    for (const a of rules.legalActions(preview.state)) {
      if (a.type !== 'ability' || m.type !== 'move' || a.unit !== m.unit) continue;
      const p = rules.previewAction(preview.state, a);
      const sc =
        scorePreview(preview.state.battle as BattleState, p) + after - threatOf(rules, p.state);
      if (sc > follow) follow = sc;
    }
    return own + base - after + follow;
  };

  // 1. The best ability that looks worth it from where the wrights stand.
  let best: { action: Action; score: number } | null = null;
  for (const a of legal) {
    if (a.type !== 'ability') continue;
    const raw = score(a);
    if (raw <= 0) continue;
    const s = raw + nextFloat(rng) * noise;
    if (!best || s > best.score) best = { action: a, score: s };
  }
  if (best) return best.action;

  // 2. Else move one wright that hasn't: a few random moves, the best of them on its own merits,
  //    leaning toward a Drowned that is about to hit a house (the orange ring a player sees),
  //    else toward the boss (even a new player knows the goal), else toward the nearest Drowned,
  //    and onto spawn marks.
  const threats = blind ? [] : houseThreats(rules, state);
  const boss = bossInPlay(b);
  const dist = (x: number, y: number) =>
    threats.length
      ? unitsDistance(threats, x, y)
      : boss
        ? bossDistance(b, x, y)
        : drownedDistance(b, x, y);
  for (const unit of WRIGHT_IDS) {
    const u = b.units.find((x) => x.id === unit);
    if (!u || u.moved || u.frozen) continue;
    // A wright that has acted can still step away (D-032). The novice does so only when it is
    // paying attention and one of the few steps it looks at clearly helps.
    if (u.acted && blind) continue;
    const moves = legal.filter((a) => a.type === 'move' && a.unit === unit);
    if (!moves.length) continue;
    let pick: { action: Action; score: number } | null = null;
    for (let i = 0; i < NOVICE_MOVES; i++) {
      const m = moves[Math.floor(nextFloat(rng) * moves.length)];
      if (m?.type !== 'move') continue;
      if (u.acted) {
        const s = moveScore(m);
        if (s > 1 && (!pick || s > pick.score)) pick = { action: m, score: s };
        continue;
      }
      const s =
        moveScore(m) +
        (onMark(b, m.x, m.y) && u.hp > 1 ? 8 : 0) -
        1.5 * (dist(m.x, m.y) - dist(u.x, u.y)) +
        nextFloat(rng) * noise;
      if (!pick || s > pick.score) pick = { action: m, score: s };
    }
    if (pick) return pick.action;
  }
  return legal.find((a) => a.type === 'endTurn') ?? legal[0] ?? null;
}

// ---------------------------------------------------------------------------------------------
// Hint (casual, D-032)
// ---------------------------------------------------------------------------------------------

let hintRules: RulesApi | null = null;

/** Moves the hint looks at per wright: enough to find the good step, few enough for a phone. */
export const HINT_MOVES = 6;

/**
 * The Hint button's answer: the strong bot's next action for the player phase of `state`, as a
 * `move`, an `ability` or `endTurn` (never an undo). Null outside a battle's player phase.
 * Deterministic: the same state always gets the same hint (its randomness is seeded from the
 * battle's map, turn and seq). It samples HINT_MOVES moves per wright, boss fights included, to
 * stay well under 50 ms. `rules` defaults to the real rules on the shipped content.
 */
export function suggestAction(state: GameState, rules?: RulesApi): Action | null {
  const b = state.battle;
  if (b?.phase !== 'player') return null;
  if (state.run && state.run.stage !== 'battle') return null;
  // biome-ignore lint/suspicious/noAssignInExpressions: built once, on the first hint.
  const r = rules ?? (hintRules ??= createRules(loadContent()));
  const legal = r.legalActions(state);
  if (legal.length === 0) return null;
  const rng = createRng(`hint/${b.mapId}/${b.turn}/${b.seq}`);
  const units = new Map<string, Unit>(b.units.map((u) => [u.id, u]));

  const now = bestAbility(r, state, legal, rng);
  // Moving first can set up something better than casting from here: compare for that wright.
  let best: { action: Action; score: number } | null = now;
  for (const unit of WRIGHT_IDS) {
    const u = units.get(unit);
    if (!u || u.moved || u.frozen) continue;
    const m = bestMove(r, state, legal, u, rng, HINT_MOVES);
    if (!m) continue;
    // A wright that has acted, or a step that sets nothing up, must clearly help to be a hint.
    if (m.score <= 1) continue;
    if (!best || m.score > best.score + 0.5) best = m;
  }
  if (best) return best.action;
  return legal.find((a) => a.type === 'endTurn') ?? null;
}
