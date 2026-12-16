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

/** How good a preview is for the wrights. Positive: worth doing. */
export function scorePreview(before: BattleState, p: Preview): number {
  const side = new Map(before.units.map((u) => [u.id, u.side]));
  let enemyDamage = 0;
  for (const e of p.events) {
    if (e.type === 'damage' && side.get(e.unit) === 'drowned')
      enemyDamage += e.hpBefore - e.hpAfter;
  }
  const s = p.summary;
  const lost = p.state.battle?.phase === 'lost' ? 1000 : 0;
  return (
    10 * s.kills +
    2 * enemyDamage -
    25 * s.housesHit -
    6 * s.wrightDamage -
    40 * s.wrightsDown -
    lost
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
  if (!target || target.size !== 2) return false;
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

  // 1. A worthwhile ability from where the wrights stand.
  const now = bestAbility(rules, state, legal, rng);
  if (now) return now.action;

  // 2. A move for a wright that hasn't moved: sample a few, look one ability ahead, prefer
  //    blocking a spawn mark; otherwise wander.
  const samples = opts.moveSamples ?? 4;
  const units = new Map<string, Unit>(b.units.map((u) => [u.id, u]));
  for (const unit of ['wren', 'osric', 'hesper']) {
    const u = units.get(unit);
    if (!u || u.moved) continue;
    const moves = legal.filter((a) => a.type === 'move' && a.unit === unit);
    if (!moves.length) continue;
    const base = threatOf(rules, state);
    let best: { action: Action; score: number } | null = null;
    for (let i = 0; i < samples; i++) {
      const m = pick(moves);
      if (m.type !== 'move') continue;
      const { score: own, preview } = scoreAction(rules, state, m, base);
      let score = own + (onMark(b, m.x, m.y) && u.hp > 1 ? 8 : 0);
      const next = rules
        .legalActions(preview.state)
        .filter((a) => a.type === 'ability' && a.unit === unit);
      const follow = bestAbility(rules, preview.state, next, rng);
      if (follow) score += follow.score;
      score += nextFloat(rng) * 0.01;
      if (!best || score > best.score) best = { action: m, score };
    }
    if (best) return best.action;
  }

  return first('endTurn') ?? pick(legal);
}
