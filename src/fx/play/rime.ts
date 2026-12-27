/**
 * Rime and ice: freezes, thaws, shatter bursts, tile changes (frost motes, dig churn).
 */
import type { GameEvent } from '../../rules/types';
import { C } from '../color';
import { RIME_LAND } from '../contact';
import { MK } from '../marks';
import { WATER_Y } from '../space';
import type { FxCore } from './core';

export function mountRime(fx: FxCore): void {
  const { at, floor, jit, marks, n, overlays, particles, shatterLand, sky, space, spec, wx, wz } =
    fx;
  fx.freeze = freeze;
  fx.thaw = thaw;
  fx.tile = tile;

  function freeze(e: Extract<GameEvent, { type: 'freeze' }>, order: number): void {
    const u = fx.units.get(e.unit);
    const size = u?.size ?? 1;
    // Glacier's second tile freezes 70 ms after the first, with its own grow (vfx7). sync10:
    // Rime's ice forms as the lance arrives (fx/contact `RIME_LAND`), not as it leaves Hesper.
    const delay = (e.cause === 'rime' ? RIME_LAND : 0) + order * 0.07;
    overlays.freeze(e.unit, e.at.x, e.at.y, size, delay);
    const { x, z, big } = fx.unitCentre(e.unit, e.at);
    const fy = floor(e.at);
    if (e.cause === 'rime') {
      // audio7 call point: `ice.grow` at `delay` (Glacier's second block +70 ms).
      at(delay, () => {
        fx.shards(x, fy, z, 14, 1);
        if (!fx.still) marks.add(MK.star, x, fy + 0.5, z, C.ice, 0.14, { size: 0.55 });
        marks.add(MK.frost, x, fy, z, C.ice, 1.1, { size: big ? 1 : 0.55 });
        frostMotes(x, fy, z);
      });
      return;
    }
    fx.shards(x, fy, z, 10, 0.6);
    // The Choir's frost: the cold breathes off the one it caught.
    if (e.cause === 'frost') fx.puff(x, floor(e.at), z, 6, C.rime, 0.3, 0.5, 0.18);
  }

  function thaw(e: Extract<GameEvent, { type: 'thaw' }>): void {
    const { x, z, big } = fx.unitCentre(e.unit, e.at);
    const fy = floor(e.at);
    if (e.cause !== 'shatter') {
      overlays.thaw(e.unit);
      fx.shards(x, fy, z, 14, 1.2);
      return;
    }
    fx.shatterAt = { x, y: fy + 0.4, z };
    // fx8: the ice breaks when the blow lands (the bolt's stroke down, a bump's contact), not as
    // the beat opens: the first shots had the block gone before the bolt even struck.
    const land = shatterLand.get(e.unit) ?? 0;
    // flash8: the burst's star and glints are light. Claimed as the beat opens, with the blow
    // that breaks the ice (the bolt's onset), so they join its flash rather than start another.
    const k = sky.claim();
    if (land > 0) at(land, () => shatterBurst(e.unit, x, fy, z, big, k));
    else shatterBurst(e.unit, x, fy, z, big, k);
  }

  /**
   * vfx7 (feel7 B3): the shatter is a burst — big chunks thrown and falling, glints, a white
   * star, and the ice it leaves on the tile for a breath. fx8: sized to the body (a boss's block
   * is thrown off its whole footprint, chunks from its flanks and crown, not hidden inside it),
   * and a third of the chunks deep tide blue so they read against the bolt's glare.
   */
  function shatterBurst(id: string, x: number, fy: number, z: number, big: boolean, k = 1): void {
    overlays.thaw(id);
    const r = big ? 0.75 : 0.15;
    const top = big ? 1.3 : 0.6;
    fx.shards(x, fy, z, big ? 24 : 16, big ? 3.2 : 2.4);
    const N = n(big ? 18 : 9, 5);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + jit.signed(0.3);
      spec.reset().at(x + Math.cos(a) * r, fy + jit.range(0.25, top), z + Math.sin(a) * r);
      const sp = jit.range(1.6, 2.8) * (big ? 1.3 : 1);
      spec.vel(Math.cos(a) * sp, jit.range(2, 3.4), Math.sin(a) * sp);
      spec.color(i % 3 === 0 ? C.tide : i % 2 ? C.ice : C.rime, 1);
      spec.e = i % 3 === 0 ? 0.1 : 0.4;
      spec.life = jit.range(0.75, 1.05);
      spec.size = jit.range(0.17, 0.25) * (big ? 1.25 : 1);
      spec.size1 = 0.1;
      spec.flat = 0.7;
      spec.grav = 10;
      spec.drag = 0.6;
      spec.floor = fy - 0.05;
      particles.emit();
    }
    for (let i = 0; i < n(k < 1 ? 7 : 20, 3); i++) {
      spec.reset().at(x + jit.signed(0.2), fy + jit.range(0.2, 0.7), z + jit.signed(0.2));
      spec.vel(jit.signed(3), jit.range(0.5, 3), jit.signed(3));
      spec.color(i % 2 ? C.ice : C.whitewash);
      spec.glow = true;
      spec.e = 6 * k;
      spec.life = jit.range(0.2, 0.45);
      spec.size = 0.05;
      spec.size1 = 0.01;
      spec.drag = 2;
      spec.grav = 4;
      spec.stretch = 0.03;
      particles.emit();
    }
    if (!fx.still && k === 1) marks.add(MK.star, x, fy + 0.45, z, C.ice, 0.18, { size: 0.9 });
    marks.add(MK.ring, x, fy + 0.03, z, C.rime, 0.3, { size: 0.3, size2: 1 });
    marks.add(MK.ice, x, fy, z, C.ice, 1.5, { size: big ? 1.1 : 0.6 });
  }

  function tile(e: Extract<GameEvent, { type: 'tile' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    if (e.to === 'ice') {
      overlays.rimeAt(e.at.x, e.at.y);
      fx.shards(x, WATER_Y, z, 8, 0.5);
      // The Choir's frost: rime motes settle as the creep crosses the pool (cold, unlit).
      if (e.cause === 'frost') frostMotes(x, WATER_Y, z);
    } else if (e.cause === 'dig') {
      digChurn(x, z);
    } else if (e.to === 'water') {
      at(0.05, () => fx.splash(x, WATER_Y, z, true));
      fx.puff(x, 0, z, 5, C.moss, 0.35, 0.8, 0.14);
    } else {
      fx.puff(x, 0, z, 6, C.bone, 0.35, 0.8, 0.14);
    }
    space.setKind(e.at.x, e.at.y, e.to);
  }

  function frostMotes(x: number, y: number, z: number): void {
    for (let i = 0; i < n(10, 3); i++) {
      spec.reset().at(x + jit.signed(0.48), y + jit.range(0.1, 0.6), z + jit.signed(0.48));
      spec.vel(jit.signed(0.15), -0.3, jit.signed(0.15));
      spec.color(i % 2 ? C.rime : C.ice, 0.8);
      spec.life = jit.range(0.6, 1);
      spec.size = 0.035;
      spec.size1 = 0.012;
      spec.floor = y;
      particles.emit();
    }
  }

  /** The Dredger's dig: the ground churns up mud and moss, then the sea sprays through it. */
  function digChurn(x: number, z: number): void {
    for (let i = 0; i < n(12, 4); i++) {
      spec.reset().at(x + jit.signed(0.3), WATER_Y + 0.05, z + jit.signed(0.3));
      spec.vel(jit.signed(1.4), jit.range(1.5, 3), jit.signed(1.4));
      spec.color(i % 3 === 0 ? C.moss : C.drownedBody, 0.9);
      spec.life = jit.range(0.5, 0.8);
      spec.size = jit.range(0.05, 0.09);
      spec.size1 = 0.03;
      spec.grav = 9;
      spec.floor = WATER_Y;
      particles.emit();
    }
    fx.puff(x, 0, z, 6, C.moss, 0.4, 0.9, 0.16);
    at(0.1, () => {
      fx.droplets(x, WATER_Y, z, 16, 3.6);
      fx.ring(x, WATER_Y, z, 0.55, C.gale, 0.5);
    });
  }
}
