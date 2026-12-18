// A bot that plays only what the Hint says (refine3 #4/#6): the player who taps Hint, then
// Confirm, until the Hint says End turn. Everything outside the player phase is the normal bot.
//
//   BALANCE_BOT=./scripts/balance-hint-bot.ts node scripts/balance.ts 50 --bot=strong --battles
//
// On exit it prints how much wright health the hinted steps cost: the damage the hinted step
// itself did to wrights, plus the extra damage the coming Drowned turn's forecast gained from it.

import { hintPlan } from '../src/game/controller/assist';
import { chooseBotAction as base } from '../src/game/controller/bot';

// biome-ignore lint/suspicious/noExplicitAny: the modules are typed in the app, not here.
type Any = any;

const tally = { steps: 0, costly: 0, hurt: 0, statedHurt: 0, silent: 0, silentFollowed: 0 };

function wrightHurt(events: Any[], side: Map<string, string>): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) {
    if (e.type !== 'damage' || side.get(e.unit) !== 'wright') continue;
    m.set(e.unit, (m.get(e.unit) ?? 0) + (e.hpBefore - e.hpAfter));
  }
  return m;
}

export function chooseBotAction(rules: Any, state: Any, rng: Any, opts: Any): Any {
  const b = state.battle;
  if (b?.phase !== 'player') return base(rules, state, rng, opts);
  const plan = hintPlan(rules, state);
  const legal = rules.legalActions(state);
  const end = legal.find((a: Any) => a.type === 'endTurn') ?? null;
  if (plan?.kind !== 'step' || !plan.action) return end;
  // Measure the true cost of the step: its own damage to wrights, plus what it adds to the
  // coming turn's damage to each wright.
  const side = new Map<string, string>(b.units.map((u: Any) => [u.id, u.side]));
  const before = wrightHurt(rules.forecastTurn(state).events, side);
  const p = rules.previewAction(state, plan.action);
  const own = wrightHurt(p.events, side);
  const after =
    p.state.battle?.phase === 'player'
      ? wrightHurt(rules.forecastTurn(p.state).events, side)
      : new Map();
  let hurt = 0;
  for (const id of new Set([...own.keys(), ...after.keys()])) {
    hurt += Math.max(0, (own.get(id) ?? 0) + (after.get(id) ?? 0) - (before.get(id) ?? 0));
  }
  tally.steps++;
  if (hurt > 0) tally.costly++;
  tally.hurt += hurt;
  for (const c of plan.cost ?? []) tally.statedHurt += c.damage;
  // Silent: the step costs health and the hint states none. With a follow-up planned, the pair
  // may be free (the follow-up removes the threat the move walked into): counted apart.
  if (hurt > 0 && !(plan.cost ?? []).length) {
    if (plan.follow) tally.silentFollowed++;
    else tally.silent++;
  }
  return plan.action;
}

process.on('exit', () => {
  console.log(
    `\nHint bot: ${tally.steps} hinted steps, ${tally.costly} cost a wright health (${tally.hurt} health in all; the hints stated ${tally.statedHurt}); silent: ${tally.silent}, plus ${tally.silentFollowed} moves whose planned follow-up makes them free.`,
  );
});
