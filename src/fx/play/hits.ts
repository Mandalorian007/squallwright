/**
 * Hits: house hits and roof chunks, Drowned attacks (wind-up, globs), damage bursts, and a
 * unit eaten.
 */
import type { GameEvent } from '../../rules/types';
import { C } from '../color';
import { LOB_FLIGHT } from '../contact';
import { WATER_Y } from '../space';
import type { FxCore } from './core';

export function mountHits(fx: FxCore): void {
  const { at, floor, jit, mix, n, particles, space, spec, wx, wz } = fx;
  fx.houseHit = houseHit;
  fx.attack = attack;
  fx.damage = damage;
  fx.eaten = eaten;

  function houseHit(e: Extract<GameEvent, { type: 'houseHit' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    const y = floor(e.at);
    mix.flicker(x + 0.7, z + 0.7, 0.9);
    fx.chips(x, y + 0.5, z, 10, C.whitewash, 1.6);
    fx.chips(x, y + 0.8, z, 6, C.roof, 1.8);
    // death7 (feel7 C2): roof chunks that read at phone scale, splinters and a spit of lamp sparks
    // from the window as the lights flicker.
    roofChunks(x, y + 0.95, z);
    fx.sparks(x, y + 0.55, z, 10, 1.8, 2.2);
    fx.puff(x, y + 0.1, z, 8, C.bone, 0.4, 1, 0.18);
    // beat9 (critic8 P1): a dark smoke burst off the roof, big enough to read at phone scale
    // (darker than the board, so it adds no flash).
    fx.puff(x, y + 0.9, z, 10, C.slate, 0.55, 0.7, 0.3);
    if (e.cause === 'flood') fx.splash(x, y, z, true);
  }

  function roofChunks(x: number, y: number, z: number): void {
    for (let i = 0; i < n(6, 4); i++) {
      spec.reset().at(x + jit.signed(0.2), y, z + jit.signed(0.2));
      spec.vel(jit.signed(1.8), jit.range(1.8, 3), jit.signed(1.8));
      spec.color(i % 3 === 0 ? C.outline : C.roof, 1);
      spec.life = jit.range(0.6, 0.85);
      spec.size = jit.range(0.09, 0.13);
      spec.size1 = 0.06;
      spec.grav = 10;
      spec.floor = y - 0.95;
      particles.emit();
    }
  }

  function attack(e: Extract<GameEvent, { type: 'attack' }>): void {
    const u = fx.units.get(e.unit);
    if (e.intent.kind === 'lob' && u) {
      // A silt glob arcing over: one soft particle on a ballistic path, splatting at the end.
      const sx = wx(u.x);
      const sz = wz(u.y);
      const sy = space.floorY(u.x, u.y) + 0.35;
      const tx = wx(e.intent.x);
      const tz = wz(e.intent.y);
      const ty = space.floorY(e.intent.x, e.intent.y);
      const T = LOB_FLIGHT;
      const g = 14;
      spec.reset().at(sx, sy, sz);
      spec.vel((tx - sx) / T, (ty - sy) / T + (g * T) / 2, (tz - sz) / T);
      spec.color(C.drownedBody, 1);
      spec.life = T;
      spec.size = 0.13;
      spec.size1 = 0.1;
      spec.grav = g;
      particles.emit();
      at(T, () => {
        fx.puff(tx, ty, tz, 6, C.drownedBody, 0.6, 0.9, 0.12);
        fx.droplets(tx, ty, tz, 6, 1.6, C.tide);
      });
    } else if (e.intent.kind === 'flood') {
      for (const t of e.tiles) fx.splash(wx(t.x), WATER_Y, wz(t.y), false);
    }
  }

  function damage(e: Extract<GameEvent, { type: 'damage' }>): void {
    // Splinter: shards fly from the shatter to each neighbour it hits (vfx7).
    if (e.source === 'shards' && fx.shatterAt) {
      const { x, z } = fx.unitCentre(e.unit, e.at);
      const y = floor(e.at) + 0.4;
      const T = 0.1;
      for (let i = 0; i < 3; i++) {
        spec
          .reset()
          .at(fx.shatterAt.x + jit.signed(0.1), fx.shatterAt.y + jit.signed(0.1), fx.shatterAt.z);
        spec.vel((x - fx.shatterAt.x) / T, (y - fx.shatterAt.y) / T, (z - fx.shatterAt.z) / T);
        spec.color(i ? C.ice : C.whitewash);
        spec.glow = true;
        spec.e = 6;
        spec.life = T;
        spec.size = 0.07;
        spec.size1 = 0.05;
        spec.stretch = 0.05;
        particles.emit();
      }
      at(T, () => fx.shards(x, floor(e.at), z, 8, 1.2));
      return;
    }
    if (e.source === 'bolt' || e.source === 'squall' || e.source === 'engine') {
      const { x, z } = fx.unitCentre(e.unit, e.at);
      fx.sparks(x, floor(e.at) + 0.35, z, 8, 1.4, 1.2);
    }
  }

  function eaten(e: Extract<GameEvent, { type: 'eaten' }>): void {
    const x = wx(e.from.x);
    const z = wz(e.from.y);
    const y = floor(e.from);
    const b = fx.units.get(e.by);
    const bx = b ? wx(b.x + 0.5) : x;
    const bz = b ? wz(b.y + 0.5) : z;
    for (let i = 0; i < n(14, 5); i++) {
      spec.reset().at(x + jit.signed(0.25), y + jit.range(0.05, 0.4), z + jit.signed(0.25));
      spec.vel((bx - x) * 2.5 + jit.signed(0.5), -0.3, (bz - z) * 2.5 + jit.signed(0.5));
      spec.color(i % 2 ? C.tide : C.gale, 0.6);
      spec.life = 0.4;
      spec.size = 0.05;
      spec.stretch = 0.05;
      particles.emit();
    }
    fx.splash(x, y, z, false);
  }
}
