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

import { nextFloat, type RngState } from '../../rules/rng';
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
}

/**
 * Regions in the order the bot plays them: the design's route order, which is meant to be the
 * difficulty ramp (Reedwater is the opening region, D-022). A region not listed comes after these,
 * in the order the rules offer it (content order). The Bay is never offered until the rest are done.
 * All six orders of the three regions came within noise of each other on the D-024 route line of
 * `pnpm balance` (20-25% of runs won, 200 seeds), so the design's order stands.
 */
export const REGION_ORDER: readonly RegionId[] = ['reedwater', 'gale-cliffs', 'rime-fens'];

/**
 * Mend the glass with a core when at least this many marks are missing, so the full +2 lands
 * (R-14.3a): at 5 of 7 or below. On the three-region line of `pnpm balance` (400 seeds) runs won
 * rose with the threshold, 17% mending at 2 or below to 19% at 5 or below: for this bot an upgrade
 * is worth about one point of the-eye's win rate, and two marks of glass about five
 * (docs/workstreams/bot.md has the sweep).
 */
export const MEND_MISSING = 2;

/**
 * Upgrades the bot buys, best first. Measured: each upgrade alone moves the bot's win rate on
 * the-eye and on the regular maps by about a point (300 seeds), within noise, except Headwind,
 * which costs it about 3 (a two-tile push throws Drowned past the bumps the bot planned).
 * So: the reach upgrades first (Arc and Crosswind hit more Drowned per action, and Glacier freezes
 * two), then Shatter, then Grounded (the bot already avoids bolting its own wrights), Headwind last.
 */
export const UPGRADE_PRIORITY: readonly UpgradeId[] = [
  'arc',
  'crosswind',
  'glacier',
  'shatter',
  'grounded',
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
 * Would this Rime freeze a boss before the bolts land? A frozen boss takes no bolt damage (R-8.1)
 * and stays frozen until round end (R-8.2), so freezing it first wastes the turn's lightning
 * (D-020). Freezing it after Wren has acted (or when she can't) is still fine.
 * This holds with Shatter too: freezing first lets the first hit thaw it for +2, but the bot then
 * won the-eye 60% of the time with Shatter against 71% without; with this rule it is 72%
 * (300 seeds, docs/workstreams/bot.md).
 */
export function freezesBossEarly(b: BattleState, a: Action): boolean {
  if (a.type !== 'ability' || a.ability !== 'rime') return false;
  const target = b.units.find(
    (u) =>
      u.side === 'drowned' && u.x <= a.x && a.x < u.x + u.size && u.y <= a.y && a.y < u.y + u.size,
  );
  if (target?.size !== 2) return false;
  const wren = b.units.find((u) => u.id === 'wren');
  return !!wren && !wren.acted && !wren.frozen;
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
    if (a.type !== 'ability') continue;
    if (freezesBossEarly(b, a)) continue;
    const raw = scoreAction(rules, state, a, base).score;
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

  if (b?.phase === 'deploy') return first('confirmDeploy') ?? pick(legal);

  if (b?.phase !== 'player') return chooseRunAction(state, legal, opts);

  // Player phase.
  const rewind = first('rewind');
  if (rewind && nextFloat(rng) < (opts.rewindChance ?? 0.02)) return rewind;
  const undos = legal.filter((a) => a.type === 'undoMove');
  if (undos.length && nextFloat(rng) < (opts.undoChance ?? 0.04)) return pick(undos);

  // In a boss fight the bot looks harder: every move, not a sample, and it never steps into a
  // worse spot. A boss battle has no turn limit, so a wright lost to a careless step can leave
  // nothing on the board able to hurt the boss, and the fight stalls (docs/workstreams/bot2.md).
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
  for (const unit of ['wren', 'osric', 'hesper']) {
    const u = units.get(unit);
    if (!u || u.moved) continue;
    const best = bestMove(rules, state, legal, u, rng, samples);
    if (best && (!boss || best.score >= 0)) return best.action;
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
  const base = threatOf(rules, state);
  let best: { action: Action; score: number } | null = null;
  for (let i = 0; i < n; i++) {
    const m = all ? moves[i] : moves[Math.floor(nextFloat(rng) * moves.length)];
    if (m?.type !== 'move') continue;
    const { score: own, preview } = scoreAction(rules, state, m, base);
    let score = own + (onMark(b, m.x, m.y) && u.hp > 1 ? 8 : 0);
    if (boss) score -= 0.5 * (bossDistance(b, m.x, m.y) - bossDistance(b, u.x, u.y));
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
