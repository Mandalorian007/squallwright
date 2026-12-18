// A bot that plays only what the Hint says (refine3 #4/#6, refine4 hint4): the player who taps
// Hint, then Confirm, until the Hint says End turn. Everything outside the player phase is the
// normal bot.
//
//   BALANCE_BOT=./scripts/balance-hint-bot.ts node scripts/balance.ts 50 --bot=strong --battles
//
// On exit it prints:
//  - how much wright health the hinted steps cost: the damage the hinted step itself did to
//    wrights, plus the extra damage the coming Drowned turn's forecast gained from it;
//  - refine4 #1: how often the Hint said End turn while a hero who could still act (not acted,
//    not frozen) had a step that hurts a Drowned (from where it stands, or after a move);
//  - refine4 #2: how often the Hint dropped its own plan (a move with a planned follow-up, taken,
//    then the next hint was not that follow-up);
//  - refine4 #5: how often a hinted step belongs to a hero who has already acted.

import { hintPlan } from '../src/game/controller/assist';
import { chooseBotAction as base } from '../src/game/controller/bot';

// biome-ignore lint/suspicious/noExplicitAny: the modules are typed in the app, not here.
type Any = any;

const tally = {
  steps: 0,
  costly: 0,
  hurt: 0,
  statedHurt: 0,
  silent: 0,
  silentFollowed: 0,
  ends: 0,
  endWithDamage: 0,
  follows: 0,
  dropped: 0,
  actedHero: 0,
};

/** The last hinted move's plan and the battle seq after it (for the plan check). */
let planned: { follow: Any; seq: number; plan: Any } | null = null;

function wrightHurt(events: Any[], side: Map<string, string>): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) {
    if (e.type !== 'damage' || side.get(e.unit) !== 'wright') continue;
    m.set(e.unit, (m.get(e.unit) ?? 0) + (e.hpBefore - e.hpAfter));
  }
  return m;
}

/** Does `events` take health from a Drowned? */
function hurtsDrowned(events: Any[], side: Map<string, string>): boolean {
  return events.some(
    (e: Any) => e.type === 'damage' && side.get(e.unit) === 'drowned' && e.hpAfter < e.hpBefore,
  );
}

/** Can a hero who has not acted still hurt a Drowned this turn (from here, or after a move)? */
/** Free damage: hurts a Drowned, hits no house and no wright, and adds nothing to the coming turn. */
function free(rules: Any, state: Any, p: Any, side: Map<string, string>, risk: number): boolean {
  if (!hurtsDrowned(p.events, side)) return false;
  for (const e of p.events) {
    if (e.type === 'houseHit') return false;
    if ((e.type === 'damage' || e.type === 'eaten') && side.get(e.unit) === 'wright') return false;
  }
  const after = p.state.battle?.phase === 'player' ? rules.forecastTurn(p.state) : null;
  if (!after) return true;
  if (after.summary.housesHit > risk) return false;
  return !after.events.some(
    (e: Any) => e.type === 'damage' && side.get(e.unit) === 'wright' && e.amount > 0,
  );
}

let freeDamage = 0;
const rules_: Record<string, number> = {};
function freeAvailable(rules: Any, state: Any, side: Map<string, string>): boolean {
  const b = state.battle;
  const ids = new Set(
    b.units.filter((u: Any) => u.side === 'wright' && !u.acted && !u.frozen).map((u: Any) => u.id),
  );
  const f0 = rules.forecastTurn(state);
  if (f0.events.some((e: Any) => e.type === 'damage' && side.get(e.unit) === 'wright'))
    return false;
  const risk = f0.summary.housesHit;
  const legal = rules.legalActions(state);
  for (const a of legal) {
    if (a.type !== 'ability' || !ids.has(a.unit)) continue;
    if (free(rules, state, rules.previewAction(state, a), side, risk)) return true;
  }
  for (const m of legal) {
    if (m.type !== 'move' || !ids.has(m.unit)) continue;
    const pm = rules.previewAction(state, m);
    for (const a of rules.legalActions(pm.state)) {
      if (a.type !== 'ability' || a.unit !== m.unit) continue;
      if (free(rules, pm.state, rules.previewAction(pm.state, a), side, risk)) return true;
    }
  }
  return false;
}

function damageAvailable(rules: Any, state: Any, side: Map<string, string>): boolean {
  const b = state.battle;
  const free = new Set(
    b.units.filter((u: Any) => u.side === 'wright' && !u.acted && !u.frozen).map((u: Any) => u.id),
  );
  if (free.size === 0) return false;
  const legal = rules.legalActions(state);
  for (const a of legal) {
    if (a.type !== 'ability' || !free.has(a.unit)) continue;
    if (hurtsDrowned(rules.previewAction(state, a).events, side)) return true;
  }
  for (const m of legal) {
    if (m.type !== 'move' || !free.has(m.unit)) continue;
    const pm = rules.previewAction(state, m);
    for (const a of rules.legalActions(pm.state)) {
      if (a.type !== 'ability' || a.unit !== m.unit) continue;
      if (hurtsDrowned(rules.previewAction(pm.state, a).events, side)) return true;
    }
  }
  return false;
}

const same = (a: Any, b: Any) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

export function chooseBotAction(rules: Any, state: Any, rng: Any, opts: Any): Any {
  const b = state.battle;
  if (b?.phase !== 'player') {
    planned = null;
    return base(rules, state, rng, opts);
  }
  // The plan the last hint made, when its move was the last thing done (the scene passes it the
  // same way; an API without the third argument ignores it).
  const prev = planned && planned.seq === b.seq ? planned.plan : null;
  const plan = (hintPlan as Any)(rules, state, prev);
  if (prev) {
    tally.follows++;
    if (!same(plan?.action, planned?.follow)) tally.dropped++;
  }
  planned = null;
  const r = plan?.gain?.rule;
  if (r && plan?.part !== 2) rules_[r] = (rules_[r] ?? 0) + 1;
  const legal = rules.legalActions(state);
  const end = legal.find((a: Any) => a.type === 'endTurn') ?? null;
  const side = new Map<string, string>(b.units.map((u: Any) => [u.id, u.side]));
  if (plan?.kind !== 'step' || !plan.action) {
    tally.ends++;
    if (damageAvailable(rules, state, side)) {
      tally.endWithDamage++;
      if (freeAvailable(rules, state, side)) freeDamage++;
    }
    return end;
  }
  const who = b.units.find((u: Any) => u.id === plan.action.unit);
  if (who?.acted) tally.actedHero++;
  // Measure the true cost of the step: its own damage to wrights, plus what it adds to the
  // coming turn's damage to each wright.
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
  if (plan.action.type === 'move' && plan.follow) {
    planned = { follow: plan.follow, seq: (p.state.battle?.seq ?? -1) as number, plan };
  }
  return plan.action;
}

process.on('exit', () => {
  console.log(
    `\nHint bot: ${tally.steps} hinted steps, ${tally.costly} cost a wright health (${tally.hurt} health in all; the hints stated ${tally.statedHurt}); silent: ${tally.silent}, plus ${tally.silentFollowed} moves whose planned follow-up makes them free.`,
  );
  console.log(
    `Hint bot (refine4): End turn hinted ${tally.ends} times, ${tally.endWithDamage} while a free hero could still hurt a Drowned (${freeDamage} of them at no cost to a house or hero). Plans: ${tally.follows} moves taken with a follow-up, ${tally.dropped} dropped at step 2. Steps for a hero who had acted: ${tally.actedHero}. Boss rules hinted: ${JSON.stringify(rules_)}.`,
  );
});
