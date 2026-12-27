/**
 * Hero casts: the wind-up (gather, sky dim), then the ability's own shape at impact
 * (`castImpact`), and `bigBlow` (a killing or heavy Bolt gets the bigger strike).
 */
import type { BattleState, Coord, GameEvent } from '../../rules/types';
import { C, type Rgb } from '../color';
import { LANCE_LIFE, RIME_LAND } from '../contact';
import { WINDUP } from '../durations';
import { MK, PULL, STILL, WEDGE } from '../marks';
import { WATER_Y } from '../space';
import { BOLT_STAFF_LIFE, DX, DY, GUST_LANE_LIFE } from './consts';
import type { FxCore } from './core';

export function mountCast(fx: FxCore): void {
  const { arcs, floor, jit, marks, n, particles, pulses, space, spec, wx, wz } = fx;
  fx.windup = windup;
  fx.castImpact = castImpact;
  fx.bigBlow = bigBlow;

  // ── hero actions: wind-up, then the ability's own shape (vfx7, feel7 §2b) ─────────────────

  /** The chest of a unit standing on `c`, world. */
  function chest(c: Coord): { x: number; y: number; z: number } {
    return { x: wx(c.x), y: floor(c) + 0.6, z: wz(c.y) };
  }

  /** Motes drawn in to (x, y, z) from a ring around it, arriving in `t` s. */
  function gather(x: number, y: number, z: number, count: number, c: Rgb, t: number, r = 0.8) {
    for (let i = 0; i < n(count, 3); i++) {
      const a = (i / count) * Math.PI * 2 + jit.signed(0.3);
      const rr = r * jit.range(0.8, 1.1);
      const sx = x + Math.cos(a) * rr;
      const sy = y + jit.range(-0.25, 0.35);
      const sz = z + Math.sin(a) * rr;
      spec.reset().at(sx, sy, sz);
      // A swirl: in towards the hero and a little round.
      spec.vel((x - sx) / t - Math.sin(a) * 1.2, (y - sy) / t, (z - sz) / t + Math.cos(a) * 1.2);
      spec.color(c);
      spec.glow = true;
      spec.e = 3.5;
      spec.life = t;
      spec.size = 0.06;
      spec.size1 = 0.03;
      spec.stretch = 0.03;
      particles.emit();
    }
  }

  /**
   * The wind-up (0–~170 ms, in the cast's own beat): the hero gathers their power in their own
   * colour and the target is marked. Bolt: charge crawls over Wren, a gold reticle closes on the
   * target, the sky draws a breath. Gust: wind drawn into Osric, his lane pulled pale toward him.
   * Rime: frost breath from Hesper drifting at the target, a small ice reticle.
   */
  function windup(e: Extract<GameEvent, { type: 'cast' }>): void {
    const u = fx.units.get(e.unit);
    const from = u ? { x: u.x, y: u.y } : e.target;
    fx.lastCast = { unit: e.unit, ability: e.ability, target: e.target, dir: e.dir, from };
    const T = WINDUP[e.ability] ?? 0.15;
    const h = chest(from);
    const tTop = space.topY(e.target.x, e.target.y);
    const tx = wx(e.target.x);
    const tz = wz(e.target.y);
    switch (e.ability) {
      case 'bolt': {
        pulses.add(h.x, h.y + 0.3, h.z, C.wren, 5, 2.6, T, 0.25);
        for (let i = 0; i < 4; i++) {
          const a = jit.next() * Math.PI * 2;
          arcs.add(
            h.x + Math.cos(a) * 0.3,
            h.y - 0.45,
            h.z + Math.sin(a) * 0.3,
            h.x - Math.cos(a) * 0.2,
            h.y + 0.55,
            h.z - Math.sin(a) * 0.2,
            // sync10: ambient (the wind-up never takes the governor's onset: the bolt that
            // follows 0.18 s later must, or it burned at FLASH_HELD, a trace, and read as "a
            // bloom at Wren, then the hit"); core keeps the crackle a visible line all the same.
            { life: 0.09, delay: i * 0.035, ambient: true, core: true },
          );
        }
        gather(h.x, h.y, h.z, 10, C.wren, T);
        marks.add(MK.ring, tx, tTop + 0.04, tz, C.wren, T + 0.05, { size: 0.85, size2: 0.4 });
        if (!fx.still) {
          fx.dimLeft = T + 0.1;
          fx.dimLen = T + 0.1;
        }
        return;
      }
      case 'gust':
      case 'draft': {
        // audio7 call point: `gust.inhale` belongs here (the cast cue; audio/cues.ts 'cast').
        pulses.add(h.x, h.y + 0.3, h.z, C.osric, 4, 2.4, T, 0.3);
        gather(h.x, h.y, h.z, 10, C.osric, T, 0.9);
        const dx = DX[e.dir];
        const dz = DY[e.dir];
        marks.add(MK.strip, h.x + dx * 0.45, floor(from), h.z + dz * 0.45, C.osric, T + 0.06, {
          size: 0.8,
          dx,
          dz,
          len: 2.4,
          alpha: 0.35,
          flags: PULL | (fx.still ? STILL : 0),
        });
        return;
      }
      case 'rime': {
        // audio7 call point: `rime.cast` (the cast cue; audio/cues.ts 'cast').
        pulses.add(h.x, h.y + 0.3, h.z, C.hesper, 4, 2.4, T, 0.3);
        gather(h.x, h.y, h.z, 8, C.hesper, T, 0.6);
        // Frost breath: pale motes drifting from her toward the target.
        for (let i = 0; i < n(10, 3); i++) {
          spec.reset().at(h.x + jit.signed(0.15), h.y + jit.signed(0.15), h.z + jit.signed(0.15));
          const k = jit.range(0.35, 0.7);
          spec.vel(((tx - h.x) / T) * k, jit.range(-0.1, 0.3), ((tz - h.z) / T) * k);
          spec.color(i % 2 ? C.ice : C.rime, 0.8);
          spec.e = 0.6;
          spec.life = T + 0.08;
          spec.size = 0.07;
          spec.size1 = 0.12;
          spec.drag = 1;
          particles.emit();
        }
        marks.add(MK.ring, tx, tTop + 0.04, tz, C.hesper, T + 0.05, { size: 0.7, size2: 0.35 });
        return;
      }
    }
  }

  /**
   * The beat after a cast: the ability's own shape, before the events' shared effects. Gust: a
   * lane of wind races out from Osric past everything it shoves (Headwind: a second, longer
   * blast; Crosswind's side lanes come with their pushes). Rime: a straight frost lance.
   */
  function castImpact(
    c: NonNullable<typeof fx.lastCast>,
    events: readonly GameEvent[],
    b: BattleState | null,
  ): void {
    const h = chest(c.from);
    if (c.ability === 'bolt') {
      // sync10 (critic9 P1: "no visible lightning line from Wren to the target"): the bolt
      // leaves her staff — a jagged line from the staff's tip to the target, hot for
      // ~BOLT_STAFF_LIFE. A `core` arc: the governor (flash.ts) may hold its bloom inside the
      // flash gap, but the line itself always draws (the sky stroke and its bloom still fall
      // on the target, landing at BOLT_GROW: the blow's contact).
      const tTop = space.topY(c.target.x, c.target.y);
      arcs.add(h.x, h.y + 0.55, h.z, wx(c.target.x), tTop + 0.35, wz(c.target.y), {
        life: BOLT_STAFF_LIFE,
        core: true,
      });
      return;
    }
    if (c.ability === 'gust' || c.ability === 'draft') {
      const dx = DX[c.dir];
      const dz = DY[c.dir];
      // The lane's reach: past the farthest unit it shoved, and at least a tile past the target.
      let reach = Math.abs(c.target.x - c.from.x) + Math.abs(c.target.y - c.from.y) + 0.6;
      let fy = Math.max(floor(c.from), floor(c.target));
      for (const e of events) {
        if (e.type !== 'push' || e.cause !== 'gust') continue;
        reach = Math.max(reach, Math.abs(e.to.x - c.from.x) + Math.abs(e.to.y - c.from.y) + 0.6);
        fy = Math.max(fy, floor(e.to));
      }
      const headwind = b?.upgrades.includes('headwind') ?? false;
      const opts = {
        size: 0.95,
        dx: c.ability === 'draft' ? -dx : dx,
        dz: c.ability === 'draft' ? -dz : dz,
        len: reach - 0.3,
        alpha: 0.8,
        // fx8: a wedge of wind that holds ~0.35 s, low-lit, under the units (not a glare on them).
        flags: WEDGE | (fx.still ? STILL : 0),
      };
      const sx = c.ability === 'draft' ? h.x + dx * reach : h.x + dx * 0.4;
      const sz = c.ability === 'draft' ? h.z + dz * reach : h.z + dz * 0.4;
      // audio7 call point: `gust.blast` lands with this strip (the first push/damage beat).
      marks.add(MK.strip, sx, fy, sz, C.osric, GUST_LANE_LIFE, opts);
      fx.galeStreak(h.x + dx * 0.8, fy, h.z + dz * 0.8, opts.dx, opts.dz, 8);
      if (headwind) {
        // Headwind: the second blast, a beat later and a tile longer.
        marks.add(MK.strip, sx, fy, sz, C.osric, GUST_LANE_LIFE, {
          ...opts,
          len: reach + 0.7,
          alpha: 0.6,
          delay: 0.16,
        });
      }
      // Osric's own cloak of wind: a puff flung off him the way he blew.
      fx.puff(h.x + dx * 0.4, h.y - 0.2, h.z + dz * 0.4, 5, C.gale, 0.45, 0.6, 0.16);
      return;
    }
    if (c.ability === 'rime') {
      const glacier = b?.upgrades.includes('glacier') ?? false;
      const lance = (t: Coord, delay: number) => {
        const ty = space.topY(t.x, t.y) + 0.1;
        marks.add(MK.lance, h.x, h.y + 0.1, h.z, C.hesper, LANCE_LIFE, {
          size: 0.16,
          dx: wx(t.x),
          ty,
          dz: wz(t.y),
          delay,
        });
      };
      lance(c.target, 0);
      // fx11 (kit11 lance): the beam runs on through the target to its full reach (4 tiles from
      // Hesper, or the board's edge), freezing the Drowned it passes.
      {
        let k = 4;
        while (k > 0 && !space.inside(c.from.x + DX[c.dir] * k, c.from.y + DY[c.dir] * k)) k--;
        const end = { x: c.from.x + DX[c.dir] * k, y: c.from.y + DY[c.dir] * k };
        const near = Math.abs(c.target.x - c.from.x) + Math.abs(c.target.y - c.from.y);
        if (k > near) {
          const tx0 = wx(c.target.x);
          const tz0 = wz(c.target.y);
          const ty0 = space.topY(c.target.x, c.target.y) + 0.35;
          marks.add(MK.lance, tx0, ty0, tz0, C.ice, LANCE_LIFE * 1.6, {
            size: 0.1,
            dx: wx(end.x),
            ty: space.topY(end.x, end.y) + 0.3,
            dz: wz(end.y),
            delay: RIME_LAND,
          });
        }
      }
      if (glacier && !fx.lanceNow) {
        const t2 = { x: c.target.x + DX[c.dir], y: c.target.y + DY[c.dir] };
        if (
          events.some(
            (e) => (e.type === 'freeze' || e.type === 'tile') && e.at.x === t2.x && e.at.y === t2.y,
          )
        )
          lance(t2, 0.07);
      }
      // Rime onto open water: the frost ring forms on the new ice.
      for (const e of events) {
        if (e.type === 'tile' && e.to === 'ice' && e.cause === 'rime') {
          marks.add(MK.frost, wx(e.at.x), WATER_Y, wz(e.at.y), C.ice, 1.1, { size: 0.55 });
        }
      }
    }
  }

  /** Is this strike's blow big enough to wash the whole sky (a boss, a 5+ kill: feel7 B1)? */
  function bigBlow(events: readonly GameEvent[], c: Coord): boolean {
    for (const e of events) {
      if (e.type === 'damage' && e.at.x === c.x && e.at.y === c.y) {
        if ((fx.units.get(e.unit)?.size ?? 1) > 1) return true;
        // Bolt hits for 3, so "3+" can't mean the base blow (every kill would wash). A big kill
        // is one past it: a shatter or Grounded-boosted kill (5+).
        if (e.amount >= 5 && e.hpAfter <= 0) return true;
      }
    }
    return false;
  }
}
