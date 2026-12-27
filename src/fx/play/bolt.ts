/**
 * Lightning: Wren's Bolt (staff line, bloom, sparks), squall and Engine strikes, chain arcs
 * and the Siphon's feed.
 */
import type { Coord, GameEvent } from '../../rules/types';
import { C, type Rgb } from '../color';
import { BOLT_GROW } from '../contact';
import { MK } from '../marks';
import type { FxCore } from './core';

export function mountBolt(fx: FxCore): void {
  const { arcs, at, bolts, floor, jit, marks, n, overlays, particles, sky, space, spec, wx, wz } =
    fx;
  fx.strike = strike;
  fx.chain = chain;
  fx.siphon = siphon;

  function strike(c: Coord, source: string, from: Coord | null, big: boolean): void {
    const top = space.topY(c.x, c.y);
    const x = wx(c.x);
    const z = wz(c.y);
    if (source === 'bolt') {
      heroBolt(c, top, x, z, big);
      return;
    }
    const k = bolts.strike(x, top, z);
    at(0.07, () => {
      fx.sparks(x, top + 0.05, z, 18, 2.6, 2.6, k);
      fx.ring(x, top, z, 0.5, C.charge, 0.6 * k);
    });
    if (source === 'squall') overlays.markStruck(c.x, c.y);
    if (source === 'engine' && from) {
      // The Engine's strikes leave from its heart before they fall.
      arcs.add(wx(from.x + 0.5), floor(from) + 1, wz(from.y + 0.5), x, top + 0.1, z, {
        jump: true,
        life: 0.3,
      });
    }
  }

  /**
   * Wren's Bolt (vfx7, feel7 B1): the stroke ends on the target (bolts.ts), and the contact
   * reads: a star, a shock ring on the ground, sparks, a scorch left burnt in, a wisp of smoke.
   * The sky washes only for a big blow (a boss, a 5+ kill); otherwise the light is local.
   */
  function heroBolt(c: Coord, top: number, x: number, z: number, big: boolean): void {
    const fy = floor(c);
    // The contact burns as bright as the governor let the bolt (WCAG 2.3.1): full on a fresh
    // flash; held when it lands inside the gap after another (no star: the star is the flash).
    const k = bolts.strike(x, top, z, big);
    // sync10: the contact burns as the stroke reaches the ground (fx/contact `BOLT_GROW`).
    at(BOLT_GROW, () => {
      if (!fx.still && k === 1) marks.add(MK.star, x, top + 0.05, z, C.wren, 0.16, { size: 0.8 });
      marks.add(MK.ring, x, fy + 0.03, z, C.wren, 0.32, { size: 0.25, size2: 1.1, alpha: k });
      marks.add(MK.scorch, x, fy, z, C.char, 1.6, { size: 0.85 });
      heroSparks(x, top + 0.05, z, 24, 3.4, C.wren, k);
    });
    at(0.16, () => fx.smoke(x, fy + 0.3, z, 4));
  }

  /** Bigger sparks than `sparks` (a phone reads 2–3 px, not 1): gold-white, hot. `k` as `sparks`. */
  function heroSparks(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    c: Rgb,
    k = 1,
  ): void {
    for (let i = 0; i < n(k < 1 ? count / 3 : count, 4); i++) {
      spec.reset().at(x, y, z);
      spec.vel(jit.signed(speed), jit.range(0.4, 1) * speed * 0.8 + 0.5, jit.signed(speed));
      spec.color(i % 3 === 0 ? C.charge : c);
      spec.glow = true;
      spec.e = jit.range(4, 7) * k;
      spec.life = jit.range(0.22, 0.45);
      spec.size = 0.065;
      spec.size1 = 0.015;
      spec.grav = 7;
      spec.drag = 1.8;
      spec.stretch = 0.045;
      particles.emit();
    }
  }

  function chain(e: Extract<GameEvent, { type: 'chain' }>): void {
    const ay = space.topY(e.from.x, e.from.y) + 0.12;
    const by = space.topY(e.to.x, e.to.y) + 0.12;
    const ax = wx(e.from.x);
    const az = wz(e.from.y);
    const bx = wx(e.to.x);
    const bz = wz(e.to.y);
    // sync10: a core arc: the link's line always draws, only its bloom is governed.
    arcs.add(ax, ay, az, bx, by, bz, { jump: e.jump, core: true });
    // The link's contact burns with its arc: full in a fresh beat, held inside the gap.
    const k = sky.claim();
    fx.chainFrom.set(e.to.y * 64 + e.to.x, e.from);
    at(0.04, () => {
      if (!fx.still && k === 1) marks.add(MK.star, bx, by - 0.05, bz, C.wren, 0.14, { size: 0.45 });
      heroSparks(bx, by - 0.08, bz, 10, 2.2, C.wren, k);
    });
    // The Arc upgrade: the leap over the gap leaves sparks hanging in the air where it rose.
    if (e.jump) {
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const my = (ay + by) / 2 + 0.8;
      for (let i = 0; i < n(8, 3); i++) {
        spec.reset().at(mx + jit.signed(0.35), my + jit.signed(0.15), mz + jit.signed(0.35));
        spec.vel(jit.signed(0.3), jit.range(-0.2, 0.2), jit.signed(0.3));
        spec.color(i % 2 ? C.charge : C.wren);
        spec.glow = true;
        spec.e = 5 * k;
        spec.life = jit.range(0.5, 0.8);
        spec.size = 0.06;
        spec.size1 = 0.02;
        spec.grav = 0.6;
        spec.drag = 2;
        particles.emit();
      }
    }
  }

  function siphon(e: Extract<GameEvent, { type: 'siphonFed' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    const y = floor(e.at) + 0.45;
    const from = fx.chainFrom.get(e.at.y * 64 + e.at.x);
    // The arc that reached it is pulled in, and the charge around it gathers into the body.
    if (from) {
      arcs.add(wx(from.x), space.topY(from.x, from.y) + 0.12, wz(from.y), x, y, z, {
        pull: true,
        life: 0.4,
      });
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + jit.next();
      arcs.add(x + Math.cos(a) * 0.75, y - 0.3, z + Math.sin(a) * 0.75, x, y, z, {
        pull: true,
        life: 0.35,
        delay: i * 0.05,
      });
    }
    const k = sky.claim();
    for (let i = 0; i < n(14, 5); i++) {
      const a = jit.next() * Math.PI * 2;
      const r = jit.range(0.6, 0.9);
      spec.reset().at(x + Math.cos(a) * r, y + jit.signed(0.25), z + Math.sin(a) * r);
      spec.vel(-Math.cos(a) * r * 2.6, 0, -Math.sin(a) * r * 2.6);
      spec.color(C.charge);
      spec.glow = true;
      spec.e = 4 * k;
      spec.life = 0.36;
      spec.size = 0.035;
      spec.size1 = 0.01;
      spec.stretch = 0.04;
      particles.emit();
    }
  }
}
