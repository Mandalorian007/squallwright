/**
 * The boss: phase change and surfacing.
 */
import type { GameEvent } from '../../rules/types';
import { C } from '../color';
import { FLASH_GAP } from '../flash';
import type { FxCore } from './core';

export function mountBoss(fx: FxCore): void {
  const { at, bolts, floor, jit, n, overlays, particles, space, spec, storm, wx, wz } = fx;
  fx.bossPhase = bossPhase;
  fx.surface = surface;

  function bossPhase(e: Extract<GameEvent, { type: 'bossPhase' }>): void {
    const u = fx.units.get(e.unit);
    const bx = u ? u.x : 0;
    const by = u ? u.y : 0;
    overlays.setBoss(bx, by, 2);
    overlays.waken();
    const cx = wx(bx + 0.5);
    const cz = wz(by + 0.5);
    const fy = space.floorY(bx, by);
    const corners = [
      [0, 0],
      [1, 1],
      [1, 0],
    ] as const;
    for (let i = 0; i < corners.length; i++) {
      const [ox, oy] = corners[i]!;
      // FLASH_GAP apart, so each corner's bolt is a flash of its own, never a fourth a second.
      at(i * (FLASH_GAP + 0.02), () => {
        const k = bolts.strike(wx(bx + ox), fy, wz(by + oy));
        fx.sparks(wx(bx + ox), fy + 0.1, wz(by + oy), 14, 2.6, 2.4, k);
      });
    }
    // With the last corner's bolt, so the sheet extends that flash rather than start another.
    at(2 * (FLASH_GAP + 0.02) + 0.01, () => {
      storm.sheetNow(0.5);
      fx.sparks(cx, fy + 0.8, cz, 40, 3.5, 3);
      fx.splash(cx, fy, cz, true);
    });
  }

  function surface(e: Extract<GameEvent, { type: 'surface' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    const y = floor(e.at);
    for (let i = 0; i < n(10, 4); i++) {
      spec.reset().at(x + jit.signed(0.3), y - 0.05, z + jit.signed(0.3));
      spec.vel(0, jit.range(0.5, 1.2), 0);
      spec.color(C.gale, 0.6);
      spec.life = jit.range(0.25, 0.5);
      spec.size = jit.range(0.03, 0.06);
      particles.emit();
    }
    fx.ring(x, y, z, 0.5, C.gale, 0.45);
  }
}
