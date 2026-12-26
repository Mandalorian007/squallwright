import { describe, expect, it } from 'vitest';
import { BoardCamera, KEEP_HALF, shift } from './camera';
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

  it('board3: a negative keep lets the corner centres run past a 360 screen for 56 px tiles', () => {
    const free = { x: 0, y: 60, width: 360, height: 468 };
    const cam = new BoardCamera(new BoardSpace());
    cam.topBand = 76;
    cam.pitchMax = (68 * Math.PI) / 180;
    cam.cropKeep = -16;
    cam.fit(360, 780, free);
    expect(cam.tileSizePx().w).toBeCloseTo(56, 0);
    const p = { px: 0, py: 0 };
    cam.toScreen(-3.5, 0, 3.5, p);
    expect(p.px).toBeGreaterThanOrEqual(-16.5);
    expect(p.px).toBeLessThan(0);
  });

  it('board3: keepInView pans just enough to show a box, and never when it already shows', () => {
    const free = { x: 0, y: 60, width: 360, height: 468 };
    const cam = new BoardCamera(new BoardSpace());
    cam.topBand = 76;
    cam.pitchMax = (68 * Math.PI) / 180;
    cam.cropKeep = -16;
    cam.fit(360, 780, free);
    const p = { px: 0, py: 0 };
    cam.toScreen(-3.5, 0, 3.5, p);
    const x0 = p.px;
    // Already inside: no move.
    expect(cam.keepInView(100, 200, 200, 300, 150, 250, 2)).toBe(false);
    // The left corner tile's centre: brought to 2 px inside.
    expect(cam.keepInView(x0, 300, x0 + 10, 310, x0, 300, 2)).toBe(true);
    cam.settle();
    cam.fit(360, 780, free);
    cam.toScreen(-3.5, 0, 3.5, p);
    expect(p.px).toBeCloseTo(2, 1);
    // Asked twice before the ease lands, it does not double the pan.
    expect(cam.keepInView(p.px, 300, p.px + 10, 310, p.px, 300, 2)).toBe(false);
  });

  it('frame8: a drag over the portrait crop stops with both side corner centres on screen', () => {
    const free = { x: 0, y: 60, width: 390, height: 532 };
    const cam = new BoardCamera(new BoardSpace());
    cam.topBand = 76;
    cam.pitchMax = (58 * Math.PI) / 180;
    cam.cropKeep = 12;
    cam.cropTile = 56;
    cam.alignBottom = true;
    cam.fit(390, 844, free);
    expect(cam.tileSizePx().w).toBeGreaterThan(52);
    const p = { px: 0, py: 0 };
    for (const dx of [400, -800]) {
      cam.panBy(dx, 0);
      cam.settle();
      cam.fit(390, 844, free);
      cam.toScreen(-3.5, 0, 3.5, p);
      const left = p.px;
      cam.toScreen(3.5, 0, -3.5, p);
      expect(Math.min(left, p.px)).toBeGreaterThanOrEqual(1.9);
      expect(Math.max(left, p.px)).toBeLessThanOrEqual(388.1);
    }
  });

  it('frame9: a keep span stays whole at 390 and 360; only empty tips run off', () => {
    for (const [w, h, fh] of [
      [390, 844, 532],
      [360, 780, 468],
    ] as const) {
      const free = { x: 0, y: 60, width: w, height: fh };
      const cam = new BoardCamera(new BoardSpace());
      cam.topBand = 76;
      cam.pitchMax = (58 * Math.PI) / 180;
      cam.cropKeep = 12;
      cam.cropTile = 56;
      cam.alignBottom = true;
      cam.fit(w, h, free);
      const full = { x0: cam.viewX(-3.5, 3.5), x1: cam.viewX(3.5, -3.5) };
      const p = { px: 0, py: 0 };
      const whole = (tx: number, tz: number) => {
        const t = cam.tileSizePx();
        cam.toScreen(tx, 0, tz, p);
        // An end tile of the keep span keeps KEEP_HALF of its width on screen (edges16: all of it).
        return p.px - (KEEP_HALF * t.w) / 2 >= -0.5 && p.px + (KEEP_HALF * t.w) / 2 <= w + 0.5;
      };
      // Every tile wanted: the whole land fits (no crop), both tips whole.
      cam.setKeep(full.x0, full.x1);
      cam.fit(w, h, free);
      expect(whole(-3.5, 3.5) && whole(3.5, -3.5)).toBe(true);
      const plain = cam.tileSizePx().w;
      // Only the middle diagonals: bigger tiles (the frame8 corner rule caps them).
      const a = cam.viewX(-2.5, 2.5);
      const b = cam.viewX(2.5, -2.5);
      cam.setKeep(a, b);
      cam.fit(w, h, free);
      const big = cam.tileSizePx().w;
      expect(big).toBeGreaterThan(plain * 1.02);
      expect(big).toBeLessThanOrEqual(56.01);
      // The span's width plus a tile fits the screen (frameUnits pans it on).
      expect(cam.keepSpanPx + KEEP_HALF * big).toBeLessThanOrEqual(w - 2 * 4 + 0.5);
      // A grown span with ease: it starts at the old scale (zoom over 1) and eases out.
      cam.setKeep(full.x0, full.x1, true);
      cam.fit(w, h, free);
      expect(cam.zoom).toBeGreaterThan(1);
      cam.settle();
      cam.fit(w, h, free);
      expect(cam.tileSizePx().w).toBeCloseTo(plain, 3);
    }
  });

  it('frame9: a lopsided keep span pans on whole and leaves both corner centres on screen', () => {
    const free = { x: 0, y: 60, width: 360, height: 468 };
    const cam = new BoardCamera(new BoardSpace());
    cam.topBand = 76;
    cam.pitchMax = (58 * Math.PI) / 180;
    cam.cropKeep = 12;
    cam.cropTile = 56;
    cam.alignBottom = true;
    cam.setKeep(cam.viewX(-2.5, 2.5), cam.viewX(3.5, -3.5));
    cam.fit(360, 780, free);
    const p = { px: 0, py: 0 };
    const t = cam.tileSizePx().w;
    // frameUnits keeps KEEP_HALF of each end tile (edges16: the whole tile).
    const h = (KEEP_HALF * t) / 2;
    cam.toScreen(-2.5, 0, 2.5, p);
    const x0 = p.px - h;
    cam.toScreen(3.5, 0, -3.5, p);
    const x1 = p.px + h;
    cam.keepInView(x0, 300, x1, 310, 180, 305, 4);
    cam.settle();
    cam.fit(360, 780, free);
    cam.toScreen(3.5, 0, -3.5, p);
    expect(p.px + h).toBeLessThanOrEqual(360 - 3.5);
    cam.toScreen(-2.5, 0, 2.5, p);
    expect(p.px - h).toBeGreaterThanOrEqual(3.5);
    cam.toScreen(-3.5, 0, 3.5, p);
    expect(p.px).toBeGreaterThanOrEqual(11.5);
  });

  it('edges16: keepSpanInView pans a span whole on screen, or its anchor tile when too wide', () => {
    const free = { x: 0, y: 60, width: 360, height: 468 };
    const cam = new BoardCamera(new BoardSpace());
    cam.topBand = 76;
    cam.pitchMax = (58 * Math.PI) / 180;
    cam.cropKeep = 12;
    cam.cropTile = 56;
    cam.alignBottom = true;
    cam.setKeep(cam.viewX(-2.5, 2.5), cam.viewX(2.5, -2.5));
    cam.fit(360, 780, free);
    const p = { px: 0, py: 0 };
    const edges = (tx: number, tz: number) => {
      const t = cam.tileSizePx().w;
      cam.toScreen(tx, 0, tz, p);
      return [p.px - t / 2, p.px + t / 2] as const;
    };
    // The right tip's tile and its neighbour: they fit, so both show whole.
    expect(cam.keepSpanInView(cam.viewX(1.5, -1.5), cam.viewX(3.5, -3.5), 4)).toBe(true);
    cam.settle();
    cam.fit(360, 780, free);
    expect(edges(3.5, -3.5)[1]).toBeLessThanOrEqual(360 - 3.5);
    expect(edges(1.5, -1.5)[0]).toBeGreaterThanOrEqual(3.5);
    // Both tips do not fit: without an anchor nothing moves; with one, the anchor shows whole.
    const lo = cam.viewX(-3.5, 3.5);
    const hi = cam.viewX(3.5, -3.5);
    expect(cam.keepSpanInView(lo, hi, 4)).toBe(false);
    expect(cam.keepSpanInView(lo, hi, 4, cam.viewX(-3.5, 3.5))).toBe(false);
    cam.settle();
    cam.fit(360, 780, free);
    expect(edges(-3.5, 3.5)[0]).toBeGreaterThanOrEqual(3.5);
  });

  it('shift moves a span inside a range, or keeps its anchor inside when too wide', () => {
    expect(shift(10, 20, 15, 0, 100)).toBe(0);
    expect(shift(-5, 20, 0, 0, 100)).toBe(5);
    expect(shift(90, 110, 100, 0, 100)).toBe(-10);
    expect(shift(-50, 150, 50, 0, 100)).toBe(0);
    expect(shift(-50, 150, -10, 0, 100)).toBe(10);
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
});
