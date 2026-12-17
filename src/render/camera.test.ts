import { describe, expect, it } from 'vitest';
import { BoardCamera } from './camera';
import { BoardSpace } from './layout';

/** The HUD's free rect per viewport (src/ui/layout.ts: rails and a 44 px top band, or strips). */
const CASES = [
  { name: '844x390', cw: 844, ch: 390, free: { x: 139, y: 44, width: 566, height: 346 }, band: 0 },
  { name: '667x375', cw: 667, ch: 375, free: { x: 128, y: 44, width: 411, height: 331 }, band: 0 },
  { name: '932x430', cw: 932, ch: 430, free: { x: 150, y: 44, width: 632, height: 386 }, band: 0 },
  { name: '390x844', cw: 390, ch: 844, free: { x: 0, y: 72, width: 390, height: 612 }, band: 76 },
  {
    name: '1280x720',
    cw: 1280,
    ch: 720,
    free: { x: 269, y: 44, width: 742, height: 676 },
    band: 0,
  },
] as const;

function fitted(c: (typeof CASES)[number]) {
  const cam = new BoardCamera(new BoardSpace());
  cam.topBand = c.band;
  cam.fit(c.cw, c.ch, c.free);
  const p = { px: 0, py: 0 };
  const at = (wx: number, wy: number, wz: number) => {
    cam.toScreen(wx, wy, wz, p);
    return { x: p.px, y: p.py };
  };
  return { cam, at };
}

describe('BoardCamera fit', () => {
  for (const c of CASES) {
    it(`${c.name}: the land fills the free rect`, () => {
      const { cam, at } = fitted(c);
      const t = cam.tileSizePx();
      const far = at(-4, 0, -4);
      const near = at(4, 0, 4);
      const left = at(-4, 0, 4);
      const right = at(4, 0, -4);
      const f = c.free;
      console.log(
        `[camera] ${c.name}: tile ${t.w.toFixed(1)} x ${t.h.toFixed(1)} px, pitch ${((cam.currentPitch * 180) / Math.PI).toFixed(1)}°`,
      );
      // The land is inside the free rect and clear of the banner band.
      expect(left.x).toBeGreaterThanOrEqual(f.x);
      expect(right.x).toBeLessThanOrEqual(f.x + f.width);
      expect(far.y).toBeGreaterThanOrEqual(f.y + c.band - 0.5);
      expect(near.y).toBeLessThanOrEqual(f.y + f.height);
      // The tallest wright on the far corner tile keeps her head (1.75) in the rect.
      expect(at(-3.5, 1.75, -3.5).y).toBeGreaterThanOrEqual(f.y);
      // It uses the space: one axis of the frame is within a few px of the rect.
      const slackX = Math.min(left.x - f.x, f.x + f.width - right.x);
      const slackY = f.y + f.height - near.y;
      expect(Math.min(slackX, slackY)).toBeLessThan(20);
      // A phone tile is a tap target across.
      expect(t.w).toBeGreaterThanOrEqual(44);
    });
  }

  it('390x844 portrait crop (D-030c-2): 56 px tiles, every tile centre on screen, a drag shows a corner', () => {
    const c = CASES[3];
    const cam = new BoardCamera(new BoardSpace());
    cam.topBand = c.band;
    cam.pitchMax = (62 * Math.PI) / 180;
    cam.fit(c.cw, c.ch, c.free);
    const plain = cam.tileSizePx().w;
    cam.cropKeep = 0;
    cam.fit(c.cw, c.ch, c.free);
    const t = cam.tileSizePx();
    const p = { px: 0, py: 0 };
    const at = (wx: number, wy: number, wz: number) => {
      cam.toScreen(wx, wy, wz, p);
      return { x: p.px, y: p.py };
    };
    console.log(
      `[camera] 390x844 crop: tile ${t.w.toFixed(1)} x ${t.h.toFixed(1)} (was ${plain.toFixed(1)})`,
    );
    expect(t.w).toBeGreaterThanOrEqual(55.5);
    expect(t.w).toBeGreaterThan(plain * 1.15);
    // The side corner tiles' centres sit on the screen's edges; every tile centre is on screen.
    const left = at(-3.5, 0, 3.5);
    const right = at(3.5, 0, -3.5);
    expect(left.x).toBeCloseTo(0, 0);
    expect(right.x).toBeCloseTo(390, 0);
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        const q = at(x - 3.5, 0, y - 3.5);
        expect(q.x).toBeGreaterThanOrEqual(-0.5);
        expect(q.x).toBeLessThanOrEqual(390.5);
      }
    }
    // The land stays below the banner band and above the free rect's bottom.
    expect(at(-4, 0, -4).y).toBeGreaterThanOrEqual(c.free.y + c.band - 0.5);
    expect(at(4, 0, 4).y).toBeLessThanOrEqual(c.free.y + c.free.height);
    // A drag at zoom 1 brings a corner tile wholly on screen.
    cam.panBy(200, 0);
    cam.settle();
    cam.fit(c.cw, c.ch, c.free);
    expect(at(-4, 0, 3).x).toBeGreaterThanOrEqual(0);
  });

  it('the portrait crop leaves a board whose tiles already reach 56 px whole', () => {
    const c = CASES[3];
    const space = new BoardSpace();
    space.resize(6, 6);
    const cam = new BoardCamera(space);
    cam.topBand = c.band;
    cam.pitchMax = (62 * Math.PI) / 180;
    cam.fit(c.cw, c.ch, c.free);
    const plain = cam.tileSizePx().w;
    cam.cropKeep = 0;
    cam.fit(c.cw, c.ch, c.free);
    expect(plain).toBeGreaterThan(56);
    expect(cam.tileSizePx().w).toBeCloseTo(plain, 3);
  });

  it('a zoomed, panned board stays in view, and zoom 1 recentres', () => {
    const c = CASES[0];
    const { cam, at } = fitted(c);
    const home = at(0, 0, 0);
    cam.zoomAt(home.x, home.y, 2);
    cam.fit(c.cw, c.ch, c.free);
    expect(cam.zoom).toBeCloseTo(2);
    for (let i = 0; i < 40; i++) cam.panBy(400, 300);
    cam.settle();
    cam.fit(c.cw, c.ch, c.free);
    const far = at(-4, 0, -4);
    expect(far.x).toBeLessThanOrEqual(c.free.x + c.free.width);
    expect(far.y).toBeLessThanOrEqual(c.free.y + c.free.height);
    cam.resetView();
    cam.settle();
    cam.fit(c.cw, c.ch, c.free);
    const back = at(0, 0, 0);
    expect(back.x).toBeCloseTo(home.x, 3);
    expect(back.y).toBeCloseTo(home.y, 3);
  });

  it('the select focus does not move a board that already fills its space', () => {
    const { cam } = fitted(CASES[0]);
    expect(cam.focusCap()).toBe(1);
    // Portrait: the free rect's sides are the screen's edges, and the cap still holds (input3).
    expect(fitted(CASES[3]).cam.focusCap()).toBe(1);
  });

  it('the aim zoom frames the lit tiles and never puts one off screen (board5)', () => {
    const c = CASES[3];
    const { cam, at } = fitted(c);
    const base = cam.tileSizePx().w;
    // A wright near the left corner and four tiles round her.
    const tiles = [
      [-2.5, 2.5],
      [-3.5, 2.5],
      [-1.5, 2.5],
      [-2.5, 1.5],
      [-2.5, 3.5],
    ] as const;
    cam.aimBegin();
    for (const [x, z] of tiles) cam.aimAdd(x, z);
    // The HUD's strips above and below the free rect.
    cam.aimRect(0, 0, c.cw, c.free.y);
    cam.aimRect(0, c.free.y + c.free.height, c.cw, c.ch - c.free.y - c.free.height);
    cam.aimFrame(1.6);
    cam.settle();
    cam.fit(c.cw, c.ch, c.free);
    expect(cam.zoom).toBeGreaterThan(1.5);
    expect(cam.tileSizePx().w).toBeGreaterThan(base * 1.5);
    const f = c.free;
    for (const [x, z] of tiles) {
      for (const [dx, dz] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
      ] as const) {
        const p = at(x + dx, 0, z + dz);
        expect(p.x).toBeGreaterThanOrEqual(f.x - 0.5);
        expect(p.x).toBeLessThanOrEqual(f.x + f.width + 0.5);
        expect(p.y).toBeGreaterThanOrEqual(f.y + c.band - 0.5);
        expect(p.y).toBeLessThanOrEqual(f.y + f.height + 0.5);
      }
    }
    // Tiles from corner to corner: no zoom can hold them, so the whole board shows.
    cam.aimBegin();
    cam.aimAdd(-3.5, 3.5);
    cam.aimAdd(3.5, -3.5);
    cam.aimFrame(1.6);
    cam.settle();
    expect(cam.zoom).toBe(1);
  });
});
