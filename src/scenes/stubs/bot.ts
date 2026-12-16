/**
 * STUB (Phase A): the controller lane's `chooseBotAction` until it lands. Greedy over previews:
 * maximise kills and minimise house and wright damage, deploy as placed, end the turn when
 * nothing helps. Seeded, so a bot battle replays. Delete once the controller lane is in.
 */
import { nextInt, type RngState } from '../../rules/rng';
import type { Action, GameState, RulesApi } from '../../rules/types';

export function chooseStubBotAction(rules: RulesApi, state: GameState, rng: RngState): Action {
  const legal = rules.legalActions(state);
  const b = state.battle;
  if (!b || legal.length === 0) throw new RangeError('no battle to play');
  if (b.phase === 'deploy') return legal.find((a) => a.type === 'confirmDeploy') ?? legal[0]!;
  const end = legal.find((a) => a.type === 'endTurn')!;
  let best: Action[] = [];
  let bestScore = 0;
  for (const a of legal) {
    if (a.type === 'endTurn' || a.type === 'rewind' || a.type === 'undoMove') continue;
    const p = rules.previewAction(state, a);
    const s = p.summary;
    let score = 10 * s.kills - 8 * s.housesHit - 3 * s.wrightDamage - 20 * s.wrightsDown;
    // Moves are worth a little when they block a spawn mark.
    if (a.type === 'move' && b.spawns.some((m) => m.x === a.x && m.y === a.y)) score += 2;
    if (a.type === 'ability') score += 0.5 * countDamageToDrowned(p.events);
    if (score > bestScore) {
      bestScore = score;
      best = [a];
    } else if (score === bestScore && score > 0) best.push(a);
  }
  if (best.length === 0) return end;
  return best[nextInt(rng, 0, best.length - 1)]!;
}

function countDamageToDrowned(events: readonly { type: string }[]): number {
  let n = 0;
  for (const e of events) {
    if (e.type === 'damage' && 'unit' in e && typeof e.unit === 'string' && e.unit.startsWith('d')) {
      n += (e as { amount: number }).amount;
    }
  }
  return n;
}
