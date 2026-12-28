/**
 * Dispatch: `playOne` routes each game event to its family's effect; `indexUnits` keeps the
 * last seen units (dead ones too, for their death's footprint).
 */
import type { BattleState, GameEvent } from '../../rules/types';
import { C } from '../color';
import { BUMP_CONTACT, houseContact, isLightning, WIND_LAND } from '../contact';
import { hurlSteps } from '../durations';
import { DX, DY } from './consts';
import type { FxCore } from './core';

export function mountDispatch(fx: FxCore): void {
  const { at, bumpFx, floor, overlays, space, storm, wx, wz } = fx;
  fx.playOne = playOne;
  fx.indexUnits = indexUnits;

  function playOne(
    e: GameEvent,
    b: BattleState | null,
    events: readonly GameEvent[],
    freezes: number,
  ): void {
    switch (e.type) {
      case 'cast':
        fx.windup(e);
        return;
      case 'strike':
        fx.strike(e.at, e.source, e.from, e.source === 'bolt' && fx.bigBlow(events, e.at));
        return;
      case 'chain':
        fx.chain(e);
        return;
      case 'siphonFed':
        fx.siphon(e);
        return;
      case 'push':
        fx.push(e, hurlSteps(events, e.unit));
        return;
      case 'bump':
        fx.bump(e);
        return;
      case 'pushEdge':
        if (fx.hurlNow) fx.edgeSlam(e);
        return;
      case 'pushResisted':
        // fx11: braced or a boss, the hurl slams it where it stands as the wind's blow lands.
        if (fx.hurlNow) {
          const { x, z } = fx.unitCentre(e.unit, e.at);
          at(WIND_LAND, () => fx.slamFx(x, floor(e.at) + 0.25, z, DX[e.dir], DY[e.dir]));
        }
        return;
      case 'fall':
        fx.fall(e);
        return;
      case 'eaten':
        fx.eaten(e);
        return;
      case 'mired': {
        const x = wx(e.at.x);
        const z = wz(e.at.y);
        fx.splash(x, floor(e.at), z, false);
        return;
      }
      case 'death':
        fx.death(e);
        return;
      case 'houseHit': {
        // sync10: at contact (fx/contact). An attacker's lead is already the group's `lead`.
        const d =
          e.cause === 'bump'
            ? (bumpFx.get(e.at.x + e.at.y * 64) ?? BUMP_CONTACT)
            : isLightning(e.cause)
              ? houseContact(e, events)
              : 0;
        if (d > 0) at(d, () => fx.houseHit(e));
        else fx.houseHit(e);
        return;
      }
      case 'freeze':
        fx.freeze(e, freezes);
        return;
      case 'thaw':
        fx.thaw(e);
        return;
      case 'tile':
        fx.tile(e);
        return;
      case 'wet':
        overlays.wetTiles(e.tiles, 0.05);
        for (let i = 0; i < e.tiles.length; i++) {
          const t = e.tiles[i]!;
          at(i * 0.05, () => fx.droplets(wx(t.x), space.floorY(t.x, t.y), wz(t.y), 3, 1.2));
        }
        return;
      case 'dry':
        overlays.dryTiles(e.tiles);
        for (const t of e.tiles)
          fx.puff(wx(t.x), space.floorY(t.x, t.y), wz(t.y), 2, C.gale, 0.18, 0.2, 0.2);
        return;
      case 'almanacDraw':
        storm.setCard(e.card);
        if (b) overlays.setCard(e.card, b);
        return;
      case 'weather':
        storm.setCard(e.card);
        fx.weather(e.card, b);
        return;
      case 'calm':
        return;
      case 'battleWon':
        if (e.reason === 'shoreCleared' || e.reason === 'survived') fx.stormBreak(b);
        return;
      case 'bossPhase':
        fx.bossPhase(e);
        return;
      case 'surface':
        fx.surface(e);
        return;
      case 'attack':
        fx.attack(e);
        return;
      case 'damage':
        fx.damage(e);
        return;
      default:
        return;
    }
  }

  function indexUnits(b: BattleState | null): void {
    if (!b) return;
    // Keep units that just died: their death events still need their footprint.
    for (const u of b.units) fx.units.set(u.id, u);
  }
}
