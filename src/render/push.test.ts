import { describe, expect, it } from 'vitest';
import { BoardCamera } from './camera';
import { Impact } from './impact';
import { BoardSpace } from './layout';

// bossfeel15: the boss-fall camera push-in eases in, holds, and gives back the view it left.
describe('camera push-in (boss set-piece)', () => {
  it('zooms in for its hold, then returns to the zoom and pan it left', () => {
    const cam = new BoardCamera(new BoardSpace());
    cam.fit(390, 844, { x: 0, y: 60, width: 390, height: 640 });
    const z0 = cam.targetZoom;
    cam.push(1.14, 1, 1, 0, 0.5);
    expect(cam.pushing).toBe(true);
    expect(cam.targetZoom).toBeCloseTo(z0 * 1.14, 5);
    for (let i = 0; i < 40; i++) cam.update(1 / 60);
    expect(cam.pushing).toBe(false);
    expect(cam.targetZoom).toBeCloseTo(z0, 5);
  });

  it('a pinch or reset ends it', () => {
    const cam = new BoardCamera(new BoardSpace());
    cam.fit(390, 844, { x: 0, y: 60, width: 390, height: 640 });
    cam.push(1.14, 0, 0, 0, 1);
    cam.resetView();
    expect(cam.pushing).toBe(false);
  });

  it('reduced motion never pushes', () => {
    const im = new Impact();
    let pushed = 0;
    im.bind({
      screenDir: (_dx, _dy, out) => {
        out.x = 0;
        out.y = 1;
      },
      kick: () => {},
      flash: () => {},
      squash: () => {},
      push: () => {
        pushed++;
      },
    });
    im.reduced = true;
    im.push(1, 1, 500);
    expect(pushed).toBe(0);
    im.reduced = false;
    im.push(1, 1, 500);
    expect(pushed).toBe(1);
  });
});
