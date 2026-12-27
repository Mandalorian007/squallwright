/**
 * Particle emitters, allocation-free (they fill the pool's spec): sparks, puffs, droplets,
 * rings, splashes, shards, chips, gale streaks, smoke; and `unitCentre`, where a unit stands.
 */
import type { Coord } from '../../rules/types';
import { C, type Rgb } from '../color';
import type { FxCore } from './core';

export function mountEmitters(fx: FxCore): void {
  const { jit, n, particles, spec, wx, wz } = fx;
  fx.sparks = sparks;
  fx.puff = puff;
  fx.droplets = droplets;
  fx.ring = ring;
  fx.splash = splash;
  fx.shards = shards;
  fx.chips = chips;
  fx.galeStreak = galeStreak;
  fx.unitCentre = unitCentre;
  fx.smoke = smoke;

  // ── emitters (allocation-free: they fill the pool's spec) ──────────────────────────────────

  /**
   * `k`: the flash governor's strength for this burst (1, or `FLASH_HELD` inside the gap: a
   * third of the sparks, barely glowing, so they add no fresh flash).
   */
  function sparks(x: number, y: number, z: number, count: number, speed = 3, up = 2, k = 1): void {
    for (let i = 0; i < n(k < 1 ? count / 3 : count, 3); i++) {
      spec.reset().at(x, y, z);
      spec.vel(jit.signed(speed), jit.range(0.3, 1) * up + 0.5, jit.signed(speed));
      spec.color(C.charge);
      spec.glow = true;
      spec.e = jit.range(3, 6) * k;
      spec.life = jit.range(0.18, 0.42);
      spec.size = 0.03;
      spec.size1 = 0.01;
      spec.grav = 7;
      spec.drag = 1.5;
      spec.stretch = 0.03;
      particles.emit();
    }
  }

  function puff(
    x: number,
    y: number,
    z: number,
    count: number,
    c: Rgb,
    a: number,
    spread = 0.9,
    size = 0.16,
  ): void {
    for (let i = 0; i < n(count, 2); i++) {
      spec.reset().at(x + jit.signed(0.12), y + jit.range(0, 0.06), z + jit.signed(0.12));
      spec.vel(jit.signed(spread), jit.range(0.2, 0.7), jit.signed(spread));
      spec.color(c, a);
      spec.life = jit.range(0.45, 0.8);
      spec.size = size * jit.range(0.6, 1);
      spec.size1 = size * 1.8;
      spec.drag = 2.6;
      spec.grav = -0.15;
      particles.emit();
    }
  }

  function droplets(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    c: Rgb = C.gale,
  ): void {
    for (let i = 0; i < n(count, 3); i++) {
      spec.reset().at(x + jit.signed(0.1), y + 0.02, z + jit.signed(0.1));
      spec.vel(jit.signed(speed * 0.5), jit.range(0.6, 1) * speed, jit.signed(speed * 0.5));
      spec.color(c, 0.85);
      spec.life = 1.2;
      spec.size = jit.range(0.025, 0.045);
      spec.size1 = 0.02;
      spec.grav = 9;
      spec.stretch = 0.025;
      spec.floor = y - 0.02;
      particles.emit();
    }
  }

  function ring(x: number, y: number, z: number, radius: number, c: Rgb, a: number): void {
    const N = n(14, 6);
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * Math.PI * 2;
      spec.reset().at(x + Math.cos(ang) * 0.12, y + 0.01, z + Math.sin(ang) * 0.12);
      spec.vel(Math.cos(ang) * radius * 2, 0, Math.sin(ang) * radius * 2);
      spec.color(c, a);
      spec.life = 0.55;
      spec.size = 0.06;
      spec.size1 = 0.03;
      spec.flat = 0.25;
      spec.drag = 3.2;
      particles.emit();
    }
  }

  function splash(x: number, y: number, z: number, big: boolean): void {
    droplets(x, y, z, big ? 22 : 10, big ? 3.2 : 2.2);
    ring(x, y, z, big ? 0.6 : 0.4, C.gale, 0.55);
    puff(x, y, z, big ? 4 : 2, C.gale, 0.25, 0.5, 0.2);
  }

  function shards(x: number, y: number, z: number, count: number, out: number): void {
    for (let i = 0; i < n(count, 4); i++) {
      spec.reset().at(x + jit.signed(0.2), y + jit.range(0, 0.4), z + jit.signed(0.2));
      spec.vel(jit.signed(out), jit.range(0.5, 2), jit.signed(out));
      spec.color(i % 3 === 0 ? C.rime : C.ice, 0.9);
      spec.e = i % 3 === 0 ? 0.35 : 0;
      spec.life = jit.range(0.35, 0.7);
      spec.size = jit.range(0.04, 0.08);
      spec.size1 = 0.01;
      spec.grav = 8;
      spec.drag = 1;
      particles.emit();
    }
  }

  function chips(x: number, y: number, z: number, count: number, c: Rgb, speed: number): void {
    for (let i = 0; i < n(count, 3); i++) {
      spec.reset().at(x + jit.signed(0.15), y, z + jit.signed(0.15));
      spec.vel(jit.signed(speed), jit.range(1, 2.6), jit.signed(speed));
      spec.color(c, 1);
      spec.life = jit.range(0.5, 0.9);
      spec.size = jit.range(0.04, 0.07);
      spec.size1 = 0.03;
      spec.grav = 9;
      spec.floor = y - 0.6;
      particles.emit();
    }
  }

  /** Long pale streaks blown across the board (gust). */
  function galeStreak(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    count: number,
  ): void {
    for (let i = 0; i < n(count, 2); i++) {
      spec.reset().at(x + jit.signed(0.4), y + jit.range(0.1, 0.7), z + jit.signed(0.4));
      const s = jit.range(5, 8);
      spec.vel(vx * s, jit.signed(0.15), vz * s);
      spec.color(C.gale, jit.range(0.25, 0.5));
      spec.life = jit.range(0.35, 0.6);
      spec.size = 0.018;
      spec.size1 = 0.014;
      spec.stretch = 0.12;
      particles.emit();
    }
  }

  // ── events ─────────────────────────────────────────────────────────────────────────────────

  function unitCentre(id: string, c: Coord): { x: number; z: number; big: boolean } {
    const u = fx.units.get(id);
    const big = u?.size === 2;
    return { x: big ? wx(c.x + 0.5) : wx(c.x), z: big ? wz(c.y + 0.5) : wz(c.y), big };
  }

  function smoke(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < n(count, 2); i++) {
      spec.reset().at(x + jit.signed(0.15), y, z + jit.signed(0.15));
      spec.vel(jit.signed(0.15), jit.range(0.5, 0.9), jit.signed(0.15));
      spec.color(C.slate, 0.55);
      spec.life = jit.range(0.7, 1);
      spec.size = 0.14;
      spec.size1 = 0.34;
      spec.drag = 1.2;
      particles.emit();
    }
  }
}
