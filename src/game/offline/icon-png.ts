/**
 * The iOS home-screen icon as a PNG, drawn at build time from the code-drawn SVG icon
 * (src/game/manifest.ts `iconSvg`). D-018: a build output only, never a committed file. iOS
 * ignores an SVG apple-touch-icon, so without this it shows a screenshot of the page.
 *
 * A tiny rasterizer for exactly the SVG subset the icon uses, so the icon has one source and the
 * build needs no image package:
 *   <rect width height rx fill/>
 *   <path d fill stroke stroke-width/>   d: M L H V Q T Z, absolute or relative, implicit repeats
 * Fills use the nonzero rule. A stroke is every point within half its width of the outline,
 * which is exactly round joins and round caps (what the icon asks for). 4×4 samples a pixel.
 *
 * Plain code, no Node or DOM: the PNG's deflate step is passed in (node:zlib in the build).
 */

type Rgb = readonly [number, number, number];
type Pt = readonly [number, number];

interface Shape {
  /** Closed or open polylines, in SVG units. */
  lines: Pt[][];
  /** Which polylines end with `z` (stroked back to their start). */
  closed: boolean[];
  fill: Rgb | null;
  stroke: Rgb | null;
  half: number;
  /** Bounds, grown by the stroke. */
  box: [number, number, number, number];
}

function hex(c: string | undefined): Rgb | null {
  if (!c || c === 'none') return null;
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) throw new Error(`icon-png: colour ${c} is not #rrggbb`);
  const n = Number.parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]!] = m[2]!;
  return out;
}

const CURVE_STEPS = 24;

/** An SVG path's `d` as polylines (curves flattened). */
export function flattenPath(d: string): { lines: Pt[][]; closed: boolean[] } {
  const tokens = d.match(/[MLHVQTZmlhvqtz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const lines: Pt[][] = [];
  const closed: boolean[] = [];
  let cur: Pt[] = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  // The last quadratic control point, for T.
  let qx = 0;
  let qy = 0;
  let lastQ = false;
  let cmd = '';
  let i = 0;
  const num = (): number => {
    const t = tokens[i++];
    if (t === undefined || /[a-z]/i.test(t)) throw new Error(`icon-png: bad path ${d}`);
    return Number(t);
  };
  const quad = (cx: number, cy: number, ex: number, ey: number) => {
    for (let k = 1; k <= CURVE_STEPS; k++) {
      const t = k / CURVE_STEPS;
      const u = 1 - t;
      cur.push([u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey]);
    }
    qx = cx;
    qy = cy;
    x = ex;
    y = ey;
    lastQ = true;
  };
  const end = (isClosed: boolean) => {
    if (cur.length > 1) {
      lines.push(cur);
      closed.push(isClosed);
    }
    cur = [];
  };
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (/[a-z]/i.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'z' || cmd === 'Z') {
        end(true);
        x = sx;
        y = sy;
        lastQ = false;
        continue;
      }
    }
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M': {
        end(false);
        x = ox + num();
        y = oy + num();
        sx = x;
        sy = y;
        cur.push([x, y]);
        lastQ = false;
        // Further pairs after M are lines.
        cmd = rel ? 'l' : 'L';
        break;
      }
      case 'L':
        x = ox + num();
        y = oy + num();
        cur.push([x, y]);
        lastQ = false;
        break;
      case 'H':
        x = ox + num();
        cur.push([x, y]);
        lastQ = false;
        break;
      case 'V':
        y = oy + num();
        cur.push([x, y]);
        lastQ = false;
        break;
      case 'Q': {
        const cx = ox + num();
        const cy = oy + num();
        quad(cx, cy, ox + num(), oy + num());
        break;
      }
      case 'T': {
        const cx = lastQ ? 2 * x - qx : x;
        const cy = lastQ ? 2 * y - qy : y;
        quad(cx, cy, ox + num(), oy + num());
        break;
      }
      default:
        throw new Error(`icon-png: path command ${cmd} not supported`);
    }
  }
  end(false);
  return { lines, closed };
}

/** The icon SVG as a background and shapes, in drawing order. */
function parse(svg: string): { size: number; bg: Rgb; shapes: Shape[] } {
  const view = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  if (!view || view[1] !== view[2]) throw new Error('icon-png: need a square viewBox at 0 0');
  const size = Number(view[1]);
  const rectTag = /<rect\b[^>]*>/.exec(svg)?.[0];
  if (!rectTag) throw new Error('icon-png: need a background <rect>');
  const rect = attrs(rectTag);
  const bg = hex(rect.fill);
  if (!bg) throw new Error('icon-png: the background needs a fill');
  const shapes: Shape[] = [];
  for (const m of svg.matchAll(/<path\b[^>]*>/g)) {
    const a = attrs(m[0]);
    const { lines, closed } = flattenPath(a.d ?? '');
    const stroke = hex(a.stroke);
    const half = stroke ? Number(a['stroke-width'] ?? 1) / 2 : 0;
    const box: [number, number, number, number] = [
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];
    for (const line of lines) {
      for (const [px, py] of line) {
        box[0] = Math.min(box[0], px - half);
        box[1] = Math.min(box[1], py - half);
        box[2] = Math.max(box[2], px + half);
        box[3] = Math.max(box[3], py + half);
      }
    }
    // SVG's default fill is black; the icon always names one, so default to none here.
    shapes.push({ lines, closed, fill: hex(a.fill), stroke, half, box });
  }
  // A rounded background (rx) is drawn square: iOS rounds the corners itself.
  return { size, bg, shapes };
}

function inside(lines: Pt[][], x: number, y: number): boolean {
  let wind = 0;
  for (const line of lines) {
    for (let k = 0; k < line.length; k++) {
      const [ax, ay] = line[k]!;
      const [bx, by] = line[(k + 1) % line.length]!;
      if (ay <= y) {
        if (by > y && (bx - ax) * (y - ay) - (x - ax) * (by - ay) > 0) wind++;
      } else if (by <= y && (bx - ax) * (y - ay) - (x - ax) * (by - ay) < 0) wind--;
    }
  }
  return wind !== 0;
}

function near(shape: Shape, x: number, y: number): boolean {
  const r2 = shape.half * shape.half;
  for (let l = 0; l < shape.lines.length; l++) {
    const line = shape.lines[l]!;
    const n = shape.closed[l] ? line.length : line.length - 1;
    for (let k = 0; k < n; k++) {
      const [ax, ay] = line[k]!;
      const [bx, by] = line[(k + 1) % line.length]!;
      const dx = bx - ax;
      const dy = by - ay;
      const len = dx * dx + dy * dy;
      const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
      const ex = ax + t * dx - x;
      const ey = ay + t * dy - y;
      if (ex * ex + ey * ey <= r2) return true;
    }
  }
  return false;
}

/** The SVG drawn at `px`×`px`: RGB bytes, row by row. Opaque (the icon is full-bleed). */
export function rasterizeIcon(svg: string, px: number): Uint8Array {
  const { size, bg, shapes } = parse(svg);
  const SS = 4;
  const out = new Uint8Array(px * px * 3);
  const unit = size / px;
  for (let py = 0; py < px; py++) {
    for (let pxi = 0; pxi < px; pxi++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (pxi + (sx + 0.5) / SS) * unit;
          const y = (py + (sy + 0.5) / SS) * unit;
          let c: Rgb = bg;
          for (const s of shapes) {
            if (x < s.box[0] || y < s.box[1] || x > s.box[2] || y > s.box[3]) continue;
            if (s.fill && inside(s.lines, x, y)) c = s.fill;
            if (s.stroke && near(s, x, y)) c = s.stroke;
          }
          r += c[0];
          g += c[1];
          b += c[2];
        }
      }
      const o = (py * px + pxi) * 3;
      const n = SS * SS;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
    }
  }
  return out;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let k = 0; k < 4; k++) out[4 + k] = type.charCodeAt(k);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** RGB rows as a PNG file (8-bit truecolor, no filter). `deflate` is zlib's (RFC 1950). */
export function encodePng(
  rgb: Uint8Array,
  width: number,
  height: number,
  deflate: (raw: Uint8Array) => Uint8Array,
): Uint8Array {
  const raw = new Uint8Array(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflate(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Apple's home-screen icon size (iPhone, @3x). */
export const TOUCH_ICON_PX = 180;
export const TOUCH_ICON_FILE = 'apple-touch-icon.png';
