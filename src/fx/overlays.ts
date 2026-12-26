/**
 * The effects that sit on the board for a while rather than burst: the wet film and its
 * shimmer, rime creeping over water, ice shells on frozen units, the fog bank over the spawn
 * water, crackle on squall marks, and the Maelstrom's whirl (phase 1) or the Engine's charge
 * vortex (phase 2). Each follows the state on `sync` with no animation, and animates when an
 * event plays. Per-tile state lives in typed arrays; nothing allocates per frame.
 */
import type { AlmanacCard, BattleState, Coord } from '../rules/types';
import { C } from './color';
import type { Batch } from './draw';
import { Jitter } from './jitter';
import { type BoardSpace, LAND_Y, WATER_Y } from './space';

/** calm15: a wet tile's film: a cooler, darker slate-blue than the ground (linear). */
const WET_FILM = [C.wet[0] * 0.3, C.wet[1] * 0.42, C.wet[2] * 0.62] as const;
const GALE = C.gale;
const ICE = C.ice;
const RIME = C.rime;
const TIDE = C.tide;
const CHARGE = C.charge;
const OSRIC = C.osric;
/** hurl12: a storm-wall slam's flash and ripple last this long, s. */
const WALL_LIFE = 0.9;
/** calm15: the storm wall's alpha at rest (was 0.34-0.44, a lit teal rim round the board). */
const WALL_REST = 0.07;
/** calm15: its pale crest at rest (was 0.5-0.7, the brightest line on the board). */
const WALL_CREST_REST = 0.1;
/** hurl12: the ripple's crest runs along the edge this fast, tiles/s. */
const WALL_RIPPLE = 9;

interface Shell {
  id: string;
  x: number;
  y: number;
  size: number;
  k: number;
  target: number;
  /** Seconds before it starts to grow (Glacier's second tile, vfx7). */
  wait: number;
  /** 1: grown in play (swells past full); 0: there at a sync. */
  grow: number;
}

export interface Crackle {
  /** Make a short tile-local arc (squall marks). */
  arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, life: number): void;
}

const MAX_TILES = 16 * 16;
/** Fog's sheets per tile: two grey slabs, one over the other (board4b: a matte sheet, not puffs). */
const FOG_SHEETS = 2;
/** Fog's grey: slate lifted toward bone, matte, never light-coloured enough to read as a glow. */
const FOG_GREY: readonly [number, number, number] = [
  C.slate[0] * 0.6 + C.bone[0] * 0.4,
  C.slate[1] * 0.6 + C.bone[1] * 0.4,
  C.slate[2] * 0.6 + C.bone[2] * 0.4,
];

export class Overlays {
  private readonly space: BoardSpace;
  private readonly jit = new Jitter(777);
  private time = 0;
  private readonly wet = new Float32Array(MAX_TILES);
  private readonly wetTarget = new Float32Array(MAX_TILES);
  private readonly wetDelay = new Float32Array(MAX_TILES);
  /** Rime creeping over a tile: age in seconds, or -1. */
  private readonly rime = new Float32Array(MAX_TILES).fill(-1);
  /** Rime held at full until the next sync (the board shows ice from then), then fading. */
  private readonly rimeFade = new Float32Array(MAX_TILES).fill(-1);
  private readonly shells: Shell[] = [];
  private fog = 0;
  private fogTarget = 0;
  private fogTiles: number[] = [];
  private marks: number[] = [];
  private readonly markDone = new Uint8Array(32);
  private squall = 0;
  private squallTarget = 0;
  private markKey = '';
  /** The Maelstrom/Engine: world centre, phase (0 = none) and how far its look has grown in. */
  private bossX = 0;
  private bossY = 0;
  private bossZ = 0;
  bossPhase = 0;
  private bossK = 0;
  /** Phase 2 waking: 0..1 ramp after a bossPhase event. */
  private wake = 1;
  scale = 1;
  /** Reduced motion: no overshoot on the ice (vfx7). */
  still = false;
  /**
   * fx11 (kit11 R-6.7, the storm wall): a unit hurled into the board's edge slams into a wall of
   * wind. Per side (N E S W): how bright that side's wall stands (1 just struck, easing to 0), and
   * where along the side it was struck (tile index), so the slam stands tallest there.
   */
  private readonly wallK = new Float32Array(4);
  private readonly wallAt = new Float32Array(4);

  constructor(space: BoardSpace) {
    this.space = space;
  }

  // ── sync ───────────────────────────────────────────────────────────────────────────────────

  sync(b: BattleState): void {
    const n = b.width * b.height;
    for (let i = 0; i < MAX_TILES; i++) {
      const t = i < n ? b.tiles[i] : undefined;
      const w = t && t.kind === 'ground' && t.wet > 0 ? 1 : 0;
      this.wet[i] = w;
      this.wetTarget[i] = w;
      this.wetDelay[i] = 0;
      // Rime that was held for a tile event fades now that the board draws the ice.
      if (this.rime[i]! >= 0 && this.rimeFade[i]! < 0) this.rimeFade[i] = 0;
    }
    this.shells.length = 0;
    for (const u of b.units) {
      if (!u.frozen) continue;
      this.shells.push({
        id: u.id,
        x: u.x,
        y: u.y,
        size: u.size,
        k: 1,
        target: 1,
        wait: 0,
        grow: 0,
      });
    }
    this.setCard(b.almanac.current, b);
    this.fog = this.fogTarget;
    this.squall = this.squallTarget;
    const boss = b.units.find((u) => u.size === 2 && (u.def === 'maelstrom' || u.def === 'engine'));
    this.setBoss(boss ? boss.x : 0, boss ? boss.y : 0, boss ? boss.phase : 0);
    this.bossK = this.bossPhase > 0 ? 1 : 0;
    this.wake = 1;
  }

  /** Fog and squall marks follow the card in force. */
  setCard(card: AlmanacCard | null, b: BattleState): void {
    const hidden = b.spawns.some((s) => s.hidden);
    this.fogTarget = card?.kind === 'fog' && hidden ? 1 : 0;
    this.fogTiles = [];
    for (const c of b.spawnZone) this.fogTiles.push(c.x, c.y);
    const marks = card?.kind === 'squall' ? card.marks : [];
    const key = marks.map((m) => `${m.x},${m.y}`).join(';');
    if (key !== this.markKey) {
      this.markKey = key;
      this.markDone.fill(0);
    }
    this.marks = [];
    for (const m of marks) this.marks.push(m.x, m.y);
    this.squallTarget = marks.length > 0 ? 1 : 0;
  }

  setBoss(x: number, y: number, phase: number): void {
    this.bossPhase = phase;
    // The footprint is x..x+1, y..y+1: its centre is between the four tiles.
    this.bossX = this.space.wx(x + 0.5);
    this.bossZ = this.space.wz(y + 0.5);
    this.bossY = this.space.floorY(x, y);
  }

  // ── events ─────────────────────────────────────────────────────────────────────────────────

  /** Tiles turn wet one after another, `stagger` seconds apart. */
  wetTiles(tiles: readonly Coord[], stagger: number): void {
    for (let i = 0; i < tiles.length; i++) {
      const c = tiles[i]!;
      const j = this.index(c.x, c.y);
      if (j < 0 || this.space.kind(c.x, c.y) !== 'ground') continue;
      this.wetTarget[j] = 1;
      this.wetDelay[j] = i * stagger;
    }
  }

  dryTiles(tiles: readonly Coord[]): void {
    for (const c of tiles) {
      const j = this.index(c.x, c.y);
      if (j >= 0) {
        this.wetTarget[j] = 0;
        this.wetDelay[j] = 0;
      }
    }
  }

  rimeAt(x: number, y: number): void {
    const j = this.index(x, y);
    if (j < 0) return;
    this.rime[j] = 0;
    this.rimeFade[j] = -1;
  }

  freeze(id: string, x: number, y: number, size: number, delay = 0): void {
    for (const s of this.shells)
      if (s.id === id) {
        s.target = 1;
        return;
      }
    this.shells.push({ id, x, y, size, k: 0, target: 1, wait: delay, grow: 1 });
  }

  thaw(id: string): void {
    for (const s of this.shells) if (s.id === id) s.target = 0;
  }

  /**
   * fx11: a hurled unit at (x, y) slammed into the storm wall, thrown along (dx, dy) off the board.
   */
  stormWall(x: number, y: number, dx: number, dy: number): void {
    const side = dy < 0 ? 0 : dx > 0 ? 1 : dy > 0 ? 2 : 3;
    this.wallK[side] = 1;
    this.wallAt[side] = side === 0 || side === 2 ? x : y;
  }

  /** A squall strike landed on (x, y): that mark stops crackling. */
  markStruck(x: number, y: number): void {
    for (let i = 0; i < this.marks.length; i += 2)
      if (this.marks[i] === x && this.marks[i + 1] === y) this.markDone[i >> 1] = 1;
  }

  /** The fog rolls in (or out). */
  setFog(on: boolean): void {
    this.fogTarget = on ? 1 : 0;
  }

  /** The Maelstrom becomes the Engine: the vortex grows in over `wake` seconds. */
  waken(): void {
    this.bossPhase = 2;
    this.wake = 0;
  }

  clearTransient(): void {
    this.rime.fill(-1);
    this.rimeFade.fill(-1);
  }

  private index(x: number, y: number): number {
    if (!this.space.inside(x, y)) return -1;
    const j = y * this.space.width + x;
    return j < MAX_TILES ? j : -1;
  }

  // ── update ─────────────────────────────────────────────────────────────────────────────────

  update(dt: number, crackle: Crackle): void {
    this.time += dt;
    const n = Math.min(MAX_TILES, this.space.width * this.space.height);
    for (let i = 0; i < n; i++) {
      if (this.wetDelay[i]! > 0) {
        this.wetDelay[i] = this.wetDelay[i]! - dt;
        continue;
      }
      const t = this.wetTarget[i]!;
      const w = this.wet[i]!;
      // Wet comes in quickly (rain soaks), dries slowly.
      if (w !== t) this.wet[i] = t > w ? Math.min(t, w + dt * 3.2) : Math.max(t, w - dt * 1.4);
      if (this.rime[i]! >= 0) {
        this.rime[i] = this.rime[i]! + dt;
        if (this.rimeFade[i]! >= 0) {
          this.rimeFade[i] = this.rimeFade[i]! + dt;
          if (this.rimeFade[i]! > 0.35) {
            this.rime[i] = -1;
            this.rimeFade[i] = -1;
          }
        }
      }
    }
    let s = 0;
    while (s < this.shells.length) {
      const sh = this.shells[s]!;
      // vfx7: the ice grows in 160 ms (with an overshoot in render), once its delay is out.
      if (sh.wait > 0) sh.wait -= dt;
      else sh.k = sh.target > sh.k ? Math.min(1, sh.k + dt * 6.25) : Math.max(0, sh.k - dt * 6);
      if (sh.target === 0 && sh.k <= 0) {
        this.shells[s] = this.shells[this.shells.length - 1]!;
        this.shells.length--;
        continue;
      }
      s++;
    }
    this.fog += (this.fogTarget - this.fog) * Math.min(1, dt * 1.6);
    this.squall += (this.squallTarget - this.squall) * Math.min(1, dt * 3);
    this.bossK += ((this.bossPhase > 0 ? 1 : 0) - this.bossK) * Math.min(1, dt * 2);
    this.wake = Math.min(1, this.wake + dt / 1.2);
    for (let i = 0; i < 4; i++) this.wallK[i] = Math.max(0, this.wallK[i]! - dt / WALL_LIFE);

    // Squall marks: small arcs snap across the tile now and then, a warning before the strike.
    if (this.squall > 0.2) {
      const rate = 3.2 * this.scale;
      for (let i = 0; i < this.marks.length; i += 2) {
        if (this.markDone[i >> 1]) continue;
        if (this.jit.next() > rate * dt) continue;
        const x = this.marks[i]!;
        const y = this.marks[i + 1]!;
        const cx = this.space.wx(x);
        const cz = this.space.wz(y);
        const fy = this.space.topY(x, y) + 0.06;
        const a = this.jit.next() * Math.PI * 2;
        const r = this.jit.range(0.18, 0.4);
        crackle.arc(
          cx + Math.cos(a) * r,
          fy,
          cz + Math.sin(a) * r,
          cx - Math.cos(a) * r * 0.8,
          fy + this.jit.range(0.02, 0.25),
          cz - Math.sin(a) * r * 0.8,
          0.14,
        );
      }
    }
  }

  // ── render ─────────────────────────────────────────────────────────────────────────────────

  render(glow: Batch, soft: Batch, sheen: Batch): void {
    const sp = this.space;
    const w = sp.width;
    const n = Math.min(MAX_TILES, w * sp.height);
    const t = this.time;
    // Scratch writes, then a call with no arguments: no double is boxed per instance (draw.ts).
    const v = sheen.v;
    for (let i = 0; i < n; i++) {
      const x = i % w;
      const y = (i - x) / w;
      const k = this.wet[i]!;
      if (k > 0.01 && sp.kind(x, y) === 'ground') {
        const cx = sp.wx(x);
        const cz = sp.wz(y);
        const top = sp.floorY(x, y);
        // The wet film: the moss goes darker and cooler. calm15 (panel: "wet dashes" on every
        // wet tile): one flat tint, no sliding sheen. It still marks a wet tile apart from hue
        // alone (a11y R3): the film drops the tile's value a clear step, which reads in grey.
        v[0] = cx;
        v[1] = top + 0.004;
        v[2] = cz;
        v[3] = 0.985;
        v[4] = 0.01;
        v[5] = 0.985;
        v[6] = WET_FILM[0];
        v[7] = WET_FILM[1];
        v[8] = WET_FILM[2];
        v[9] = 0.6 * k;
        v[10] = 0;
        v[11] = 0;
        sheen.box();
      }
      const ra = this.rime[i]!;
      if (ra >= 0) {
        const cx = sp.wx(x);
        const cz = sp.wz(y);
        const g = 1 - (1 - Math.min(1, ra / 0.3)) ** 3;
        const fade = this.rimeFade[i]! >= 0 ? 1 - this.rimeFade[i]! / 0.35 : 1;
        const s = 0.97 * g;
        const h = (LAND_Y - WATER_Y) * g;
        v[0] = cx;
        v[1] = WATER_Y + h / 2;
        v[2] = cz;
        v[3] = s;
        v[4] = h + 0.01;
        v[5] = s;
        v[6] = ICE[0];
        v[7] = ICE[1];
        v[8] = ICE[2];
        v[9] = 0.88 * fade;
        v[10] = 0;
        v[11] = 0;
        sheen.box();
        // The creeping edge: cold rime, faintly lit (rime blue means cold), dimming as it sets.
        const half = s / 2;
        const th = 0.035;
        v[1] = WATER_Y + h + 0.006;
        v[4] = 0.012;
        v[6] = RIME[0];
        v[7] = RIME[1];
        v[8] = RIME[2];
        v[9] = 0.9 * fade;
        v[10] = 0.35 * (1 - g) + 0.08;
        for (let e = 0; e < 4; e++) {
          const ns = e < 2;
          const sign = e % 2 === 0 ? -1 : 1;
          v[0] = ns ? cx : cx + sign * half;
          v[2] = ns ? cz + sign * half : cz;
          v[3] = ns ? s : th;
          v[5] = ns ? th : s;
          sheen.box();
        }
      }
    }

    // fx11: the storm wall. A low, calm curtain of Osric's wind stands on every edge of the board
    // (matte, a colour and a slow shimmer, never a glow), so the player can see there is a wall to
    // hurl into. hurl12 (critic11 P1 "slams hit an invisible wall"): at rest it is a little taller
    // and its pale crest steadier, so a cold player sees "there's a wall here" before Gust; struck,
    // that side's curtain shoots up tall and bright where the unit hit it, and a ripple runs out
    // along the edge both ways from the impact.
    {
      const h = sp.height;
      const half = 0.5;
      for (let side = 0; side < 4; side++) {
        const ns = side === 0 || side === 2;
        const len = ns ? w : h;
        const hit = this.wallK[side]!;
        const at = this.wallAt[side]!;
        // Seconds since the slam (wallK falls 1 → 0 over WALL_LIFE).
        const age = (1 - hit) * WALL_LIFE;
        const front = age * WALL_RIPPLE;
        for (let i = 0; i < len; i++) {
          const tx = ns ? i : side === 1 ? w - 1 : 0;
          const ty = ns ? (side === 0 ? 0 : h - 1) : i;
          const cx = sp.wx(tx) + (ns ? 0 : side === 1 ? half : -half);
          const cz = sp.wz(ty) + (ns ? (side === 2 ? half : -half) : 0);
          const fy = Math.min(sp.floorY(tx, ty), LAND_Y);
          const d = Math.abs(i - at);
          // The impact column: tall at once, easing down; the ripple: a crest travelling out.
          const near = hit > 0 ? Math.max(0, 1 - d / 1.6) : 0;
          const k = hit * hit * near;
          const r = d - front;
          const rip = hit > 0 && d > 0.5 ? Math.exp(-r * r * 2.2) * hit : 0;
          // calm15 (panel: "the glowing board rim sits at the weight of gameplay"; one thing
          // pulses): at rest the curtain holds still and is near invisible, a faint low edge;
          // only a slam lights it (the hurl's feedback is unchanged).
          const shim = 0.5;
          const tall = 0.14 + 0.05 * shim + 1.45 * k + 0.45 * rip;
          v[0] = cx;
          v[1] = fy + tall / 2;
          v[2] = cz;
          v[3] = ns ? 0.96 : 0.04;
          v[4] = tall;
          v[5] = ns ? 0.04 : 0.96;
          v[6] = OSRIC[0];
          v[7] = OSRIC[1];
          v[8] = OSRIC[2];
          const lit = Math.max(k, rip * 0.7);
          v[9] = WALL_REST * (1 - lit) + 0.85 * lit;
          v[10] = 0.2 * k + 0.08 * rip;
          v[11] = 0;
          sheen.box();
          // A pale crest on the curtain: the wind's edge, drifting along the rim.
          v[1] = fy + tall + 0.006;
          v[4] = 0.016;
          v[6] = GALE[0];
          v[7] = GALE[1];
          v[8] = GALE[2];
          v[9] = WALL_CREST_REST * (1 - lit) + 0.9 * lit;
          sheen.box();
        }
      }
    }

    // Ice shells on frozen units.
    for (let j = 0; j < this.shells.length; j++) {
      const sh = this.shells[j]!;
      const k = sh.k;
      if (k <= 0.01) continue;
      const big = sh.size === 2;
      const cx = big ? sp.wx(sh.x + 0.5) : sp.wx(sh.x);
      const cz = big ? sp.wz(sh.y + 0.5) : sp.wz(sh.y);
      const fy = sp.floorY(sh.x, sh.y);
      // vfx7: growing in, the block swells 10% past full and settles (feel7 B3).
      const g = sh.grow && sh.target === 1 && !this.still ? k + 0.1 * Math.sin(k * Math.PI) : k;
      const e = g * (big ? 1.6 : 0.7);
      const hgt = (big ? 1.1 : 0.9) * g;
      v[0] = cx;
      v[1] = fy + hgt / 2;
      v[2] = cz;
      v[3] = e;
      v[4] = hgt;
      v[5] = e;
      v[6] = ICE[0];
      v[7] = ICE[1];
      v[8] = ICE[2];
      v[9] = 0.48 * k;
      v[10] = 0.12;
      v[11] = 0.2;
      sheen.box();
      v[1] = fy + hgt + 0.01;
      v[3] = e * 0.9;
      v[4] = 0.02;
      v[5] = e * 0.9;
      v[6] = RIME[0];
      v[7] = RIME[1];
      v[8] = RIME[2];
      v[9] = 0.7 * k;
      v[10] = 0.45;
      sheen.box();
      // Two crystal points through the lid: it reads as ice, not a glass box.
      v[3] = e * 0.22;
      v[4] = hgt * 0.45;
      v[5] = e * 0.22;
      v[9] = 0.6 * k;
      v[10] = 0.35;
      v[0] = cx - e * 0.22;
      v[1] = fy + hgt * 1.02;
      v[2] = cz + e * 0.12;
      v[11] = 0.8;
      sheen.box();
      v[0] = cx + e * 0.2;
      v[1] = fy + hgt * 0.95;
      v[2] = cz - e * 0.18;
      v[4] = hgt * 0.32;
      v[11] = 1.9;
      sheen.box();
    }

    // The fog bank: a flat grey sheet over the spawn water, hiding which mark is where. Each
    // tile gets two thin slabs, square to the board so they join into one sheet, breathing a
    // little in height and alpha so it lies there rather than sits.
    if (this.fog > 0.01) {
      const ft = this.fogTiles;
      const f = this.fog;
      const u = soft.v;
      u[3] = 1;
      u[5] = 1;
      u[6] = FOG_GREY[0];
      u[7] = FOG_GREY[1];
      u[8] = FOG_GREY[2];
      u[10] = 0;
      u[11] = 0;
      for (let i = 0; i < ft.length; i += 2) {
        const x = ft[i]!;
        const y = ft[i + 1]!;
        const fy = sp.floorY(x, y);
        const seed = (x * 73 + y * 151) % 97;
        u[0] = sp.wx(x);
        u[2] = sp.wz(y);
        for (let p = 0; p < FOG_SHEETS; p++) {
          const ph = t * 0.35 + seed * 0.4 + p * 1.7;
          u[1] = fy + 0.3 + p * 0.22 + Math.sin(ph) * 0.03;
          u[4] = 0.02;
          u[9] = (p === 0 ? 0.62 : 0.4) * f * (0.92 + 0.08 * Math.sin(ph * 0.7));
          soft.box();
        }
      }
    }

    // The Maelstrom's whirl (tide motes spiralling in) or the Engine's charge vortex.
    if (this.bossK > 0.01 && this.bossPhase > 0) {
      const k = this.bossK;
      if (this.bossPhase === 2) {
        const wake = this.wake;
        const N = Math.max(10, Math.round(28 * this.scale));
        const g = glow.v;
        g[6] = CHARGE[0];
        g[7] = CHARGE[1];
        g[8] = CHARGE[2];
        g[9] = 1;
        g[10] = 4.5 * k * wake;
        g[11] = 0.03;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2 + t * (1.6 + (i % 3) * 0.4);
          const r = (1.05 + 0.3 * Math.sin(t * 2.1 + i * 1.7)) * (0.4 + 0.6 * wake);
          const yy = this.bossY + 0.15 + ((i * 0.37 + t * 0.6) % 1) * 1.3 * wake;
          const a1 = a + 0.22;
          g[0] = this.bossX + Math.cos(a) * r;
          g[1] = yy;
          g[2] = this.bossZ + Math.sin(a) * r;
          g[3] = this.bossX + Math.cos(a1) * r;
          g[4] = yy + 0.05;
          g[5] = this.bossZ + Math.sin(a1) * r;
          glow.seg();
        }
        // The core: a hot heart over the mouth.
        const pulse = 0.75 + 0.25 * Math.sin(t * 5.3);
        g[0] = this.bossX;
        g[1] = this.bossY + 0.95 * wake;
        g[2] = this.bossZ;
        g[3] = 0.22;
        g[4] = 0.22;
        g[5] = 0.22;
        g[10] = 6 * k * wake * pulse;
        g[11] = t;
        glow.box();
      } else {
        const N = Math.max(8, Math.round(22 * this.scale));
        const u = soft.v;
        u[3] = 0.14;
        u[4] = 0.03;
        u[5] = 0.06;
        u[6] = TIDE[0] * 1.6;
        u[7] = TIDE[1] * 1.6;
        u[8] = TIDE[2] * 1.6;
        u[10] = 0;
        for (let i = 0; i < N; i++) {
          const life = (i / N + t * 0.22) % 1;
          const a = (i * 2.4 + t * 1.2) % (Math.PI * 2);
          const r = 1.5 * (1 - life) + 0.2;
          u[0] = this.bossX + Math.cos(a + life * 3) * r;
          u[1] = this.bossY + 0.03 + 0.05 * Math.sin(i + t);
          u[2] = this.bossZ + Math.sin(a + life * 3) * r;
          u[9] = 0.45 * k * Math.sin(life * Math.PI);
          u[11] = a;
          soft.box();
        }
      }
    }
  }

  /** Where the boss's vortex light goes (phase 2), and how strong (0 = none). */
  bossLight(out: { x: number; y: number; z: number; strength: number }): void {
    out.x = this.bossX;
    out.y = this.bossY + 1;
    out.z = this.bossZ;
    out.strength =
      this.bossPhase === 2 ? this.bossK * this.wake * (0.8 + 0.2 * Math.sin(this.time * 5.3)) : 0;
  }
}
