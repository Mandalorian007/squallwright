/**
 * Gust and pushes: the wind's wedge, hurl launch and steps, the slide of each push step, edge
 * slams, braced units, bumps into walls and units, and the Anchor's chain pull.
 */
import { TIMING } from '../../render/playback';
import type { GameEvent } from '../../rules/types';
import { C } from '../color';
import { BUMP_CONTACT, HURL_CONTACT } from '../contact';
import { isHurl, pushStep, shoveLean } from '../durations';
import { MK, STILL, WEDGE } from '../marks';
import { WATER_Y } from '../space';
import { DX, DY } from './consts';
import type { FxCore } from './core';

export function mountGust(fx: FxCore): void {
  const {
    at,
    bumpFx,
    dragged,
    floor,
    jit,
    marks,
    n,
    overlays,
    particles,
    pushFx,
    sky,
    space,
    spec,
    wx,
    wz,
  } = fx;
  fx.push = push;
  fx.slamFx = slamFx;
  fx.edgeSlam = edgeSlam;
  fx.bump = bump;

  function push(e: Extract<GameEvent, { type: 'push' }>, steps: number): void {
    // fx8: each step waits for the unit's earlier steps this group (the board slides them one
    // after another), and a hero's first shove slides longer (durations `pushStep`).
    const t0 = pushFx.get(e.unit);
    const dur = pushStep(e.cause, t0 === undefined, steps);
    // fall9: a hero's shove braces first (durations `shoveLean`); the slide's fx wait for it.
    const lean = shoveLean(e.cause, t0 === undefined);
    pushFx.set(e.unit, (t0 ?? 0) + dur);
    const start = (t0 ?? 0) + lean;
    if (isHurl(e.cause)) {
      // fx11 (kit11 hurl): the brace, then a fast flight with a teal wind trail.
      if (lean > 0) braceGust(e);
      if (t0 === undefined) hurlLaunch(e, start, steps, dur - lean);
      at(start, () => hurlStep(e, dur - lean));
      return;
    }
    if (lean > 0) braceGust(e);
    if (start > 0) at(start, () => pushStep0(e, dur - lean));
    else pushStep0(e, dur);
  }

  /**
   * hurl12 (critic11 P1 "the throw doesn't read"): as the brace gives, a launch puff (a burst of
   * dust and teal wind thrown back off the unit's heels, a ground ring) and a bright teal band laid
   * down the whole flight path, its spine racing ahead with the unit (`steps` tiles of `tile` s).
   */
  function hurlLaunch(
    e: Extract<GameEvent, { type: 'push' }>,
    start: number,
    steps: number,
    tile: number,
  ): void {
    const x = wx(e.from.x);
    const z = wz(e.from.y);
    const y = floor(e.from);
    const dx = DX[e.dir];
    const dz = DY[e.dir];
    at(start, () => {
      fx.puff(x - dx * 0.2, y + 0.02, z - dz * 0.2, 10, C.bone, 0.6, 1.3, 0.18);
      fx.ring(x, y, z, 0.6, C.osric, 0.7);
      for (let i = 0; i < n(10, 4); i++) {
        spec.reset().at(x + jit.signed(0.15), y + jit.range(0.1, 0.5), z + jit.signed(0.15));
        spec.vel(
          -dx * jit.range(1.4, 2.6) + jit.signed(0.6),
          jit.range(0.2, 0.9),
          -dz * jit.range(1.4, 2.6) + jit.signed(0.6),
        );
        spec.color(i % 3 === 0 ? C.gale : C.osric, 0.95);
        spec.life = jit.range(0.25, 0.4);
        spec.size = 0.08;
        spec.size1 = 0.02;
        spec.stretch = 0.1;
        spec.drag = 3;
        particles.emit();
      }
    });
    // The band's spine reaches its end at 30% of its life (marks `strip`): with the unit.
    const flight = tile * steps;
    marks.add(MK.strip, x, Math.max(y, floor(e.to)), z, C.osric, Math.max(0.55, flight / 0.3), {
      size: 0.42,
      dx,
      dz,
      len: steps + 0.3,
      alpha: 0.9,
      flags: fx.still ? STILL : 0,
      delay: start,
    });
  }

  /**
   * fx11 (kit11 hurl): one tile of a hurl's flight. A ribbon of Osric's teal wind streams off the
   * unit along its path (matte motes, not light: the slam is the flash), pale gale streaks race
   * past it, and water or ice it crosses throws spray. No landing dust: it doesn't land.
   */
  function hurlStep(e: Extract<GameEvent, { type: 'push' }>, dur: number): void {
    const fx0 = wx(e.from.x);
    const fz0 = wz(e.from.y);
    const tx = wx(e.to.x);
    const tz = wz(e.to.y);
    const fy = floor(e.from);
    const ty = floor(e.to);
    const dx = DX[e.dir];
    const dz = DY[e.dir];
    // hurl12: denser, bigger and more opaque (critic11: the trail barely read).
    const N = n(16, 6);
    for (let i = 0; i < N; i++) {
      const k = i / N;
      at(dur * k, () => {
        spec
          .reset()
          .at(
            fx0 + (tx - fx0) * k + jit.signed(0.08),
            fy + (ty - fy) * k + jit.range(0.25, 0.65),
            fz0 + (tz - fz0) * k + jit.signed(0.08),
          );
        spec.vel(-dx * 0.6 + jit.signed(0.2), jit.range(0, 0.25), -dz * 0.6 + jit.signed(0.2));
        spec.color(i % 4 === 0 ? C.gale : C.osric, 0.95);
        spec.e = 0.6;
        spec.life = jit.range(0.35, 0.5);
        spec.size = 0.12;
        spec.size1 = 0.03;
        spec.stretch = 0.14;
        spec.drag = 2;
        particles.emit();
      });
    }
    fx.galeStreak(fx0, fy, fz0, dx, dz, 4);
    const k = space.kind(e.to.x, e.to.y);
    if (k === 'water') at(dur * 0.5, () => fx.droplets(tx, WATER_Y, tz, 10, 2.4));
    else if (k === 'ice') at(dur * 0.5, () => fx.shards(tx, ty, tz, 6, 1.2));
    else if (k === 'chasm') {
      const lx = fx0 + (tx - fx0) * 0.5;
      const lz = fz0 + (tz - fz0) * 0.5;
      at(dur * 0.7, () => {
        fx.puff(lx, fy + 0.02, lz, 8, C.bone, 0.5, 1.2, 0.17);
        fx.chips(lx, fy + 0.05, lz, 5, C.slate, 1.2);
      });
    }
  }

  /**
   * fx11 (kit11 hurl): the slam where a thrown unit stops, at (x, y, z) between it and what
   * stopped it, along (dx, dz): a burst of dust and chips thrown back along the throw, a ring of
   * dust spreading on the ground, and a white contact star (claimed from the flash governor).
   */
  function slamFx(x: number, y: number, z: number, dx: number, dz: number): void {
    fx.puff(x, y - 0.2, z, 14, C.bone, 0.6, 1.6, 0.2);
    fx.chips(x, y, z, 10, C.slate, 2);
    fx.ring(x, y - 0.24, z, 0.85, C.bone, 0.6);
    for (let i = 0; i < n(8, 3); i++) {
      spec.reset().at(x, y + jit.range(-0.1, 0.25), z);
      spec.vel(
        -dx * jit.range(1.5, 3) + jit.signed(1.2),
        jit.range(0.4, 1.6),
        -dz * jit.range(1.5, 3) + jit.signed(1.2),
      );
      spec.color(C.osric, 0.9);
      spec.life = jit.range(0.25, 0.4);
      spec.size = 0.05;
      spec.size1 = 0.01;
      spec.stretch = 0.08;
      spec.grav = 4;
      particles.emit();
    }
    const k = sky.claim();
    if (!fx.still)
      marks.add(MK.star, x, y + 0.15, z, C.whitewash, 0.16, { size: 0.75, alpha: 0.8 * k });
  }

  /**
   * fx11 (kit11 hurl, R-6.7 "the storm wall"): a unit thrown into the board's edge. The rim lights
   * along that side in Osric's teal (a wind wall rising where it hit) and the slam bursts there.
   */
  function edgeSlam(e: Extract<GameEvent, { type: 'pushEdge' }>): void {
    const t = (pushFx.get(e.unit) ?? 0) + HURL_CONTACT;
    const dx = DX[e.dir];
    const dz = DY[e.dir];
    const x = wx(e.at.x + dx * 0.5);
    const z = wz(e.at.y + dz * 0.5);
    const y = floor(e.at) + 0.25;
    bumpFx.set(e.at.x + e.at.y * 64, t);
    at(t, () => {
      slamFx(x, y, z, dx, dz);
      // The wall: a band of teal wind standing up along this edge of the board, then a sheet of
      // gale streaks running up it.
      overlays.stormWall(e.at.x, e.at.y, dx, dz);
      for (let i = 0; i < n(10, 4); i++) {
        const along = jit.signed(1.2);
        spec.reset().at(x + (dz !== 0 ? along : 0), y - 0.2, z + (dx !== 0 ? along : 0));
        spec.vel(jit.signed(0.2), jit.range(2.5, 4), jit.signed(0.2));
        spec.color(i % 2 ? C.osric : C.gale, 0.7);
        spec.life = jit.range(0.3, 0.5);
        spec.size = 0.03;
        spec.size1 = 0.01;
        spec.stretch = 0.16;
        particles.emit();
      }
    });
  }

  /**
   * fall9: the wind hits the target before it slides: a few gale streaks break against its
   * windward side while it braces (playback leans it back and squats it).
   */
  function braceGust(e: Extract<GameEvent, { type: 'push' }>): void {
    const x = wx(e.from.x) - DX[e.dir] * 0.35;
    const z = wz(e.from.y) - DY[e.dir] * 0.35;
    const y = floor(e.from);
    for (let i = 0; i < n(6, 3); i++) {
      spec
        .reset()
        .at(
          x - DX[e.dir] * jit.range(0.1, 0.4),
          y + jit.range(0.15, 0.7),
          z - DY[e.dir] * jit.range(0.1, 0.4),
        );
      spec.vel(
        DX[e.dir] * 2.2 + jit.signed(0.4),
        jit.signed(0.3),
        DY[e.dir] * 2.2 + jit.signed(0.4),
      );
      spec.color(C.gale, 0.5);
      spec.life = 0.14;
      spec.size = 0.025;
      spec.size1 = 0.01;
      spec.stretch = 0.14;
      particles.emit();
    }
  }

  function pushStep0(e: Extract<GameEvent, { type: 'push' }>, dur: number): void {
    const fx0 = wx(e.from.x);
    const fz0 = wz(e.from.y);
    const tx = wx(e.to.x);
    const tz = wz(e.to.y);
    const fy = floor(e.from);
    const hero = dur > TIMING.pushPerTile;
    if (hero) {
      // fx8: the shove's dust trail: puffs kicked up under the unit as it slides, tile to tile.
      const ty = floor(e.to);
      for (let i = 1; i <= 3; i++) {
        const k = i / 4;
        at(dur * k, () =>
          fx.puff(
            fx0 + (tx - fx0) * k,
            fy + (ty - fy) * k + 0.02,
            fz0 + (tz - fz0) * k,
            3,
            C.bone,
            0.42,
            0.5,
            0.12,
          ),
        );
      }
    }
    // The push trail: low streaks behind the unit, gale-pale when the wind did it.
    const windy = e.cause === 'gust' || e.cause === 'crosswind' || e.cause === 'weather';
    const c = windy ? C.gale : C.bone;
    for (let i = 0; i < n(8, 3); i++) {
      const k = i / 8;
      spec.reset().at(fx0 + (tx - fx0) * k, fy + jit.range(0.05, 0.3), fz0 + (tz - fz0) * k);
      spec.vel(DX[e.dir] * 1.5, 0, DY[e.dir] * 1.5);
      spec.color(c, windy ? 0.45 : 0.3);
      spec.life = jit.range(0.25, 0.4);
      spec.size = 0.02;
      spec.size1 = 0.01;
      spec.stretch = 0.18;
      particles.emit();
    }
    if (windy) fx.galeStreak(fx0, fy, fz0, DX[e.dir], DY[e.dir], 6);
    if (e.cause === 'drag') {
      dragged.add(e.unit);
      chainPull(fx0, fy, fz0, DX[e.dir], DY[e.dir]);
      // Dust where it lands, scraped up by the drag.
      at(0.12, () => fx.puff(tx, floor(e.to), tz, 6, C.bone, 0.4, 0.9, 0.14));
    } else dragged.delete(e.unit);
    fx.puff(fx0, fy, fz0, 3, C.bone, 0.3, 0.4, 0.12);
    const k = space.kind(e.to.x, e.to.y);
    if (k === 'chasm') {
      // fall9: into a chasm the board stops it at the lip (playback); the dust kicks up there,
      // on the ground it scrapes off, not down in the void where the black floor hides it.
      const lx = fx0 + (tx - fx0) * 0.5;
      const lz = fz0 + (tz - fz0) * 0.5;
      at(dur * 0.7, () => {
        fx.puff(lx, fy + 0.02, lz, 8, C.bone, 0.5, 1.2, 0.17);
        fx.chips(lx, fy + 0.05, lz, 5, C.slate, 1.2);
      });
    } else if (k === 'water') at(dur * 0.88, () => fx.splash(tx, WATER_Y, tz, true));
    else if (e.cause !== 'drag' && k !== 'ice') {
      // vfx7: the shove lands — a skid of dust kicked up where it stops (feel7 A5 follow-through).
      const ty = floor(e.to);
      at(dur * 0.76, () => {
        fx.puff(tx, ty + 0.02, tz, 7, C.bone, 0.5, 1.1, 0.17);
        fx.ring(tx, ty, tz, 0.45, C.bone, 0.4);
      });
    }
    // Crosswind: Osric's side gusts, each its own lane of wind out from his flank.
    if (e.cause === 'crosswind') {
      const fyy = Math.max(fy, floor(e.to));
      marks.add(MK.strip, fx0 - DX[e.dir] * 0.5, fyy, fz0 - DY[e.dir] * 0.5, C.osric, 0.45, {
        size: 0.75,
        dx: DX[e.dir],
        dz: DY[e.dir],
        len: 2.1,
        alpha: 0.65,
        flags: WEDGE | (fx.still ? STILL : 0),
        delay: 0.04,
      });
    }
  }

  function bump(e: Extract<GameEvent, { type: 'bump' }>): void {
    const mx = wx(e.at.x + DX[e.dir] * 0.5);
    const mz = wz(e.at.y + DY[e.dir] * 0.5);
    const y = floor(e.at) + 0.25;
    // sync10: the bump starts after the unit's slide this group (as on the board), and meets
    // its wall at BUMP_CONTACT into it (fx/contact).
    const t = (pushFx.get(e.unit) ?? 0) + (fx.hurlNow ? HURL_CONTACT : BUMP_CONTACT);
    bumpFx.set(e.at.x + e.at.y * 64, t);
    bumpFx.set(e.into.at.x + e.into.at.y * 64, t);
    if (fx.hurlNow) {
      // fx11: a hurl's slam (into a unit, a rock, a house): the big burst, and the crack.
      at(t, () => {
        slamFx(mx, y, mz, DX[e.dir], DY[e.dir]);
        const into = e.into.kind === 'tile' ? floor(e.into.at) : floor(e.at);
        marks.add(MK.crack, mx, Math.max(into, floor(e.at)), mz, C.char, 1.5, { size: 1.2 });
      });
      return;
    }
    // vfx7: a slam, not a nudge — at contact (the lurch's peak): a burst of dust and chips, a
    // white star where they meet, and a crack left in the ground at the wall's foot.
    at(t, () => {
      fx.puff(mx, y - 0.2, mz, 10, C.bone, 0.55, 1.4, 0.17);
      fx.chips(mx, y, mz, 8, C.slate, 1.6);
      if (!fx.still)
        marks.add(MK.star, mx, y + 0.15, mz, C.whitewash, 0.14, { size: 0.5, alpha: 0.6 });
      const into = e.into.kind === 'tile' ? floor(e.into.at) : floor(e.at);
      marks.add(MK.crack, mx, Math.max(into, floor(e.at)), mz, C.char, 1.5, { size: 1.1 });
    });
    // A bump at the end of the Anchor's chain (bump has no cause: the push before it had 'drag').
    if (dragged.has(e.unit)) {
      dragged.delete(e.unit);
      fx.chips(mx, y + 0.1, mz, 6, C.outline, 1.6);
    }
  }

  /**
   * The Anchor's chain (push cause 'drag'): a taut run of dark links from the dragged unit back
   * the way it is pulled, sliding with it. Iron and slate, never lit.
   */
  function chainPull(x: number, y: number, z: number, dx: number, dz: number): void {
    const links = n(14, 6);
    for (let i = 0; i < links; i++) {
      const d = 0.15 + (i / links) * 2.4;
      spec
        .reset()
        .at(
          x + dx * d + jit.signed(0.02),
          y + 0.32 + jit.signed(0.015),
          z + dz * d + jit.signed(0.02),
        );
      spec.vel(dx * 3.2, 0, dz * 3.2);
      spec.color(i % 2 ? C.outline : C.slate, 0.95);
      spec.life = 0.28 + i * 0.006;
      spec.size = 0.045;
      spec.size1 = 0.035;
      spec.stretch = 0.05;
      spec.drag = 4;
      particles.emit();
    }
  }
}
