/**
 * Deaths: falls (and their far splash), shattered, sunk, boss and coin deaths, by cause.
 */
import { BLOWN_OUT, DEATH, FALL_TIP, isBossUnit } from '../../render/playback';
import type { GameEvent } from '../../rules/types';
import { C } from '../color';
import { SEA_Y } from '../space';
import { DX, DY } from './consts';
import type { FxCore } from './core';

export function mountDeaths(fx: FxCore): void {
  const {
    at,
    fellNow,
    floor,
    jit,
    n,
    particles,
    pushDir,
    pushSteps,
    shatterLand,
    shatteredNow,
    sky,
    space,
    spec,
    storm,
    wx,
    wz,
  } = fx;
  fx.fall = fall;
  fx.death = death;

  /**
   * death7, blown off (feel7 C1): the board's unit tumbles out along its shove (render/playback
   * `fallAt`); fx sends it off with a gale streak and catches it with a big far splash where it
   * meets the sea, and a ring that spreads there.
   */
  function fall(e: Extract<GameEvent, { type: 'fall' }>): void {
    const d = pushDir.get(e.unit);
    const dx = d ? DX[d] : 0;
    const dy = d ? DY[d] : 0;
    let ox = dx;
    let oy = dy;
    // Into a hole in the board it drops straight through (the board does the same).
    const hole = space.inside(e.at.x + ox, e.at.y + oy);
    if (hole) {
      ox = 0;
      oy = 0;
    }
    // The board's tumble starts once its shove steps are done (durations `pushStep` each).
    const after = pushSteps.get(e.unit) ?? 0;
    // fall9: it tips off the lip (the near edge of the chasm tile) along the shove.
    const lipX = wx(e.at.x - dx * 0.5);
    const lipZ = wz(e.at.y - dy * 0.5);
    const lipY = space.floorY(e.at.x - dx, e.at.y - dy);
    at(after + DEATH.blown * FALL_TIP * 0.5, () => {
      fx.puff(lipX, lipY + 0.02, lipZ, 5, C.bone, 0.4, 0.8, 0.14);
    });
    if (!hole) {
      // Off the board's edge: a gale streak sends it out, the sea catches it with a splash.
      const lx = wx(e.at.x + ox * BLOWN_OUT);
      const lz = wz(e.at.y + oy * BLOWN_OUT);
      at(after, () => fx.galeStreak(lipX, lipY, lipZ, ox, oy, 8));
      at(after + DEATH.blown - 0.02, () => {
        fx.splash(lx, SEA_Y, lz, true);
        fx.droplets(lx, SEA_Y, lz, 18, 4.4);
        fx.ring(lx, SEA_Y, lz, 0.9, C.whitewash, 0.6);
      });
      return;
    }
    // Down a hole: the black floor hides any splash, so the fall is the body going dark
    // (playback) and a few dark motes and grit dropping with it into the void.
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    at(after + DEATH.blown * FALL_TIP, () => {
      for (let i = 0; i < n(10, 4); i++) {
        spec
          .reset()
          .at(
            x - dx * 0.25 + jit.signed(0.2),
            lipY + jit.range(-0.05, 0.2),
            z - dy * 0.25 + jit.signed(0.2),
          );
        spec.vel(jit.signed(0.3), -jit.range(1.5, 3), jit.signed(0.3));
        spec.color(i % 2 ? C.slate : C.outline, 0.85);
        spec.life = 0.45;
        spec.size = 0.05;
        spec.size1 = 0.02;
        spec.grav = 6;
        spec.floor = SEA_Y;
        particles.emit();
      }
    });
  }

  /**
   * death7, shattered (feel7 C1/B3): the body is gone in two frames; big ice chunks fly and bounce,
   * glints sparkle, and a frost film stays on the floor a moment.
   */
  function shatterDeath(x: number, y: number, z: number, k = 1): void {
    // Big chunks, a third of them a deeper tide blue so they read against a pale board or a
    // bolt's glare (the first shots had all-white chunks that vanished under the strike).
    for (let i = 0; i < n(10, 6); i++) {
      const a = (i / 10) * Math.PI * 2 + jit.signed(0.3);
      const sp = jit.range(1.5, 2.6);
      spec.reset().at(x + Math.cos(a) * 0.1, y + jit.range(0.25, 0.55), z + Math.sin(a) * 0.1);
      spec.vel(Math.cos(a) * sp, jit.range(2.4, 3.8), Math.sin(a) * sp);
      spec.color(i % 3 === 0 ? C.tide : i % 2 ? C.ice : C.rime, 1);
      spec.e = i % 3 === 1 ? 0.6 : 0.15;
      spec.life = jit.range(0.9, 1.2);
      spec.size = jit.range(0.2, 0.27);
      spec.size1 = 0.13;
      spec.grav = 11;
      spec.drag = 0.6;
      spec.floor = y + 0.02;
      particles.emit();
    }
    for (let i = 0; i < n(k < 1 ? 7 : 20, 3); i++) {
      spec.reset().at(x + jit.signed(0.2), y + jit.range(0.2, 0.7), z + jit.signed(0.2));
      spec.vel(jit.signed(2.6), jit.range(0.6, 2.4), jit.signed(2.6));
      spec.color(C.rime, 1);
      spec.glow = true;
      spec.e = jit.range(3, 5) * k;
      spec.life = jit.range(0.25, 0.5);
      spec.size = 0.035;
      spec.size1 = 0.005;
      spec.grav = 4;
      spec.drag = 2;
      particles.emit();
    }
    // The frost film: a pale disc on the floor that lasts ~1.5 s.
    spec.reset().at(x, y + 0.015, z);
    spec.color(C.ice, 0.55);
    spec.life = 1.5;
    spec.size = 0.75;
    spec.size1 = 0.85;
    spec.flat = 0.03;
    particles.emit();
  }

  /**
   * death7, sunk (feel7 C1): a brine whirl spirals in while the body slumps and turns down
   * (playback `dieAt`), a splash ring, then a pop of bubbles as it goes under.
   */
  function sunkDeath(x: number, y: number, z: number, k: number): void {
    const N = n(10 * k, 6);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = 0.42 * k;
      spec.reset().at(x + Math.cos(a) * r, y + 0.03 + jit.range(0, 0.05), z + Math.sin(a) * r);
      // Tangential plus inward: a spiral that closes on the body as the drag bleeds it.
      const t = 2.4 * k;
      spec.vel(-Math.sin(a) * t - Math.cos(a) * 0.9, 0, Math.cos(a) * t - Math.sin(a) * 0.9);
      spec.color(i % 2 ? C.tide : C.gale, 0.75);
      spec.life = 0.55;
      spec.size = 0.07;
      spec.size1 = 0.03;
      spec.stretch = 0.05;
      spec.flat = 0.3;
      spec.drag = 2.2;
      particles.emit();
    }
    fx.ring(x, y, z, 0.55 * k, C.gale, 0.6);
    at(0.3, () => {
      for (let i = 0; i < n(6 * k, 3); i++) {
        spec.reset().at(x + jit.signed(0.18 * k), y + 0.02, z + jit.signed(0.18 * k));
        spec.vel(jit.signed(0.25), jit.range(0.8, 1.5), jit.signed(0.25));
        spec.color(C.gale, 0.8);
        spec.e = 0.2;
        spec.life = jit.range(0.25, 0.4);
        spec.size = jit.range(0.04, 0.07);
        spec.size1 = 0.09;
        particles.emit();
      }
      fx.droplets(x, y, z, 6 * k, 1.8);
    });
  }

  /**
   * death7, a boss down (feel7 C3): three staggered bursts with the board's kicks, a sheet of
   * sky light (through the flash governor), and a whirlpool that opens under it as it sinks.
   */
  function bossDeath(x: number, y: number, z: number): void {
    const bursts = [0, 0.18, 0.36];
    for (let b = 0; b < bursts.length; b++) {
      at(bursts[b]!, () => {
        const ox = jit.signed(0.5);
        const oz = jit.signed(0.5);
        fx.sparks(x + ox, y + 0.8, z + oz, 26, 3.4, 3);
        fx.chips(x + ox, y + 0.9, z + oz, 10, C.drownedBody, 2.2);
        fx.puff(x + ox, y + 0.4, z + oz, 6, C.slate, 0.5, 1.4, 0.26);
        fx.splash(x + ox, y, z + oz, true);
      });
    }
    at(0.4, () => {
      storm.sheetNow(0.6);
      coinBurst(x, y + 0.9, z, 3);
    });
    // The whirlpool: rings of brine spiralling in, four waves over 0.8 s.
    for (let w = 0; w < 4; w++) at(0.4 + w * 0.2, () => sunkDeath(x, y, z, 2.4 - w * 0.3));
  }

  /** Lamp-gold sparks up off a kill, like a coin pop (D-032). */
  function coinBurst(x: number, y: number, z: number, k: number): void {
    for (let i = 0; i < n(16 * k, 6); i++) {
      const a = (i / 16) * Math.PI * 2;
      spec.reset().at(x, y, z);
      spec.vel(
        Math.cos(a) * jit.range(1.2, 2.2) * k,
        jit.range(2.2, 3.6),
        Math.sin(a) * jit.range(1.2, 2.2) * k,
      );
      spec.color(i % 3 === 0 ? C.bone : C.lamp, 1);
      spec.life = jit.range(0.45, 0.7);
      spec.size = 0.06;
      spec.size1 = 0.01;
      spec.stretch = 0.04;
      spec.drag = 2.5;
      spec.grav = 6;
      spec.glow = true;
      particles.emit();
    }
  }

  function death(e: Extract<GameEvent, { type: 'death' }>): void {
    const { x, z, big } = fx.unitCentre(e.unit, e.at);
    const y = floor(e.at);
    const k = big ? 2 : 1;
    if (e.side === 'drowned' && (big || isBossUnit({ size: 1, def: e.def }))) {
      bossDeath(x, y, z);
      return;
    }
    if (fellNow.has(e.unit)) return;
    if (e.side === 'drowned' && shatteredNow.has(e.unit)) {
      // fx8: with the board's shattered death (render/playback: its land + 0.03 s).
      const land = shatterLand.get(e.unit) ?? 0;
      // Its glints are a light transient: claimed now, with the blow (flash.ts), burnt at land.
      const g = sky.claim();
      const go = () => {
        coinBurst(x, y + 0.45, z, 1);
        shatterDeath(x, y, z, g);
      };
      if (land > 0) at(land + 0.01, go);
      else go();
      return;
    }
    if (e.side === 'drowned') {
      sunkDeath(x, y, z, k);
      // Juice (D-032): a burst of lamp-gold sparks flies up off the kill, like a coin pop.
      for (let i = 0; i < n(16 * k, 6); i++) {
        const a = (i / 16) * Math.PI * 2;
        spec.reset().at(x, y + 0.45, z);
        spec.vel(
          Math.cos(a) * jit.range(1.2, 2.2) * k,
          jit.range(2.2, 3.6),
          Math.sin(a) * jit.range(1.2, 2.2) * k,
        );
        spec.color(i % 3 === 0 ? C.bone : C.lamp, 1);
        spec.life = jit.range(0.45, 0.7);
        spec.size = 0.06;
        spec.size1 = 0.01;
        spec.stretch = 0.04;
        spec.drag = 2.5;
        spec.grav = 6;
        spec.glow = true;
        particles.emit();
      }
      // Dissolve to brine: shell and body slump and spread into the water, the eyes go out.
      for (let i = 0; i < n(18 * k, 6); i++) {
        spec
          .reset()
          .at(x + jit.signed(0.3 * k), y + jit.range(0.05, 0.35), z + jit.signed(0.3 * k));
        spec.vel(jit.signed(0.8), jit.range(-0.4, 0.3), jit.signed(0.8));
        spec.color(i % 3 === 0 ? C.bone : C.drownedBody, 0.9);
        spec.life = jit.range(0.6, 1);
        spec.size = jit.range(0.08, 0.14);
        spec.size1 = 0.02;
        spec.flat = 0.6;
        spec.drag = 2;
        spec.grav = 1.2;
        spec.floor = y - 0.05;
        particles.emit();
      }
      // The brine puddle: a tide film spreading out and sinking away.
      for (let i = 0; i < n(10 * k, 4); i++) {
        const a = (i / 10) * Math.PI * 2;
        spec.reset().at(x, y + 0.012, z);
        spec.vel(Math.cos(a) * 0.9 * k, 0, Math.sin(a) * 0.9 * k);
        spec.color(C.tide, 0.55);
        spec.life = 1.1;
        spec.size = 0.22;
        spec.size1 = 0.32;
        spec.flat = 0.06;
        spec.drag = 3.5;
        particles.emit();
      }
    } else {
      fx.puff(x, y + 0.2, z, 10, C.bone, 0.5, 0.7, 0.16);
    }
  }
}
