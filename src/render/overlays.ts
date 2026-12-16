/**
 * Marks drawn over the board: hover, selection reach and targets, the Drowned's telegraphs
 * (signal fills, arrows, lob arcs), spawn marks, the Almanac's weather band and a static
 * preview of an action (chains, pushes, bumps, damage pips, house hits, kills).
 *
 * Colour rules (docs/design.md): signal orange only for an enemy hit on a tile; charge for your
 * lightning and focus; rime for cold; weather as hatching, never a fill. Icons, not text.
 */
import type { AlmanacCard, Coord, GameEvent, Intent, Preview } from '../rules/types';
import type { Assets } from './assets';
import type { boardQuery } from './board-query';
import { GLOW, HEX, lin } from './colors';
import type { Drawer, Rgba } from './draw';
import {
  type Attacker,
  CATCH,
  CHAIN,
  DIG,
  DIR_X,
  DIR_Y,
  type DragMark,
  FROST,
  type HitSink,
  intentDrag,
  intentPointer,
  intentTiles,
  MAX_LANES,
  type Pointer,
} from './intents';
import { type BoardSpace, HOUSE_H, LAND_Y, ROOF_H, standOf, topOf } from './layout';
import type { BoardModel, UnitView } from './model';

const C = {
  signal: lin(HEX.signal),
  signalFill: lin(HEX.signal, 0.34),
  charge: lin(HEX.charge),
  chargeFill: lin(HEX.charge, 0.14),
  deploy: lin(HEX.bone, 0.75),
  targetFill: lin(HEX.charge, 0.2),
  targetDot: lin(HEX.bone, 0.9),
  bone: lin(HEX.bone, 0.55),
  hover: lin(HEX.whitewash, 0.85),
  reach: lin(HEX.whitewash, 0.32),
  reachFill: lin(HEX.whitewash, 0.06),
  rime: lin(HEX.rime, 0.9),
  rimeFill: lin(HEX.rime, 0.22),
  gale: lin(HEX.gale, 0.3),
  push: lin(HEX.whitewash, 0.95),
  ghost: lin(HEX.whitewash, 0.4),
  kill: lin(HEX.whitewash, 0.95),
  pipLost: lin(HEX.signal, 1),
  edge: lin(HEX.outline, 0.9),
  pipKeep: lin(HEX.whitewash, 1),
  tide: lin(HEX.tide, 0.5, 2),
};

/** The camera's yaw: an upright mark turned by it faces the camera. */
const YAW = Math.PI / 4;

/** Lift above a tile's top so marks never z-fight it. */
const ABOVE = 0.012;

/** One static preview mark, built once per showPreview. */
interface Mark {
  mesh:
    | 'frame'
    | 'brackets'
    | 'arrow'
    | 'cross'
    | 'burst'
    | 'quad'
    | 'cube'
    | 'ball'
    | 'hatch'
    | 'ring'
    | 'dashFrame'
    | 'zigzag';
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rot: number;
  c: Rgba;
  emissive: number;
  /** 0: steady; 1: blink (lost pips, house hits). */
  blink: number;
}

export interface Selection {
  unit: string;
  reach: readonly Coord[];
  targets: readonly Coord[];
}

export class Overlays {
  hoverTile: Coord | null = null;
  sel: Selection | null = null;
  private marks: Mark[] = [];
  /** House tiles a preview hits (their windows dim in the preview). */
  previewHouses: Coord[] = [];
  /** Tutorial cue (D-023): tiles and a unit outlined in charge; null when off. */
  cueTiles: readonly Coord[] | null = null;
  cueUnit: string | null = null;

  constructor(
    private readonly a: Assets,
    private readonly model: BoardModel,
    private readonly space: BoardSpace,
    private readonly board: ReturnType<typeof boardQuery>,
  ) {}

  private topAt(x: number, y: number): number {
    const t = this.model.tile(x, y);
    return t ? topOf(t.kind) : 0;
  }

  /** A flat mark on tile (x, y). */
  private flat(
    d: Drawer,
    mesh: Mark['mesh'],
    x: number,
    y: number,
    c: Rgba,
    emissive: number,
    s = 1,
    lift = 0,
    rot = 0,
  ): void {
    const a = this.a;
    d.mesh(
      a[mesh],
      a.mark,
      this.space.wx(x),
      this.topAt(x, y) + ABOVE + lift,
      this.space.wz(y),
      s,
      1,
      s,
      rot,
      c,
      1,
      emissive,
      false,
    );
  }

  /** Arrow from tile a to tile b (flat, at the higher of the two tops). */
  private arrow(
    d: Drawer,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    c: Rgba,
    e: number,
    len = 0.7,
  ): void {
    const x0 = this.space.wx(ax);
    const z0 = this.space.wz(ay);
    const x1 = this.space.wx(bx);
    const z1 = this.space.wz(by);
    const y = Math.max(this.topAt(ax, ay), this.topAt(bx, by)) + ABOVE + 0.03;
    // Local +x maps to world (cos r, -sin r) in xz.
    const rot = Math.atan2(-(z1 - z0), x1 - x0);
    d.mesh(
      this.a.arrow,
      this.a.mark,
      (x0 + x1) / 2,
      y,
      (z0 + z1) / 2,
      len,
      1,
      0.8,
      rot,
      c,
      1,
      e,
      false,
    );
  }

  private isTarget(x: number, y: number): boolean {
    const t = this.sel?.targets;
    if (!t) return false;
    for (let i = 0; i < t.length; i++) if (t[i]!.x === x && t[i]!.y === y) return true;
    return false;
  }

  draw(d: Drawer, time: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    this.deploy(d, time);
    this.band(d, time);
    this.spawns(d, pulse);
    this.intents(d, time, pulse);
    this.selection(d);
    this.preview(d, time);
    const h = this.hoverTile;
    if (h && this.model.tile(h.x, h.y)) {
      if (this.isTarget(h.x, h.y)) {
        // The chosen tile: the one legal tile that glows (charge is focus).
        this.flat(d, 'quad', h.x, h.y, C.chargeFill, 0.3, 0.9);
        this.flat(
          d,
          'brackets',
          h.x,
          h.y,
          C.charge,
          GLOW.chargeSoft * (0.8 + 0.4 * pulse),
          0.94,
          0.004,
        );
      } else this.flat(d, 'frame', h.x, h.y, C.hover, 0, 1, 0.004);
    }
    this.cue(d, time);
  }

  // ── Deploy tiles: "the lit tiles". An unlit pale tint and a bone frame that breathes a
  //    little; no emissive (critic P1-4), so the three lights stay three.
  private deploy(d: Drawer, time: number): void {
    const tiles = this.model.deploy;
    if (tiles.length === 0) return;
    const breathe = 0.5 + 0.5 * Math.sin(time * 2.2);
    for (let i = 0; i < tiles.length; i++) {
      const p = tiles[i]!;
      if (!this.model.tile(p.x, p.y)) continue;
      const held = this.model.unitAt(p.x, p.y) !== null;
      const k = held ? 0.55 : 1;
      this.flat(d, 'quad', p.x, p.y, C.targetFill, 0, 0.9);
      this.flat(d, 'frame', p.x, p.y, C.deploy, 0, 0.8 + 0.03 * breathe * k, 0.003);
    }
  }

  // ── Tutorial cue (D-023): charge brackets on the cued tiles, a charge frame round the cued
  //    unit's whole footprint, both pulsing so the eye goes there first.
  private cue(d: Drawer, time: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    // Peaks at full charge (it blooms: this is focus, which charge owns), dips to soft.
    const glow = GLOW.chargeSoft + (GLOW.charge - GLOW.chargeSoft) * pulse;
    const tiles = this.cueTiles;
    if (tiles) {
      for (let i = 0; i < tiles.length; i++) {
        const p = tiles[i]!;
        if (!this.model.tile(p.x, p.y)) continue;
        this.flat(d, 'quad', p.x, p.y, C.chargeFill, 0.4 + 0.3 * pulse, 0.94, 0.001);
        this.flat(d, 'frame', p.x, p.y, C.charge, glow, 0.94, 0.007);
        this.flat(d, 'brackets', p.x, p.y, C.charge, glow, 1.06 + 0.05 * pulse, 0.008);
      }
    }
    if (this.cueUnit === null) return;
    const u = this.model.unitById(this.cueUnit);
    if (!u || u.gone) return;
    const ux = Math.round(u.x);
    const uy = Math.round(u.y);
    const n = u.size;
    const cx = this.space.wx(ux) + (n - 1) / 2;
    const cz = this.space.wz(uy) + (n - 1) / 2;
    let top = 0;
    for (let yy = uy; yy < uy + n; yy++)
      for (let xx = ux; xx < ux + n; xx++) top = Math.max(top, this.topAt(xx, yy));
    const y = top + ABOVE + 0.009;
    // A frame on the footprint, and brackets that breathe out past it (a unit stands on the
    // frame and hides some of it; the brackets stay clear of its feet).
    const s = n * (1.18 + 0.08 * pulse);
    d.mesh(
      this.a.frame,
      this.a.mark,
      cx,
      y,
      cz,
      n * 0.96,
      1,
      n * 0.96,
      0,
      C.charge,
      1,
      glow,
      false,
    );
    d.mesh(this.a.brackets, this.a.mark, cx, y, cz, s, 1, s, 0, C.charge, 1, glow, false);
  }

  // ── The Almanac's weather band: hatching over the rows/columns it will hit ───────────────
  private band(d: Drawer, time: number): void {
    const card: AlmanacCard | null = this.model.card;
    if (!card) return;
    const m = this.model;
    if (card.kind === 'squall') {
      for (let i = 0; i < card.marks.length; i++) {
        const p = card.marks[i]!;
        this.flat(d, 'brackets', p.x, p.y, C.charge, GLOW.chargeSoft * 0.6, 0.82);
        this.flat(d, 'hatch', p.x, p.y, C.gale, 0.1, 1, 0.002);
      }
      return;
    }
    if (card.kind !== 'rain' && card.kind !== 'gust' && card.kind !== 'frost') return;
    const c = card.kind === 'frost' ? C.rimeFill : C.gale;
    for (let b = 0; b < card.bands.length; b++) {
      const idx = card.bands[b]!;
      const n = card.axis === 'row' ? m.w : m.h;
      for (let i = 0; i < n; i++) {
        const x = card.axis === 'row' ? i : idx;
        const y = card.axis === 'row' ? idx : i;
        this.flat(d, 'hatch', x, y, c, card.kind === 'frost' ? 0.2 : 0.08, 1, 0.002);
        if (card.kind === 'gust' && card.dir && i % 2 === 1) {
          const dx = DIR_X[card.dir];
          const dy = DIR_Y[card.dir];
          const slide = ((time * 0.8) % 1) * 0.4 - 0.2;
          const rot = Math.atan2(-dy, dx);
          d.mesh(
            this.a.arrow,
            this.a.mark,
            this.space.wx(x) + dx * slide,
            this.topAt(x, y) + 0.05,
            this.space.wz(y) + dy * slide,
            0.5,
            1,
            0.5,
            rot,
            C.gale,
            1,
            0.1,
            false,
          );
        }
      }
    }
  }

  // ── Spawn marks: a signal ring where a Drowned will surface (hidden ones never shown) ─────
  private spawns(d: Drawer, pulse: number): void {
    const s = this.model.spawns;
    for (let i = 0; i < s.length; i++) {
      const m = s[i]!;
      if (m.hidden) continue;
      this.flat(d, 'ring', m.x, m.y, C.signal, GLOW.signalFill + 0.25 * pulse, 1, 0.01);
      this.flat(d, 'ring', m.x, m.y, C.signal, GLOW.signalFill * 0.6, 0.55, 0.01);
      // A centre diamond, so a spawn isn't only "a yellow ring" under red-green loss (a11y R1).
      this.flat(d, 'quad', m.x, m.y, C.signal, GLOW.signalFill, 0.13, 0.012, YAW);
    }
  }

  // ── Intents: signal fills on each target tile, an arrow or arc from the attacker ──────────
  private intents(d: Drawer, time: number, pulse: number): void {
    const units = this.model.units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      // A conductive boss standing in water: the water's ripple runs on under it, so the
      // chain's path reads through its tile (bosses.md, the Dredger and the Choir).
      if (this.board.conducting(u)) {
        const x = Math.round(u.x);
        const y = Math.round(u.y);
        this.flat(d, 'ring', x, y, C.tide, 0, 0.92, 0.008);
        this.flat(d, 'ring', x, y, C.tide, 0, 0.66, 0.008);
      }
      if (u.gone || !u.intent || u.side !== 'drowned' || u.frozen) continue;
      this.intent(d, u, u.intent, time, pulse);
    }
  }

  /** A frost tile (the Choir): rime, not signal. Cold, dashed like every Drowned telegraph. */
  private frostTile(d: Drawer, x: number, y: number, pulse: number): void {
    const t = this.model.tile(x, y);
    if (!t) return;
    // Houses are untouched by the song: frame only.
    if (t.kind !== 'house') this.flat(d, 'quad', x, y, C.rimeFill, 0, 0.92);
    this.flat(d, 'dashFrame', x, y, C.rime, GLOW.rime * (0.6 + 0.4 * pulse), 0.92, 0.003);
  }

  /** A tile the Anchor's chain runs over without catching: two links, no fill. */
  private chainTile(d: Drawer, x: number, y: number, pulse: number, rot: number): void {
    const e = GLOW.signal * (0.5 + 0.3 * pulse);
    this.flat(d, 'ring', x, y, C.signal, e, 0.34, 0.01, rot);
    this.flat(d, 'dashFrame', x, y, C.signal, e * 0.6, 0.6, 0.003);
  }

  /** Where the chain drags what it caught: one arrow per tile, and how it ends. */
  private dragMarks(d: Drawer, m: DragMark): void {
    if (m.resisted) return;
    let x = m.x;
    let y = m.y;
    for (let k = 0; k < m.steps; k++) {
      this.arrow(d, x, y, x + m.dx, y + m.dy, C.signal, GLOW.signal, 0.62);
      x += m.dx;
      y += m.dy;
    }
    if (m.fall && m.bx === m.x && m.by === m.y) {
      // Lost in a chasm at the end of the drag.
      this.flat(d, 'cross', x, y, C.kill, 0, 0.6, 0.02, YAW);
    } else if (m.fall) {
      // Dragged into the eye: eaten.
      this.arrow(d, x, y, m.bx, m.by, C.signal, GLOW.signal, 0.62);
      this.flat(d, 'cross', x, y, C.kill, 0, 0.6, 0.02, YAW);
    } else if (m.bump) {
      // Stopped by a blocker: a bump (1 each; a house is hit).
      const bx = (x + m.bx) / 2;
      const by = (y + m.by) / 2;
      this.flat(d, 'burst', bx, by, C.signal, GLOW.signal, 0.5, 0.06);
    }
  }

  /**
   * A tile the Drowned will hit: a signal fill and a dashed signal frame (the dashes set it
   * apart from charge brackets and reach frames by shape, a11y R1). A house gets no fill, so
   * its lamp glow and the threat don't merge, and a target over its roof instead.
   */
  private hitTile(d: Drawer, x: number, y: number, pulse: number): void {
    const t = this.model.tile(x, y);
    if (!t) return;
    const house = t.kind === 'house';
    if (!house) {
      this.flat(d, 'quad', x, y, C.signalFill, GLOW.signalFill * (0.7 + 0.3 * pulse), 0.92);
    }
    this.flat(d, 'dashFrame', x, y, C.signal, GLOW.signal * (0.6 + 0.4 * pulse), 0.92, 0.003);
    if (house) this.target(d, x, y, pulse);
  }

  /** The house-threat target, standing over the roof and turned to face the camera. */
  private target(d: Drawer, x: number, y: number, pulse: number): void {
    const a = this.a;
    const wx = this.space.wx(x);
    const wz = this.space.wz(y);
    const wy = LAND_Y + HOUSE_H + ROOF_H + 0.24;
    // The camera looks along (-1, -, -1): its edge sits a hair further away than the glyph.
    const back = 0.02;
    d.mesh(a.targetEdge, a.mark, wx - back, wy, wz - back, 1, 1, 1, YAW, C.edge, 1, 0, false);
    const glow = GLOW.signal * (0.7 + 0.3 * pulse);
    d.mesh(a.target, a.mark, wx, wy, wz, 1, 1, 1, YAW, C.signal, 1, glow, false);
  }

  /**
   * One intent, from the table in intents.ts: every tile it hits gets a hit mark, a tile it digs
   * gets a tide hatch as well (it will turn to water), and its pointer draws as an arrow or a
   * lob arc. No allocation: the sink and the scratch attacker and pointer live on the class.
   */
  private intent(d: Drawer, u: UnitView, it: Intent, time: number, pulse: number): void {
    const at = this.attacker;
    at.x = Math.round(u.x);
    at.y = Math.round(u.y);
    at.size = u.size;
    at.fx = u.x;
    at.fy = u.y;
    this.sinkD = d;
    this.sinkPulse = pulse;
    this.sinkRot = it.kind === 'line' ? (it.dir === 'N' || it.dir === 'S' ? Math.PI / 2 : 0) : 0;
    intentTiles(at, it, this.sink, this.board);
    this.sinkD = null;
    const p = this.pointer;
    // A two-way chain (the Anchor) has a pointer and a drag per lane.
    for (let lane = 0; lane < MAX_LANES; lane++) {
      if (intentDrag(at, it, this.board, this.drag, lane)) this.dragMarks(d, this.drag);
      if (!intentPointer(at, it, p, lane)) continue;
      if (p.kind === 'arc') this.lobArc(d, p.ax, p.ay, p.bx, p.by, time);
      else this.arrow(d, p.ax, p.ay, p.bx, p.by, C.signal, GLOW.signal, 0.5);
    }
  }

  private readonly attacker: Attacker = { x: 0, y: 0, size: 1, fx: 0, fy: 0 };
  private readonly pointer: Pointer = { kind: 'arrow', ax: 0, ay: 0, bx: 0, by: 0 };
  private sinkD: Drawer | null = null;
  private sinkPulse = 0;
  private sinkRot = 0;
  private readonly drag: DragMark = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    want: 0,
    steps: 0,
    resisted: 0,
    bump: 0,
    bx: 0,
    by: 0,
    fall: 0,
  };
  private readonly sink: HitSink = (x, y, flags) => {
    const d = this.sinkD;
    if (!d) return;
    if (flags & FROST) this.frostTile(d, x, y, this.sinkPulse);
    else if (flags & CHAIN && !(flags & CATCH))
      this.chainTile(d, x, y, this.sinkPulse, this.sinkRot);
    else this.hitTile(d, x, y, this.sinkPulse);
    if (flags & DIG && this.model.tile(x, y)?.kind === 'ground') {
      this.flat(d, 'hatch', x, y, C.tide, 0, 0.8, 0.006);
    }
  };

  /**
   * A dashed signal parabola from the spitter's nozzle to tile (bx, by), ending on the hit
   * tile's frame (critic P1-8). Dashes are runs of close dots (the mark meshes turn only about
   * y, so a tilted stroke can't follow the curve); the pattern creeps toward the target.
   */
  private lobArc(d: Drawer, ax: number, ay: number, bx: number, by: number, time: number): void {
    const N = 36;
    const DASH = 3;
    const PERIOD = 5;
    const x0 = this.space.wx(ax);
    const z0 = this.space.wz(ay);
    const x1 = this.space.wx(bx);
    const z1 = this.space.wz(by);
    const ta = this.model.tile(Math.round(ax), Math.round(ay));
    const y0 = (ta ? standOf(ta.kind) : 0) + 0.45;
    const y1 = this.topAt(bx, by) + ABOVE;
    const dist = Math.hypot(x1 - x0, z1 - z0);
    // Low enough that the fall onto the target stays readable past a house's roof.
    const hgt = 0.6 + dist * 0.15;
    const shift = Math.floor(time * 8) % PERIOD;
    for (let i = 0; i <= N; i++) {
      if ((i + PERIOD - shift) % PERIOD >= DASH) continue;
      const t = i / N;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = y0 + (y1 - y0) * t + 4 * hgt * t * (1 - t);
      d.mesh(
        this.a.ball,
        this.a.mark,
        x,
        y,
        z,
        0.06,
        0.06,
        0.06,
        0,
        C.signal,
        1,
        GLOW.signal,
        false,
      );
    }
  }

  // ── Selection: the unit's tile, its reach (dim frames) and its targets (charge brackets) ──
  private selection(d: Drawer): void {
    const s = this.sel;
    if (!s) return;
    for (let i = 0; i < s.reach.length; i++) {
      const p = s.reach[i]!;
      this.flat(d, 'quad', p.x, p.y, C.reachFill, 0, 0.9);
      this.flat(d, 'frame', p.x, p.y, C.reach, 0, 0.86, 0.002);
    }
    // Legal tiles (move, deploy, targets): an unlit pale tint and a small diamond at the centre,
    // never a glow (critic P1-4). Only the hovered legal tile lights up, in draw().
    for (let i = 0; i < s.targets.length; i++) {
      const p = s.targets[i]!;
      this.flat(d, 'quad', p.x, p.y, C.targetFill, 0, 0.9);
      this.flat(d, 'quad', p.x, p.y, C.targetDot, 0, 0.2, 0.002, Math.PI / 4);
    }
    const u = this.model.byId.get(s.unit);
    if (u && !u.gone) {
      const ux = Math.round(u.x);
      const uy = Math.round(u.y);
      const sz = u.size;
      const a = this.a;
      d.mesh(
        a.brackets,
        a.mark,
        this.space.wx(ux) + (sz - 1) / 2,
        this.topAt(ux, uy) + ABOVE + 0.006,
        this.space.wz(uy) + (sz - 1) / 2,
        sz * 1.02,
        1,
        sz * 1.02,
        0,
        C.charge,
        1,
        GLOW.charge,
        false,
      );
    }
  }

  // ── Preview: built once from the preview's events, drawn statically ──────────────────────
  setPreview(p: Preview | null): void {
    this.marks = [];
    this.previewHouses = [];
    if (!p) return;
    const pos = new Map<string, Coord>();
    for (const u of this.model.units) pos.set(u.id, { x: Math.round(u.x), y: Math.round(u.y) });
    const hp = new Map<string, { hp: number; max: number; before: number }>();
    for (const u of this.model.units) hp.set(u.id, { hp: u.hp, max: u.maxHp, before: u.hp });
    for (const e of p.events) this.previewEvent(e, pos, hp);
    // Damage pips: for every unit that lost HP, its remaining pips plus the lost ones blinking.
    for (const [id, h] of hp) {
      if (h.hp >= h.before) continue;
      const at = pos.get(id);
      const u = this.model.byId.get(id);
      if (!at || !u) continue;
      const top =
        this.topAt(at.x, at.y) + (u.side === 'wright' ? 1.38 : 0.86) * (u.size === 2 ? 1.6 : 1);
      const n = h.max;
      const w = 0.13;
      const gap = 0.04;
      const span = n * w + (n - 1) * gap;
      const cx = this.space.wx(at.x) + (u.size - 1) / 2;
      const cz = this.space.wz(at.y) + (u.size - 1) / 2;
      for (let i = 0; i < n; i++) {
        const o = -span / 2 + i * (w + gap) + w / 2;
        const lost = i >= h.hp && i < h.before;
        if (i >= h.before) continue;
        this.marks.push({
          mesh: 'cube',
          x: cx - o * Math.SQRT1_2,
          y: top,
          z: cz + o * Math.SQRT1_2,
          sx: w,
          sy: 0.07,
          sz: w,
          rot: Math.PI / 4,
          c: lost ? C.pipLost : C.pipKeep,
          emissive: lost ? GLOW.signal : 0.4,
          blink: lost ? 1 : 0,
        });
      }
    }
  }

  private mark(
    mesh: Mark['mesh'],
    x: number,
    y: number,
    c: Rgba,
    emissive: number,
    s = 1,
    lift = 0,
    rot = 0,
    blink = 0,
  ): void {
    this.marks.push({
      mesh,
      x: this.space.wx(x),
      y: this.topAt(x, y) + ABOVE + lift,
      z: this.space.wz(y),
      sx: s,
      sy: 1,
      sz: s,
      rot,
      c,
      emissive,
      blink,
    });
  }

  private previewEvent(
    e: GameEvent,
    pos: Map<string, Coord>,
    hp: Map<string, { hp: number; max: number; before: number }>,
  ): void {
    switch (e.type) {
      case 'strike':
        this.mark('brackets', e.at.x, e.at.y, C.charge, GLOW.charge, 0.95, 0.004);
        this.mark('quad', e.at.x, e.at.y, C.chargeFill, 0.4, 0.9);
        break;
      case 'chain': {
        this.mark('brackets', e.to.x, e.to.y, C.charge, GLOW.chargeSoft, 0.8, 0.004);
        // A zigzag between the two tile centres (a11y R1: a lightning stroke, not a plain bar).
        const x0 = this.space.wx(e.from.x);
        const z0 = this.space.wz(e.from.y);
        const x1 = this.space.wx(e.to.x);
        const z1 = this.space.wz(e.to.y);
        const y = Math.max(this.topAt(e.from.x, e.from.y), this.topAt(e.to.x, e.to.y)) + 0.18;
        this.marks.push({
          mesh: 'zigzag',
          x: (x0 + x1) / 2,
          y,
          z: (z0 + z1) / 2,
          sx: Math.hypot(x1 - x0, z1 - z0),
          sy: 1,
          sz: 1,
          rot: Math.atan2(-(z1 - z0), x1 - x0),
          c: C.charge,
          emissive: GLOW.charge,
          blink: 0,
        });
        break;
      }
      case 'move':
      case 'enemyMove': {
        for (let i = 1; i < e.path.length; i++) {
          const p = e.path[i]!;
          this.mark('ball', p.x, p.y, C.charge, GLOW.chargeSoft, 0.1, 0.06);
        }
        const last = e.path[e.path.length - 1];
        if (last) pos.set(e.unit, { x: last.x, y: last.y });
        break;
      }
      case 'push': {
        const dx = e.to.x - e.from.x;
        const dy = e.to.y - e.from.y;
        this.mark(
          'arrow',
          e.from.x + dx * 0.5,
          e.from.y + dy * 0.5,
          C.push,
          0.5,
          0.8,
          0.05,
          Math.atan2(-dy, dx),
        );
        this.mark('frame', e.to.x, e.to.y, C.ghost, 0.3, 0.82, 0.004);
        pos.set(e.unit, { x: e.to.x, y: e.to.y });
        break;
      }
      case 'pushResisted':
      case 'pushEdge':
        this.mark('frame', e.at.x, e.at.y, C.bone, 0.2, 0.7, 0.004);
        break;
      case 'bump': {
        const ix = e.into.at.x;
        const iy = e.into.at.y;
        const bx = (e.at.x + ix) / 2;
        const by = (e.at.y + iy) / 2;
        this.marks.push({
          mesh: 'burst',
          x: this.space.wx(bx),
          y: Math.max(this.topAt(e.at.x, e.at.y), this.topAt(ix, iy)) + 0.3,
          z: this.space.wz(by),
          sx: 0.6,
          sy: 1,
          sz: 0.6,
          rot: 0,
          c: C.push,
          emissive: 0.6,
          blink: 0,
        });
        break;
      }
      case 'damage': {
        const h = hp.get(e.unit);
        if (h) h.hp = Math.min(h.hp, e.hpAfter);
        pos.set(e.unit, { x: e.at.x, y: e.at.y });
        break;
      }
      case 'death':
      case 'fall':
        this.mark('cross', e.at.x, e.at.y, C.kill, 0.6, 0.7, 0.5);
        break;
      case 'eaten':
        this.mark('cross', e.from.x, e.from.y, C.kill, 0.6, 0.7, 0.5);
        break;
      case 'houseHit':
        this.mark('frame', e.at.x, e.at.y, C.signal, GLOW.signal, 1, 0.004, 0, 1);
        this.previewHouses.push(e.at);
        break;
      case 'freeze':
        this.mark('frame', e.at.x, e.at.y, C.rime, GLOW.rime, 0.9, 0.004);
        break;
      case 'tile':
        if (e.to === 'ice')
          this.mark('quad', e.at.x, e.at.y, C.rimeFill, GLOW.rime * 0.5, 0.9, 0.06);
        else if (e.to === 'water') this.mark('quad', e.at.x, e.at.y, C.tide, 0.1, 0.9, 0.004);
        break;
      default:
        break;
    }
  }

  private preview(d: Drawer, time: number): void {
    const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 7));
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i]!;
      const k = m.blink ? blink : 1;
      d.mesh(
        this.a[m.mesh],
        this.a.mark,
        m.x,
        m.y,
        m.z,
        m.sx,
        m.sy,
        m.sz,
        m.rot,
        m.c,
        k,
        m.emissive * k,
        false,
      );
    }
  }
}
