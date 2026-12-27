/**
 * flow23 (panel23 #3): the enemy turn's toll. The houses and heroes the Drowned turn hit, read
 * from its events, and the two lines the Drowned-turn strip shows before "Your turn" sweeps in
 * ("Town −2" / "The Brine Raker hit a house"). Nothing hit: no toll, and no time spent.
 */

import { t } from '../../content/copy';
import type { GameEvent, GameState } from '../../rules/types';
import { isWright, unitName, WRIGHT_NAME } from '../words';

export interface Toll {
  /** Town points lost. */
  glass: number;
  /** Houses hit. */
  houses: number;
  /** Who hit them: one attacker's def, 'squall', 'flood', or 'mixed'. null when no house was hit. */
  by: string | null;
  /** Heroes hurt, in the order they were first hit, with the HP each lost. */
  hurt: { id: string; n: number }[];
}

/**
 * The toll of one enemy turn. `before` is the state the turn started from (it still holds every
 * attacker, even one that dies later in the turn); `after` is the state it ends on.
 */
export function enemyToll(
  events: readonly GameEvent[],
  before: GameState | null,
  after: GameState | null,
): Toll | null {
  const defOf = (id: string): string | null =>
    before?.battle?.units.find((u) => u.id === id)?.def ??
    after?.battle?.units.find((u) => u.id === id)?.def ??
    null;
  let attacker: string | null = null;
  let glass = 0;
  let houses = 0;
  let by: string | null = null;
  const hurt = new Map<string, number>();
  for (const e of events) {
    if (e.type === 'attack') attacker = defOf(e.unit);
    else if (e.type === 'step') attacker = null;
    else if (e.type === 'houseHit') {
      houses++;
      glass += Math.max(0, e.glassBefore - e.glassAfter);
      const who =
        e.cause === 'squall' || e.cause === 'flood'
          ? e.cause
          : e.cause === 'attack' && attacker
            ? attacker
            : 'mixed';
      by = by === null || by === who ? who : 'mixed';
    } else if (e.type === 'damage' && e.amount > 0 && isWright(e.unit)) {
      hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
    }
  }
  if (houses === 0 && hurt.size === 0) return null;
  return { glass, houses, by, hurt: [...hurt].map(([id, n]) => ({ id, n })) };
}

function byWords(by: string | null): string {
  if (by === 'squall') return t('hud.banner.byStorm');
  if (by === 'flood') return t('hud.banner.byFlood');
  if (!by || by === 'mixed') return t('hud.banner.byDrowned');
  return unitName(by);
}

/** The strip's two lines for a toll: what the town lost, then who did it and who got hurt. */
export function tollWords(toll: Toll): { title: string; note: string } {
  const hurt = toll.hurt.map((h) =>
    t('hud.banner.hurt', { who: isWright(h.id) ? WRIGHT_NAME[h.id] : h.id, n: h.n }),
  );
  if (toll.houses > 0) {
    const hit = t('hud.banner.hitHouses', { who: byWords(toll.by), n: toll.houses });
    return {
      title: t('hud.banner.lossTitle', { n: toll.glass }),
      note: [hit, ...hurt].join(' \u00b7 '),
    };
  }
  return { title: t('hud.banner.hurtTitle', { n: toll.hurt.length }), note: hurt.join(' \u00b7 ') };
}
