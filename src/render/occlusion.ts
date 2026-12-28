/**
 * Occlusion (critic P1-6): a unit, an intent's hit tile or a spawn mark standing behind a
 * house, a hill or a taller model must stay readable. Rather than outline what is hidden (the
 * engine has no "greater" depth test, so an x-ray pass would draw everywhere), the occluder
 * fades: houses, rocks and mountains go to the see-through ghost (houses keep their lit
 * windows, so the lamp still reads), models go blended. Nothing new glows.
 *
 * The test is analytic and allocation-free. The camera's yaw is fixed at π/4, so a world point
 * (X, Y, Z) lands on screen at u = (X − Z)/√2 across and v = Y·cos p − (X + Z)/√2·sin p up,
 * for pitch p. Each thing is a vertical box on its footprint; its screen rect follows from that.
 * An occluder fades when it stands nearer the camera (its footprint's x + y is larger) and its
 * rect covers enough of a target's rect.
 *
 * A unit the player is aiming at never fades (critic3 R-013/R-015): while an ability is armed,
 * every unit standing on one of its target tiles (`keepTiles`) and every unit the pending
 * preview touches (`keepIds`) stays solid. What it hides behind it shows through the units
 * x-ray instead.
 *
 * Units fade only for a subject (polish7, critic6 P2-3): a unit in front fades only when it hides
 * a unit the armed ability can target (one on a `keepTiles` tile) or a unit the pending preview
 * changes (`keepIds`). An empty target tile fades terrain only (camera17). A house, an intent's hit tile, a spawn mark or a cue tile fades
 * terrain only. The picked wright (`keepSelf`) never fades, wherever her model stands, so the
 * one acting and her preview are never ghosts.
 *
 * Idle wrights (glyph9, critic8 P3): with nothing armed and nothing previewed, every wright is a
 * subject for the other wrights only, so two wrights deployed one behind the other on screen
 * both read: the one in front ghosts. The picked wright still never fades, and no Drowned fades
 * for a wright here (polish7's quiet board stays quiet).
 */
import type { Coord, UnitId } from '../rules/types';
import { type Attacker, type BoardQuery, intentTiles } from './intents';
import { HOUSE_H, LAND_Y, MOUNTAIN_H, ROCK_H, ROOF_H, topOf } from './layout';
import type { BoardModel, UnitView } from './model';

/** Share of a target's screen rect an occluder must cover before it fades. */
const COVER = 0.22;
/**
 * The share a model in front need cover of another unit before it fades (critic5: a crab
 * half behind Wren read as hers). Lower than terrain's: a unit is small, and a sliver of a
 * Drowned behind a wright's robe reads as part of her.
 */
const COVER_UNIT = 0.1;
/**
 * hero30 (panel23f-a P4: "Hesper's sprite is… half hidden" at the landscape B3 start): what an
 * idle wright in front must cover of the wright behind before she ghosts. At a low camera a hero
 * two tiles nearer clips the feet of the one behind; ghosting her for that sliver made her the
 * unreadable one. Only a real stack (about a third hidden) fades the front hero now.
 */
const COVER_IDLE = 0.3;
/** daily31: the least across gap that says two neighbouring heroes have stepped apart. */
const STEPPED = 0.08;
/** Screen-u distance under which two wrights stand in one column (a column is √½ across). */
const SAME_COLUMN = Math.SQRT1_2 / 2;
/** How far a faded occluder goes: terrain "see" amount, and a model's alpha. */
export const TERRAIN_FADE = 0.72;
/** 0.5, not 0.38: a ghost must still read as who it is (critic3: aimed-at units vanished). */
export const UNIT_FADE_ALPHA = 0.5;
/** Fade speed, per second (0 → 1 in ~0.15 s). */
const RATE = 7;
/** Most units the pass tracks. */
const MAX_UNITS = 48;

/** Which models in front of a target fade (`fadeFront`): none, every unit, or wrights only. */
const NONE = 0;
const ALL = 1;
const WRIGHTS = 2;

/** Occluder footprint half-widths and heights for terrain, world units. */
const HOUSE = { r: 0.37, h: HOUSE_H + ROOF_H };
const ROCK = { r: 0.33, h: ROCK_H };
const MOUNTAIN = { r: 0.45, h: MOUNTAIN_H };

/** A unit's box: centre (cx, cz), half-width r, feet y0, top y1. Filled by the caller. */
export interface UnitBox {
  cx: number;
  cz: number;
  r: number;
  y0: number;
  y1: number;
}

/** Screen rect scratch: u0, u1, v0, v1. */
type Rect = Float64Array;

export class Occlusion {
  /** Eased fade per tile (0 none, 1 full), for the terrain. */
  tileFade = new Float32Array(64);
  /** Fade goal per unit, by index into `model.units` (0 none, 1 full). */
  readonly unitFade = new Float32Array(MAX_UNITS);
  /** Turn the pass off (see-through already shows everything). */
  enabled = true;
  /** Tiles the armed ability may target: a unit standing on one never fades. Null: none. */
  keepTiles: readonly Coord[] | null = null;
  /** Units the pending preview touches: they never fade either. Null: none. */
  keepIds: ReadonlySet<UnitId> | null = null;
  /** The picked wright: she never fades (polish7). Null: none. */
  keepSelf: UnitId | null = null;

  private tileGoal = new Float32Array(64);
  private tileTarget = new Uint8Array(64);
  private readonly rect: Rect = new Float64Array(4);
  private readonly other: Rect = new Float64Array(4);
  private readonly box: UnitBox = { cx: 0, cz: 0, r: 0, y0: 0, y1: 0 };
  /** Unit rects and depths, filled once per pass. */
  private readonly uRect = new Float64Array(MAX_UNITS * 4);
  private readonly uDepth = new Float64Array(MAX_UNITS);
  private readonly uOk = new Uint8Array(MAX_UNITS);
  /** 1 for a unit that must stay solid (aimed at, or touched by the preview): a subject. */
  private readonly uKeep = new Uint8Array(MAX_UNITS);
  /** 1 for an idle wright: a subject for the wright models in front of it only (glyph9). */
  private readonly uIdle = new Uint8Array(MAX_UNITS);
  /** 1 for a unit that never fades: a subject, or the picked wright. */
  private readonly uSolid = new Uint8Array(MAX_UNITS);
  private readonly attacker: Attacker = { x: 0, y: 0, size: 1, fx: 0, fy: 0 };
  private sin = 0.5;
  private cos = 0.866;
  private wx0 = 0;
  private wz0 = 0;

  constructor(
    private readonly model: BoardModel,
    private readonly board: BoardQuery,
  ) {}

  private readonly markHit = (x: number, y: number): void => {
    const m = this.model;
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
    this.tileTarget[y * m.w + x] = 1;
  };

  /** Screen rect of a vertical box on footprint centre (cx, cz), world units. */
  private rectOf(out: Rect, cx: number, cz: number, r: number, y0: number, y1: number): void {
    const u = (cx - cz) * Math.SQRT1_2;
    const d = (cx + cz) * Math.SQRT1_2;
    const w = r * Math.SQRT2;
    out[0] = u - w;
    out[1] = u + w;
    out[2] = y0 * this.cos - (d + w) * this.sin;
    out[3] = y1 * this.cos - (d - w) * this.sin;
  }

  /** Share of rect `t` that rect `o` covers. */
  private static cover(o: Rect, t: Rect): number {
    const w = Math.min(o[1]!, t[1]!) - Math.max(o[0]!, t[0]!);
    const h = Math.min(o[3]!, t[3]!) - Math.max(o[2]!, t[2]!);
    if (w <= 0 || h <= 0) return 0;
    const area = (t[1]! - t[0]!) * (t[3]! - t[2]!);
    return area > 1e-9 ? (w * h) / area : 0;
  }

  /** The tile's terrain occluder rect into `out`; false when the tile stands nothing up. */
  private terrainRect(out: Rect, x: number, y: number): boolean {
    const t = this.model.tile(x, y);
    if (!t) return false;
    const s =
      t.kind === 'house'
        ? HOUSE
        : t.kind === 'rock'
          ? ROCK
          : t.kind === 'mountain'
            ? MOUNTAIN
            : null;
    if (!s) return false;
    this.rectOf(out, this.wx0 + x, this.wz0 + y, s.r, LAND_Y, LAND_Y + s.h);
    return true;
  }

  /**
   * One pass: find what must stay readable, fade what stands in front of it, ease the terrain.
   * `unitBox` fills a unit's box (false: skip it). `extra` adds tiles (the tutorial cue).
   */
  update(
    dt: number,
    pitch: number,
    unitBox: (u: UnitView, out: UnitBox) => boolean,
    extra: readonly Coord[] | null,
  ): void {
    const m = this.model;
    const n = m.w * m.h;
    if (this.tileFade.length < n) {
      this.tileFade = new Float32Array(n);
      this.tileGoal = new Float32Array(n);
      this.tileTarget = new Uint8Array(n);
    }
    this.sin = Math.sin(pitch);
    this.cos = Math.cos(pitch);
    this.wx0 = -m.w / 2 + 0.5;
    this.wz0 = -m.h / 2 + 0.5;
    this.tileGoal.fill(0, 0, n);
    this.unitFade.fill(0);
    this.tileTarget.fill(0, 0, n);
    const units = m.units;
    const nu = Math.min(units.length, MAX_UNITS);
    // Idle: no aim and no preview, so the wrights themselves are what the player reads.
    const idle = this.keepTiles === null && this.keepIds === null;

    if (this.enabled) {
      // Targets: every live unit, every tile an intent hits, spawn marks, cue tiles.
      const at = this.attacker;
      for (let i = 0; i < nu; i++) {
        const u = units[i]!;
        this.uOk[i] = 0;
        if (u.gone || u.alpha < 0.3 || !unitBox(u, this.box)) continue;
        const b = this.box;
        this.rectOf(this.rect, b.cx, b.cz, b.r, b.y0, b.y1);
        this.uRect.set(this.rect, i * 4);
        this.uDepth[i] = u.x + u.y + u.size - 1;
        this.uOk[i] = 1;
        this.uKeep[i] = this.kept(u) ? 1 : 0;
        this.uIdle[i] = idle && u.side === 'wright' ? 1 : 0;
        this.uSolid[i] = this.uKeep[i] || u.id === this.keepSelf ? 1 : 0;
        if (u.intent && u.side === 'drowned' && !u.frozen && !u.mired) {
          at.x = Math.round(u.x);
          at.y = Math.round(u.y);
          at.size = u.size;
          at.fx = u.x;
          at.fy = u.y;
          intentTiles(at, u.intent, this.markHit, this.board);
        }
      }
      for (let i = 0; i < m.spawns.length; i++) this.markHit(m.spawns[i]!.x, m.spawns[i]!.y);
      // Cue tiles (the tutorial's) fade terrain only: the units they point at are the subject,
      // and a wright ghosted for a cue tile behind it read as missing at deploy (critic3 t1-008).
      if (extra) {
        for (let i = 0; i < extra.length; i++) {
          const c = extra[i]!;
          if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) continue;
          const k = c.y * m.w + c.x;
          if (!this.tileTarget[k]) this.tileTarget[k] = 2;
        }
      }

      // Legal target tiles fade the terrain in front of them, never a unit (camera17, panel16
      // itb 37-wm): a hero ghosted for an empty lit tile behind her read as a translucent ghost
      // and left the player unsure where she stood. The tile still takes a tap through her body
      // (tap.ts), and a unit standing on a target tile is a subject (`kept`) as before.
      const keep = this.keepTiles;
      if (keep) {
        for (let k = 0; k < keep.length; k++) {
          const c = keep[k]!;
          if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) continue;
          this.tileTarget[c.y * m.w + c.x] = 3;
        }
      }

      // Unit targets. Every unit fades the terrain in front of it; only a subject (aimed at, or
      // changed by the preview) fades the units in front of it too.
      for (let i = 0; i < nu; i++) {
        if (!this.uOk[i]) continue;
        const t = this.rect;
        for (let k = 0; k < 4; k++) t[k] = this.uRect[i * 4 + k]!;
        const depth = this.uDepth[i]!;
        this.fadeFront(t, depth, i, -1, -1, this.uKeep[i] ? ALL : this.uIdle[i] ? WRIGHTS : NONE);
      }
      // Tile targets: the top diamond, a little inset.
      for (let y = 0; y < m.h; y++) {
        for (let x = 0; x < m.w; x++) {
          const kind = this.tileTarget[y * m.w + x]!;
          if (!kind) continue;
          const tile = m.tile(x, y)!;
          const top = tile.kind === 'house' ? LAND_Y + HOUSE.h + 0.3 : topOf(tile.kind);
          this.rectOf(this.rect, this.wx0 + x, this.wz0 + y, 0.4, top, top);
          this.fadeFront(this.rect, x + y, -1, x, y, NONE);
        }
      }
    }

    // Ease the terrain toward its goals.
    const step = Math.min(1, dt * RATE);
    for (let i = 0; i < n; i++) {
      const g = this.tileGoal[i]!;
      const f = this.tileFade[i]!;
      this.tileFade[i] = Math.abs(g - f) <= step ? g : f + Math.sign(g - f) * step;
    }
  }

  /** Whether a unit is aimed at or touched by the preview, so it must stay solid. */
  private kept(u: UnitView): boolean {
    if (this.keepIds?.has(u.id)) return true;
    const t = this.keepTiles;
    if (!t) return false;
    const ux = Math.round(u.x);
    const uy = Math.round(u.y);
    for (let k = 0; k < t.length; k++) {
      const c = t[k]!;
      if (c.x >= ux && c.y >= uy && c.x < ux + u.size && c.y < uy + u.size) return true;
    }
    return false;
  }

  /**
   * Fade every occluder nearer than `depth` that covers rect `t`. `self` is the target unit's
   * index (never its own occluder); (tx, ty) the target tile (a house there is the target).
   * `models`: which units in front fade too (NONE: terrain only; WRIGHTS: wright models only).
   */
  private fadeFront(
    t: Rect,
    depth: number,
    self: number,
    tx: number,
    ty: number,
    models: number,
  ): void {
    const m = this.model;
    const o = this.other;
    // Terrain in front: only tiles with a larger x + y can stand nearer.
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        if (x + y <= depth + 0.01) continue;
        if (x === tx && y === ty) continue;
        if (!this.terrainRect(o, x, y)) continue;
        if (Occlusion.cover(o, t) >= COVER) this.tileGoal[y * m.w + x] = 1;
      }
    }
    if (models === NONE) return;
    // Models in front.
    const units = m.units;
    const nu = Math.min(units.length, MAX_UNITS);
    for (let j = 0; j < nu; j++) {
      if (j === self || !this.uOk[j] || this.uSolid[j]) continue;
      if (this.uDepth[j]! <= depth + 0.01) continue;
      const u = units[j]!;
      if (models === WRIGHTS && u.side !== 'wright') continue;
      // A unit never fades for a tile in its own footprint (it is what stands there).
      if (tx >= 0) {
        const ux = Math.round(u.x);
        const uy = Math.round(u.y);
        if (tx >= ux && ty >= uy && tx < ux + u.size && ty < uy + u.size) continue;
      }
      for (let q = 0; q < 4; q++) o[q] = this.uRect[j * 4 + q]!;
      // Idle wrights ghost each other only on a real stack, one in the other's screen column
      // (readable1): side by side they overlap a robe's edge, and ghosting the front one for
      // that left her all but invisible. A column is 0.71 across; half of it splits the two.
      if (models === WRIGHTS && Math.abs(o[0]! + o[1]! - t[0]! - t[1]!) / 2 >= SAME_COLUMN)
        continue;
      // daily31 (panel23g-b: "Hesper drew as a flat disc" with Osric picked): two heroes a tile
      // apart, one straight in front of the other, step apart instead (nudge.ts). Once they
      // have, the front one stays solid: a ghost there read as a hero gone missing.
      if (models === WRIGHTS && self >= 0) {
        const s = units[self]!;
        if (
          Math.round(u.x) - Math.round(s.x) === 1 &&
          Math.round(u.y) - Math.round(s.y) === 1 &&
          Math.abs(o[0]! + o[1]! - t[0]! - t[1]!) / 2 >= STEPPED
        )
          continue;
      }
      const need = models === WRIGHTS ? COVER_IDLE : self >= 0 ? COVER_UNIT : COVER;
      if (Occlusion.cover(o, t) >= need) this.unitFade[j] = 1;
    }
  }
}

/**
 * The units a preview touches: hurt, moved, frozen, removed or changed in form. Fills and
 * returns `out` (cleared first). Runs once per preview, never per frame.
 */
export function previewTouched(
  now: readonly Pick<UnitView, 'id' | 'hp' | 'x' | 'y' | 'gone' | 'frozen'>[],
  after: readonly { id: UnitId; hp: number; x: number; y: number; frozen: boolean }[] | undefined,
  out: Set<UnitId> = new Set(),
): Set<UnitId> {
  out.clear();
  if (!after) return out;
  for (const u of now) {
    if (u.gone) continue;
    let a: (typeof after)[number] | null = null;
    for (const v of after) {
      if (v.id === u.id) {
        a = v;
        break;
      }
    }
    if (
      !a ||
      a.hp !== u.hp ||
      a.frozen !== u.frozen ||
      a.x !== Math.round(u.x) ||
      a.y !== Math.round(u.y)
    ) {
      out.add(u.id);
    }
  }
  return out;
}
