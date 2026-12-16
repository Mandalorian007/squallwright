// A seeded bot (wave 1 brief, item 4): plays legal actions with simple sense. It prefers kills and
// damage to the Drowned, refuses house hits and hurting its own wrights, blocks spawn marks when
// it can, and otherwise wanders. Used by the soak test and by `?bot=1`.
//
// It is stateless: every call looks at the state, so it can pick up any battle at any point. All
// its choices come from `rng` (advanced in place) and the rules' own previews, so the same state
// and rng state always give the same action.

import { nextFloat, type RngState } from '../../rules/rng';
import type { Action, BattleState, GameState, Preview, RulesApi, Unit } from '../../rules/types';

export interface BotOptions {
  /** Chance to undo a move it may undo (exercises undoMove). Default 0.04. */
  undoChance?: number;
  /** Chance per decision to spend Stillwater when it may (exercises rewind). Default 0.02. */
  rewindChance?: number;
  /** Moves sampled per wright and looked one ability ahead. Default 4. */
  moveSamples?: number;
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

/** Best positive ability among `actions` for the state, with its score; ties broken by rng. */
function bestAbility(
  rules: RulesApi,
  state: GameState,
  actions: Action[],
  rng: RngState,
): { action: Action; score: number } | null {
  const b = state.battle as BattleState;
  let best: { action: Action; score: number } | null = null;
  for (const a of actions) {
    if (a.type !== 'ability') continue;
    const score = scorePreview(b, rules.previewAction(state, a)) + nextFloat(rng) * 0.01;
    if (score > 0 && (!best || score > best.score)) best = { action: a, score };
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

  if (b?.phase !== 'player') {
    // Run actions: walk forward; take an upgrade more often than not.
    const upgrades = legal.filter((a) => a.type === 'pickUpgrade');
    if (upgrades.length && nextFloat(rng) < 0.8) return pick(upgrades);
    return (
      first('chooseRegion') ??
      first('startBattle') ??
      first('continue') ??
      first('skipUpgrade') ??
      pick(legal)
    );
  }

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
    let best: { action: Action; score: number } | null = null;
    for (let i = 0; i < samples; i++) {
      const m = pick(moves);
      if (m.type !== 'move') continue;
      const p = rules.previewAction(state, m);
      let score = scorePreview(b, p) + (onMark(b, m.x, m.y) && u.hp > 1 ? 3 : 0);
      const next = rules
        .legalActions(p.state)
        .filter((a) => a.type === 'ability' && a.unit === unit);
      const follow = bestAbility(rules, p.state, next, rng);
      if (follow) score += follow.score;
      score += nextFloat(rng) * 0.01;
      if (!best || score > best.score) best = { action: m, score };
    }
    if (best) return best.action;
  }

  return first('endTurn') ?? pick(legal);
}
