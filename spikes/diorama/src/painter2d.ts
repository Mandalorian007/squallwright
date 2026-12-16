/**
 * The 2D alternative, built only far enough to compare look and cost honestly: the same board
 * through `createTileLayer` in painter mode on an `Iso` lattice (canvas-painted atlas, walls
 * hanging below each top), sprites for houses and units ordered with `layer.depthOf`, and
 * hand-made rain (CPU streak sprites) and lightning (jagged sprite polylines, a screen flash).
 * The engine's `Weather` and `Lightning` need a depth-tested 3D view, so neither draws here.
 */
import { createGame } from '@thunderclap-engine/engine';
import type { Scene } from '@thunderclap-engine/engine/core';
import { createIso, isoInverseProbe } from '@thunderclap-engine/engine/geom';
import { type Camera, createTileLayer, type DrawParams, type Frame } from '@thunderclap-engine/engine/render';
import { arcPath, intents, SIZE, squallTiles, type Tile, tileAt, tiles, type Unit, units } from './board';
import { HEX, lin } from './palette';
import { installPerf } from './perf';

const W = 1280;
const H = 720;
const TW = 96;
const TH = 48;
const EH = 14;
const WALL = 84;
const CELL_H = TH + WALL;

const params = new URLSearchParams(location.search);
const STILL = params.has('still');

/** Elevation steps in the painter: water 0, land 1 (+ raise), chasm empty. */
const elevOf = (tile: Tile) => (tile.kind === 'water' ? 0 : tile.kind === 'chasm' ? -1 : 1 + tile.elev);

function poly(g: CanvasRenderingContext2D, pts: number[], fill: string) {
  g.beginPath();
  g.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

/** Tile atlas: 4×2 cells of TW × CELL_H, each a top diamond with left and right walls. */
function tileAtlas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = TW * 4;
  c.height = CELL_H * 2;
  const g = c.getContext('2d')!;
  const tops = [HEX.moss, HEX.mossHi, HEX.wet, HEX.tide, '#5d6a6c'];
  tops.forEach((top, i) => {
    const ox = (i % 4) * TW;
    const oy = Math.floor(i / 4) * CELL_H;
    const hw = TW / 2;
    const hh = TH / 2;
    poly(g, [ox, oy + hh, ox + hw, oy + TH, ox + hw, oy + TH + WALL, ox, oy + hh + WALL], '#3a4a4c');
    poly(g, [ox + hw, oy + TH, ox + TW, oy + hh, ox + TW, oy + hh + WALL, ox + hw, oy + TH + WALL], '#2a3739');
    poly(g, [ox, oy + hh, ox + hw, oy, ox + TW, oy + hh, ox + hw, oy + TH], top);
    // A grout line round the top and a lit lip on the left edge.
    g.strokeStyle = HEX.outline;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(ox + 1, oy + hh);
    g.lineTo(ox + hw, oy + 1);
    g.lineTo(ox + TW - 1, oy + hh);
    g.lineTo(ox + hw, oy + TH - 1);
    g.closePath();
    g.stroke();
    // Stone courses on the walls.
    g.strokeStyle = 'rgba(9,18,19,0.45)';
    g.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      const y = oy + TH + (k * WALL) / 4;
      g.beginPath();
      g.moveTo(ox, y - hh);
      g.lineTo(ox + hw, y);
      g.lineTo(ox + TW, y - hh);
      g.stroke();
    }
  });
  return c;
}

const SPR = 128;
const SPRITE = { house: 0, wren: 1, hesper: 2, beetle: 3, shellback: 4, rock: 5, diamond: 6, white: 7 } as const;

/** Sprite atlas: 4×2 cells of 128 px, drawn standing on the cell's bottom-centre diamond. */
function spriteAtlas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SPR * 4;
  c.height = SPR * 2;
  const g = c.getContext('2d')!;
  const at = (i: number) => [(i % 4) * SPR + SPR / 2, Math.floor(i / 4) * SPR + SPR - 30] as const;
  // House: whitewash box, slate roof, two lamp windows.
  {
    const [x, y] = at(SPRITE.house);
    poly(g, [x - 30, y - 15, x, y, x, y - 40, x - 30, y - 55], '#d7d0bd');
    poly(g, [x, y, x + 30, y - 15, x + 30, y - 55, x, y - 40], '#b9b19c');
    poly(g, [x - 36, y - 53, x, y - 36, x + 4, y - 70, x - 30, y - 86], '#56626c');
    poly(g, [x, y - 36, x + 36, y - 53, x + 30, y - 86, x + 4, y - 70], HEX.roof);
    poly(g, [x - 20, y - 22, x - 12, y - 18, x - 12, y - 30, x - 20, y - 34], HEX.lamp);
    poly(g, [x + 12, y - 18, x + 20, y - 22, x + 20, y - 34, x + 12, y - 30], HEX.lamp);
  }
  // Wren: tall coat, head, a rod with a charge tip.
  {
    const [x, y] = at(SPRITE.wren);
    g.fillStyle = HEX.wren;
    g.fillRect(x - 8, y - 46, 16, 44);
    g.fillStyle = HEX.bone;
    g.beginPath();
    g.arc(x, y - 54, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = HEX.outline;
    g.fillRect(x + 12, y - 62, 3, 58);
    g.fillStyle = HEX.charge;
    g.beginPath();
    g.arc(x + 13.5, y - 66, 5, 0, Math.PI * 2);
    g.fill();
  }
  // Hesper: coat, head, a rime lantern.
  {
    const [x, y] = at(SPRITE.hesper);
    g.fillStyle = '#6f8fa0';
    g.fillRect(x - 9, y - 42, 18, 40);
    g.fillStyle = HEX.bone;
    g.beginPath();
    g.arc(x, y - 50, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = HEX.rime;
    g.fillRect(x + 11, y - 30, 8, 10);
  }
  // The Drowned: low wide shelled bodies with two eye points.
  const drowned = (i: number, s: number) => {
    const [x, y] = at(i);
    g.fillStyle = HEX.drownedBody;
    g.beginPath();
    g.ellipse(x, y - 6 * s, 26 * s, 11 * s, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = HEX.bone;
    g.beginPath();
    g.ellipse(x - 3 * s, y - 13 * s, 22 * s, 12 * s, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.fillStyle = HEX.drownedEye;
    g.fillRect(x + 6 * s, y - 8 * s, 3, 3);
    g.fillRect(x + 14 * s, y - 6 * s, 3, 3);
  };
  drowned(SPRITE.beetle, 1);
  drowned(SPRITE.shellback, 1.35);
  {
    const [x, y] = at(SPRITE.rock);
    poly(g, [x - 22, y - 6, x - 14, y - 34, x + 6, y - 40, x + 22, y - 20, x + 16, y - 2, x - 4, y + 2], '#6a7678');
    poly(g, [x + 6, y - 40, x + 22, y - 20, x + 16, y - 2, x + 2, y - 18], '#4b5759');
  }
  {
    const [x, y] = at(SPRITE.diamond);
    poly(g, [x - TW / 2 + 4, y, x, y - TH / 2 + 2, x + TW / 2 - 4, y, x, y + TH / 2 - 2], '#ffffff');
  }
  {
    const x = (SPRITE.white % 4) * SPR;
    const y = Math.floor(SPRITE.white / 4) * SPR;
    g.fillStyle = '#ffffff';
    g.fillRect(x + 8, y + 8, SPR - 16, SPR - 16);
  }
  return c;
}

const uvOf = (i: number): [number, number, number, number] => {
  const cx = i % 4;
  const cy = Math.floor(i / 4);
  return [cx / 4, cy / 2, (cx + 1) / 4, (cy + 1) / 2];
};
/** The middle of the white cell, so stretched quads never sample its edge. */
const WHITE_UV: [number, number, number, number] = (() => {
  const [u0, v0, u1, v1] = uvOf(SPRITE.white);
  const du = (u1 - u0) / 4;
  const dv = (v1 - v0) / 4;
  return [u0 + du, v0 + dv, u1 - du, v1 - dv];
})();

export async function startPainter(root: HTMLElement): Promise<void> {
  const ctx = await createGame({
    root,
    title: 'Squallwright render spike: 2D painter',
    design: { width: W, height: H },
    input: { bindings: {} },
    post: {
      bloom: { enabled: true, intensity: 0.7, threshold: 1.0, knee: 0.35, scatter: 0.65 },
      mist: { enabled: false },
      // On by default in the engine's settings: a radial glow from a top-right source.
      godRays: { enabled: false },
    },
  });
  if (!ctx) {
    installPerf('2d', null).error = 'webgpu-unavailable';
    return;
  }
  const { renderer, camera, surface } = ctx;
  const probe = installPerf('2d', renderer);

  const iso = createIso({ tileW: TW, tileH: TH, elevH: EH, originX: W / 2, originY: 150 });
  const tileMat = renderer.createSpriteMaterial({
    texture: renderer.textureFromSource(tileAtlas(), 'tile-atlas'),
    label: 'tiles',
    sampler: 'nearest-clamp',
  });
  const sprMat = renderer.createSpriteMaterial({
    texture: renderer.textureFromSource(spriteAtlas(), 'sprite-atlas'),
    label: 'sprites',
    sampler: 'linear-clamp',
  });
  const layer = createTileLayer(renderer, {
    material: tileMat,
    tileW: TW,
    tileH: CELL_H,
    columns: SIZE,
    rows: SIZE,
    atlas: { cols: 4, rows: 2 },
    order: 'painter',
    diamond: true,
    iso,
    elevation: (c, r) => Math.max(0, elevOf(tileAt(c, r)!)),
    label: 'island',
  });
  layer.fill(
    tiles.map((t) =>
      t.kind === 'chasm' ? -1 : t.kind === 'water' ? 3 : t.kind === 'wet' ? 2 : t.kind === 'rock' ? 4 : (t.x + t.z) % 2,
    ),
  );

  /** Elevation used for picking and anchoring: a chasm gets a virtual lid at land height. */
  const pickElev = (t: Tile) => (t.kind === 'chasm' ? 1 : elevOf(t));
  const topOf = (x: number, z: number) => iso.toScreen(x, z, pickElev(tileAt(x, z)!), { x: 0, y: 0 });
  /** A sprite standing on tile (x, z): the atlas cell's anchor (bottom-centre minus 30) at the diamond centre. */
  const standing = (cell: number, x: number, z: number, scale = 1): DrawParams => {
    const p = topOf(x, z);
    return {
      x: p.x,
      y: p.y - (SPR / 2 - 30) * scale,
      w: SPR * scale,
      h: SPR * scale,
      uv: uvOf(cell),
      tint: [1, 1, 1, 1],
      order: layer.depthOf(x, z) + 0.5,
    };
  };
  const houseSprites = tiles.filter((t) => t.kind === 'house').map((t) => standing(SPRITE.house, t.x, t.z));
  const windowGlow = tiles
    .filter((t) => t.kind === 'house')
    .flatMap((t) => {
      const p = topOf(t.x, t.z);
      return [-16, 16].map(
        (dx): DrawParams => ({
          x: p.x + dx,
          y: p.y - 26,
          w: 6,
          h: 11,
          uv: WHITE_UV,
          tint: lin(HEX.lamp),
          emissive: 3,
          order: layer.depthOf(t.x, t.z) + 0.6,
        }),
      );
    });
  const rockSprites = tiles.filter((t) => t.kind === 'rock').map((t) => standing(SPRITE.rock, t.x, t.z, 0.9));
  const unitCell = (u: Unit) => SPRITE[u.kind];
  const unitSprites = units.map((u) => standing(unitCell(u), u.x, u.z));
  const intentSprites = intents.map(([x, z]): DrawParams => {
    const p = topOf(x, z);
    return { x: p.x, y: p.y - (SPR / 2 - 30), w: SPR, h: SPR, uv: uvOf(SPRITE.diamond), tint: lin(HEX.signal, 0.85), emissive: 0.6, order: layer.depthOf(x, z) + 0.2 };
  });
  const hoverSprite: DrawParams = { x: 0, y: 0, w: SPR, h: SPR, uv: uvOf(SPRITE.diamond), tint: lin(HEX.bone, 0.35), order: 0 };
  let hover: Tile | null = null;

  // ── Hand-made rain: CPU streaks wrapped over the screen, drawn as rotated thin sprites ────
  const RAIN = 700;
  let seed = 7;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const drops = Array.from({ length: RAIN }, () => ({ x: rnd() * W, y: rnd() * H, len: 14 + rnd() * 14, v: 900 + rnd() * 500, a: 0.18 + rnd() * 0.2 }));
  const WIND = 0.18;
  const gale = lin(HEX.gale);
  const dropP: DrawParams = { x: 0, y: 0, w: 1.4, h: 20, uv: WHITE_UV, tint: [gale[0], gale[1], gale[2], 0.3], rotation: -WIND, order: 1000 };

  // ── Hand-made lightning: jagged polylines of thin emissive sprites ────────────────────────
  interface Bolt {
    segs: DrawParams[];
    age: number;
    life: number;
  }
  const bolts: Bolt[] = [];
  const charge = lin(HEX.charge);
  const jagged = (ax: number, ay: number, bx: number, by: number, n: number, jit: number, width: number, order: number): DrawParams[] => {
    const pts: number[] = [ax, ay];
    for (let i = 1; i < n; i++) {
      const k = i / n;
      pts.push(ax + (bx - ax) * k + (rnd() - 0.5) * jit, ay + (by - ay) * k + (rnd() - 0.5) * jit * 0.4);
    }
    pts.push(bx, by);
    const segs: DrawParams[] = [];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const x0 = pts[i]!;
      const y0 = pts[i + 1]!;
      const dx = pts[i + 2]! - x0;
      const dy = pts[i + 3]! - y0;
      segs.push({
        x: x0 + dx / 2,
        y: y0 + dy / 2,
        w: width,
        h: Math.hypot(dx, dy) + width,
        rotation: Math.atan2(dx, -dy),
        uv: WHITE_UV,
        tint: [charge[0], charge[1], charge[2], 1],
        emissive: 4,
        order,
      });
    }
    return segs;
  };
  let flash = 0;
  const flashP: DrawParams = { x: W / 2, y: H / 2, w: W * 2, h: H * 2, uv: WHITE_UV, tint: [0.8, 0.85, 0.9, 0], order: 2000 };
  const strike = (x: number, z: number) => {
    const p = topOf(x, z);
    bolts.push({ segs: jagged(p.x + (rnd() - 0.5) * 120, -20, p.x, p.y, 16, 50, 3, 1500), age: 0, life: 0.45 });
    flash = 1;
  };
  let arc: DrawParams[] = [];
  const rejag = () => {
    arc = [];
    for (let i = 0; i + 1 < arcPath.length; i++) {
      const [ax, az] = arcPath[i]!;
      const [bx, bz] = arcPath[i + 1]!;
      const a = topOf(ax, az);
      const b = topOf(bx, bz);
      arc.push(...jagged(a.x, a.y - 30, b.x, b.y - 30, 8, 14, 2.5, 1400));
    }
  };

  // ── Picking: iso inverse probe on the elevation map, units first, nearest centre fallback ─
  const heightAt = (x: number, z: number) => {
    const t = tileAt(x, z);
    return t ? pickElev(t) : -1;
  };
  const logical = { x: 0, y: 0 };
  const world = { x: 0, y: 0, z: 0 };
  const isoPt = { x: 0, y: 0 };
  const tileClient = (x: number, z: number) => {
    const p = topOf(x, z);
    camera.worldToScreen(p.x, p.y, 0, world);
    return surface.logicalToClient(world.x, world.y);
  };
  const pick = (cx: number, cy: number): { tile: Tile; how: 'unit' | 'probe' | 'nearest' } | null => {
    surface.clientToLogical(cx, cy, logical);
    camera.screenToWorld(logical.x, logical.y, 0, world);
    for (let i = 0; i < (seeThrough ? 0 : units.length); i++) {
      const s = unitSprites[i]!;
      if (Math.abs(world.x - s.x) < 22 && world.y < s.y + SPR / 2 - 24 && world.y > s.y - 10) return { tile: tileAt(units[i]!.x, units[i]!.z)!, how: 'unit' };
    }
    if (isoInverseProbe(iso, world.x, world.y, heightAt, 3, isoPt)) return { tile: tileAt(isoPt.x, isoPt.y)!, how: 'probe' };
    let best: Tile | null = null;
    let bd = 44 * 44;
    for (const t of tiles) {
      const c = tileClient(t.x, t.z);
      const dd = (c.x - cx) ** 2 + (c.y - cy) ** 2;
      if (dd < bd) {
        bd = dd;
        best = t;
      }
    }
    return best ? { tile: best, how: 'nearest' } : null;
  };

  let seeThrough = params.has('see');
  let holdTimer = 0;
  const canvas = surface.canvas;
  canvas.addEventListener('pointermove', (e) => {
    hover = pick(e.clientX, e.clientY)?.tile ?? null;
  });
  canvas.addEventListener('pointerdown', (e) => {
    hover = pick(e.clientX, e.clientY)?.tile ?? null;
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => (seeThrough = true), 300);
  });
  const release = () => {
    clearTimeout(holdTimer);
    if (!params.has('see')) seeThrough = false;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  let time = 0;
  let nextStrike = STILL ? Infinity : 0.6;
  let strikeIndex = 0;
  let rejagIn = 0;
  let arcHold = params.has('arc');
  let arcLive = false;
  ctx.hooks.update = (dt) => {
    if (!STILL) {
      time += dt;
      for (const d of drops) {
        d.y += d.v * dt;
        d.x += d.v * dt * WIND;
        if (d.y > H + 20) {
          d.y -= H + 40;
          d.x = rnd() * W - 60;
        }
        if (d.x > W + 20) d.x -= W + 40;
      }
    }
    nextStrike -= dt;
    if (nextStrike <= 0) {
      const [sx, sz] = squallTiles[strikeIndex++ % squallTiles.length]!;
      strike(sx, sz);
      nextStrike = STILL ? Infinity : 1.6;
    }
    for (const b of bolts) b.age += dt;
    while (bolts.length && bolts[0]!.age > bolts[0]!.life) bolts.shift();
    flash = Math.max(0, flash - dt * 4);
    const phase = STILL || arcHold ? 0.1 : time % 2.4;
    arcLive = phase < 0.7;
    if (arcLive) {
      rejagIn -= dt;
      if (rejagIn <= 0 || arc.length === 0) {
        rejag();
        rejagIn = 0.06;
      }
    }
  };

  const scene: Scene<unknown, Frame, Camera> = {
    render(frame) {
      const deep = lin(HEX.deepSea);
      frame.clear(deep[0], deep[1], deep[2]);
      layer.draw(frame, { order: 0 });
      for (const s of intentSprites) frame.sprite(sprMat, s);
      if (hover) {
        const p = topOf(hover.x, hover.z);
        hoverSprite.x = p.x;
        hoverSprite.y = p.y - (SPR / 2 - 30);
        hoverSprite.order = layer.depthOf(hover.x, hover.z) + 0.3;
        frame.sprite(sprMat, hoverSprite);
      }
      for (const s of rockSprites) frame.sprite(sprMat, s);
      const a = seeThrough ? 0.25 : 1;
      for (const s of houseSprites) {
        s.tint = [1, 1, 1, a];
        frame.sprite(sprMat, s);
      }
      if (!seeThrough) for (const s of windowGlow) frame.sprite(sprMat, s);
      for (const s of unitSprites) {
        s.tint = [1, 1, 1, seeThrough ? 0.45 : 1];
        frame.sprite(sprMat, s);
      }
      if (arcLive) for (const s of arc) frame.sprite(sprMat, s);
      for (const b of bolts) {
        const k = 1 - b.age / b.life;
        for (const s of b.segs) {
          (s.tint as number[])[3] = k;
          frame.sprite(sprMat, s);
        }
      }
      for (const d of drops) {
        dropP.x = d.x;
        dropP.y = d.y;
        dropP.h = d.len;
        (dropP.tint as number[])[3] = d.a;
        frame.sprite(sprMat, dropP);
      }
      if (flash > 0) {
        (flashP.tint as number[])[3] = flash * 0.22;
        frame.sprite(sprMat, flashP);
      }
    },
  };
  ctx.stack.push(scene);
  ctx.loop.start();

  Object.assign(probe, {
    pick: (cx: number, cy: number) => {
      const r = pick(cx, cy);
      return r ? { x: r.tile.x, z: r.tile.z, how: r.how } : null;
    },
    tileClient,
    unitClient: (i: number) => {
      const s = unitSprites[i]!;
      camera.worldToScreen(s.x, s.y + 20, 0, world);
      return surface.logicalToClient(world.x, world.y);
    },
    setHover: (x: number, z: number) => {
      hover = tileAt(x, z) ?? null;
    },
    setSeeThrough: (on: boolean) => {
      seeThrough = on;
    },
    stats: () => ({ ...renderer.stats }),
    strike: () => {
      nextStrike = 0;
    },
    setArcHold: (on: boolean) => {
      arcHold = on;
    },
  });
  requestAnimationFrame(() => requestAnimationFrame(() => (probe.ready = true)));
}
