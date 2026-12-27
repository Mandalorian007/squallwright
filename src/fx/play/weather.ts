/**
 * Weather cards: the board-wide effect of each card as it plays (rain, gust, frost, fog, calm, squall).
 */
import type { BattleState, GameEvent } from '../../rules/types';
import { C } from '../color';
import { DX, DY } from './consts';
import type { FxCore } from './core';

export function mountWeather(fx: FxCore): void {
  const { at, jit, n, overlays, particles, space, spec, storm, wx, wz } = fx;
  fx.weather = weather;

  function weather(
    card: Extract<GameEvent, { type: 'weather' }>['card'],
    b: BattleState | null,
  ): void {
    const w = space.width;
    const h = space.height;
    const bandTiles = (fn: (x: number, y: number, k: number) => void) => {
      for (const band of card.bands) {
        const len = card.axis === 'row' ? w : h;
        for (let i = 0; i < len; i++) {
          const x = card.axis === 'row' ? i : band;
          const y = card.axis === 'row' ? band : i;
          fn(x, y, i / Math.max(1, len - 1));
        }
      }
    };
    switch (card.kind) {
      case 'rain':
        storm.burst();
        bandTiles((x, y, k) =>
          at(k * 0.4, () => {
            const fy = space.floorY(x, y);
            fx.droplets(wx(x), fy, wz(y), 4, 1.6);
          }),
        );
        break;
      case 'gust': {
        const d = card.dir ?? 'E';
        // Streaks enter from the upwind edge and race along the band.
        bandTiles((x, y, k) => {
          const kk = DX[d] < 0 || DY[d] < 0 ? 1 - k : k;
          at(kk * 0.35, () => fx.galeStreak(wx(x), space.floorY(x, y), wz(y), DX[d], DY[d], 5));
        });
        break;
      }
      case 'frost':
        bandTiles((x, y, k) =>
          at(k * 0.45, () => {
            const fy = space.floorY(x, y);
            for (let i = 0; i < n(6, 2); i++) {
              spec
                .reset()
                .at(wx(x) + jit.signed(0.45), fy + jit.range(0.02, 0.5), wz(y) + jit.signed(0.45));
              spec.vel(jit.signed(0.2), -0.25, jit.signed(0.2));
              spec.color(i % 2 ? C.rime : C.ice, 0.85);
              spec.e = i % 2 ? 0.35 : 0;
              spec.life = jit.range(0.6, 1.1);
              spec.size = 0.035;
              spec.size1 = 0.01;
              particles.emit();
            }
          }),
        );
        break;
      case 'fog':
        overlays.setFog(b ? b.spawns.some((s) => s.hidden) || card.hide > 0 : true);
        break;
      case 'calm':
        storm.clear();
        fx.clearing = 1;
        break;
      case 'squall':
        break;
    }
  }
}
