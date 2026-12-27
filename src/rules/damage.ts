// Damage, death, house hits and Siphon feeding (R-3.2, R-3.3, R-5, R-7.4, R-11.8, R-12.1).

import { armDive, diveCap, riseCheck, startDive } from './dive';
import { DIRS, DX, DY } from './geom';
import { type Ctx, defOf, footprint, hasUpgrade, inBounds, lose, unitAt } from './state';
import type { DamageSource, Unit } from './types';

/** A frozen Drowned shatters on any hit (R-5): it takes this much more. */
export const SHATTER_BONUS = 2;

type Mod = 'frozen' | 'armor' | 'grounded' | 'shatter' | 'submerged';

/**
 * Remove a unit from the board (R-3.2): `death`, then `wrightDown` for a wright. A Drowned counts
 * as a kill. The third wright down loses the battle at once (R-10.5).
 */
export function removeUnit(ctx: Ctx, u: Unit): void {
  const s = ctx.s;
  const i = s.units.indexOf(u);
  if (i < 0) return;
  s.units.splice(i, 1);
  ctx.ev.push({ type: 'death', unit: u.id, at: { x: u.x, y: u.y }, side: u.side, def: u.def });
  if (u.side === 'drowned') {
    s.stats.kills++;
    // bosses14: the last Drowned a diving boss called brings the boss back up.
    if (u.called) riseCheck(ctx);
    return;
  }
  s.stats.wrightsDown++;
  ctx.ev.push({ type: 'wrightDown', unit: u.id });
  if (!s.units.some((w) => w.side === 'wright')) lose(ctx, 'wrightsDown');
}

/** `damage(U, base, source)` exactly as R-5. */
export function damage(ctx: Ctx, u: Unit, base: number, source: DamageSource): void {
  const s = ctx.s;
  const def = defOf(ctx.c, u);
  const mods: Mod[] = [];
  let amount = base;
  let shattered = false;

  // 1. Grounded (D-032): weather lightning never hurts a wright. kit17: a Bolt does, by the shock
  //    `strike` passes (lightning.ts BOLT_SHOCK; 0 for Wren herself, still read as grounded). The
  //    Engine's strikes are its attack, and still do.
  if ((source === 'squall' || (source === 'bolt' && base === 0)) && u.side === 'wright') {
    amount = 0;
    mods.push('grounded');
  }
  // 0. bosses14: a submerged boss is out of reach; nothing lands, nothing shatters.
  if (u.submerged) {
    amount = 0;
    mods.push('submerged');
  }
  // 2. Frozen: a Drowned shatters (+2, then thaws); a wright is shielded.
  // bossfeel15: a `chainFreeze` boss's ice is on its chain, not its body: other hits land as usual
  // and the chain stays frozen until the round ends. (kit17: Rime never targets a frozen unit.)
  const chainIce = def.exploit === 'chainFreeze';
  if (u.frozen && !u.submerged && !chainIce) {
    if (u.side === 'drowned') {
      amount = base + SHATTER_BONUS;
      mods.push('shatter');
      shattered = true;
    } else {
      amount = 0;
      mods.push('frozen');
    }
  }
  // 3. Armor. depth18 (R-5): ice cracks a shell, so a shatter ignores armor (the Shellback's
  //    "freeze it, then hit it" is the way through its shell).
  if (def.armor > 0 && amount > 0 && !shattered) {
    amount = Math.max(0, amount - def.armor);
    mods.push('armor');
  }

  // bosses14: the hit that crosses the bosses' half strength stops there, and they dive.
  const dive = diveCap(ctx, u, amount);
  amount = dive.amount;

  const hpBefore = u.hp;
  // The Maelstrom never dies in phase 1: excess damage is discarded and it becomes the Engine.
  const phaseChange = def.nextPhase !== null && u.phase === 1 && hpBefore - amount <= 0;
  if (phaseChange) amount = hpBefore;
  u.hp = hpBefore - amount;
  if (u.side === 'wright') s.stats.wrightDamage += amount;
  ctx.ev.push({
    type: 'damage',
    unit: u.id,
    at: { x: u.x, y: u.y },
    source,
    base,
    amount,
    hpBefore,
    hpAfter: u.hp,
    mods,
  });
  // 4. Shatter thaw, then death.
  if (shattered) {
    u.frozen = false;
    ctx.ev.push({ type: 'thaw', unit: u.id, at: { x: u.x, y: u.y }, cause: 'shatter' });
  }
  if (phaseChange) {
    const next = ctx.c.units[def.nextPhase!];
    if (!next) throw new RangeError(`unknown next phase ${def.nextPhase}`);
    u.def = next.id;
    u.hp = next.hp;
    u.maxHp = next.hp;
    u.phase = 2;
    u.intent = null;
    u.frozen = false;
    ctx.ev.push({ type: 'bossPhase', unit: u.id, phase: 2, def: next.id, hp: next.hp });
    // bosses14: a next phase that dives (the Engine) arms its own dive.
    if (next.dive && !s.dive) armDive(ctx);
    return;
  }
  if (u.hp <= 0) removeUnit(ctx, u);
  if (dive.cross) startDive(ctx, u);
  // Splinter: the shards hit each Drowned next to the one that shattered (R-4.5). A neighbour
  // that is frozen shatters in turn; each shatter thaws, so this always ends.
  if (shattered && u.side === 'drowned' && hasUpgrade(s, 'splinter')) {
    const hit: Unit[] = [];
    for (const t of footprint(u)) {
      for (const d of DIRS) {
        const x = t.x + DX[d];
        const y = t.y + DY[d];
        if (!inBounds(s, x, y)) continue;
        const v = unitAt(s, x, y);
        if (v && v !== u && v.side === 'drowned' && !hit.includes(v)) hit.push(v);
      }
    }
    for (const v of hit) if (s.units.includes(v)) damage(ctx, v, 1, 'shards');
  }
}

/** A house is hit (R-12.1): glass −1. Glass 0 loses at once (R-10.5). */
export function houseHit(ctx: Ctx, x: number, y: number, cause: DamageSource | 'flood'): void {
  const s = ctx.s;
  const t = s.tiles[y * s.width + x]!;
  t.hits++;
  const glassBefore = s.glass;
  s.glass = Math.max(0, s.glass - 1);
  s.stats.housesHit++;
  ctx.ev.push({ type: 'houseHit', at: { x, y }, cause, glassBefore, glassAfter: s.glass });
  if (s.glass <= 0) lose(ctx, 'glassEmpty');
}

/** Lightning feeds a Siphon (R-7.4): +1 charge (max 2); its telegraphed damage follows. */
export function feed(ctx: Ctx, u: Unit): void {
  const def = defOf(ctx.c, u);
  const chargeBefore = u.charge;
  u.charge = Math.min(2, u.charge + 1);
  if (u.intent && u.intent.kind === 'melee' && def.attack.kind === 'melee') {
    u.intent.damage = def.attack.damage + u.charge;
  }
  ctx.ev.push({
    type: 'siphonFed',
    unit: u.id,
    at: { x: u.x, y: u.y },
    chargeBefore,
    chargeAfter: u.charge,
  });
}
