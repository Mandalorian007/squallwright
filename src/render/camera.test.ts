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
});

describe('BoardCamera corner crop (frame18, phone portrait)', () => {
  const portrait = (cw: number, ch: number, w = 8, h = 8) => {
    const space = new BoardSpace();
    space.resize(w, h);
    const cam = new BoardCamera(space);
    cam.measureBoard();
    cam.pitchMax = (62 * Math.PI) / 180;
    cam.edgeX = 2;
    cam.cornerIn = 0.25;
    const free = { x: 0, y: 108, width: cw, height: ch - 108 - 146 };
    cam.fit(cw, ch, free);
    const p = { px: 0, py: 0 };
    const at = (wx: number, wz: number) => {
      cam.toScreen(wx, 0, wz, p);
      return { x: p.px, y: p.py };
    };
    return { cam, at, free, space };
  };

  for (const [cw, ch, want] of [
    [390, 844, 52],
    [360, 780, 48],
    [430, 932, 56],
  ] as const) {
    it(`${cw}x${ch}: tiles grow to ~${want} px and the side corner tiles' units stay whole`, () => {
      const { cam, at, space, free } = portrait(cw, ch);
      const t = cam.tileSizePx().w;
      expect(t).toBeGreaterThan(want - 0.6);
      expect(t).toBeLessThan(want + 0.6);
      // The side corner tiles' centres sit a quarter tile in from the screen's sides.
      const l = at(space.wx(0), space.wz(7));
      const r = at(space.wx(7), space.wz(0));
      expect(l.x).toBeGreaterThanOrEqual(t * 0.25 - 0.5);
      expect(r.x).toBeLessThanOrEqual(cw - t * 0.25 + 0.5);
      // A body (0.3 world units across each side of the centre) stays on screen.
      const body = (0.3 * t) / Math.SQRT2;
      expect(l.x - body).toBeGreaterThanOrEqual(0);
      expect(r.x + body).toBeLessThanOrEqual(cw);
      // Every other tile is whole: the next tiles in keep their outer points on screen.
      expect(at(space.wx(0), space.wz(6)).x - t / 2).toBeGreaterThanOrEqual(-0.5);
      // The frame is centred in the free rect's height: the land stays inside it.
      const far = at(space.wx(0), space.wz(0));
      const near = at(space.wx(7), space.wz(7));
      expect(far.y).toBeGreaterThan(free.y);
      expect(near.y).toBeLessThan(free.y + free.height);
    });
  }

  it('a small board whose tiles already reach the cap is not cropped', () => {
    const { cam, at, space } = portrait(390, 844, 6, 6);
    const t = cam.tileSizePx().w;
    expect(at(space.wx(0), space.wz(5)).x - t / 2).toBeGreaterThanOrEqual(0);
  });
});
