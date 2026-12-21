import { describe, expect, it } from 'vitest';
import { hitStopMs, Impact, type ImpactTarget, kickAt, kickPx, MAX_HOLD } from './impact';

function target() {
  const log: string[] = [];
  const t: ImpactTarget = {
    screenDir(dx, dy, out) {
      out.x = dx - dy;
      out.y = (dx + dy) / 2;
    },
    kick: (dx, dy, px) => log.push(`kick ${dx.toFixed(2)},${dy.toFixed(2)} ${px}`),
    flash: (id, rgb, k) => log.push(`flash ${id} ${rgb.join(',')} ${k}`),
    squash: (id) => log.push(`squash ${id}`),
  };
  return { t, log };
}

describe('impact core', () => {
  it('scales the hit-stop by damage, kill, boss and kind (feel7 A1)', () => {
    expect(hitStopMs({ dmg: 1 })).toBe(50);
    expect(hitStopMs({ dmg: 2 })).toBe(70);
    expect(hitStopMs({ dmg: 4 })).toBe(90);
    expect(hitStopMs({ dmg: 1, kill: true })).toBe(80);
    expect(hitStopMs({ dmg: 1, boss: true })).toBe(110);
    expect(hitStopMs({ kind: 'bump' })).toBe(100);
    expect(hitStopMs({ kind: 'shatter', dmg: 2 })).toBe(110);
    expect(hitStopMs({ hero: true, dmg: 1 })).toBe(90);
    expect(hitStopMs({ dmg: 3, chained: true })).toBe(40);
  });

  it('kicks harder for bigger blows', () => {
    expect(kickPx({ dmg: 1 })).toBe(3);
    expect(kickPx({ dmg: 2, kill: true })).toBe(8);
    expect(kickPx({ boss: true, dmg: 1 })).toBe(10);
    expect(kickPx({ kind: 'death', boss: true })).toBe(14);
  });

  it('the kick overshoots once and ends at rest', () => {
    expect(kickAt(0, 160)).toBeCloseTo(1);
    let min = 1;
    for (let t = 0; t < 0.16; t += 0.005) min = Math.min(min, kickAt(t, 160));
    expect(min).toBeLessThan(0);
    expect(kickAt(0.16, 160)).toBe(0);
  });

  it('stops sum to the cap and freeze other layers for the frame', () => {
    const im = new Impact();
    im.stop(200);
    im.stop(200);
    expect(im.pending).toBeCloseTo(MAX_HOLD);
    im.frame();
    expect(im.consume(0.1)).toBe(0);
    expect(im.held(0.1)).toBe(0);
    im.frame();
    expect(im.consume(0.2)).toBeCloseTo(0.05);
    expect(im.held(0.2)).toBeCloseTo(0.05);
    im.frame();
    expect(im.held(0.016)).toBe(0.016);
  });

  it('hit runs the recipe; reduced motion keeps only a soft tint', () => {
    const { t, log } = target();
    const im = new Impact();
    im.bind(t);
    const s = im.hit({ unit: 'd1', dmg: 2, kill: true, dir: { x: 1, y: 0 } });
    expect(s).toBeCloseTo(0.1);
    expect(log.some((l) => l.startsWith('kick'))).toBe(true);
    expect(log).toContain('flash d1 1,1,1 1');
    expect(log).toContain('squash d1');
    log.length = 0;
    im.reset();
    im.reduced = true;
    expect(im.hit({ unit: 'w1', hero: true, dmg: 1 })).toBe(0);
    expect(log.length).toBe(1);
    expect(log[0]).toMatch(/^flash w1 .* 0.5$/);
  });
});
