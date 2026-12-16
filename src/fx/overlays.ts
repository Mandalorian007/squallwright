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

interface Shell {
  id: string;
  x: number;
  y: number;
  size: number;
  k: number;
  target: number;
}

export interface Crackle {
  /** Make a short tile-local arc (squall marks). */
  arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, life: number): void;
}

const MAX_TILES = 16 * 16;
const FOG_PUFFS = 3;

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
      this.shells.push({ id: u.id, x: u.x, y: u.y, size: u.size, k: 1, target: 1 });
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

  freeze(id: string, x: number, y: number, size: number): void {
    for (const s of this.shells)
      if (s.id === id) {
        s.target = 1;
        return;
      }
    this.shells.push({ id, x, y, size, k: 0, target: 1 });
  }

  thaw(id: string): void {
    for (const s of this.shells) if (s.id === id) s.target = 0;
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
      sh.k = sh.target > sh.k ? Math.min(1, sh.k + dt * 4) : Math.max(0, sh.k - dt * 6);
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
    const [wr, wg, wb] = C.wet;
    const [gr, gg, gb] = C.gale;
    const [ir, ig, ib] = C.ice;
    const [rr, rg, rb] = C.rime;
    for (let i = 0; i < n; i++) {
      const x = i % w;
      const y = (i - x) / w;
      const k = this.wet[i]!;
      if (k > 0.01 && sp.kind(x, y) === 'ground') {
        const cx = sp.wx(x);
        const cz = sp.wz(y);
        const top = sp.floorY(x, y);
        // The wet film: the moss goes dark and glossy.
        sheen.box(
          cx,
          top + 0.004,
          cz,
          0.985,
          0.01,
          0.985,
          wr * 0.55,
          wg * 0.55,
          wb * 0.55,
          0.62 * k,
          0,
        );
        // The shimmer: a thin sheen sliding across, out of step from tile to tile.
        const p = (t * 0.32 + (x * 0.37 + y * 0.61)) % 1;
        const along = (p - 0.5) * 1.1;
        const a = Math.sin(p * Math.PI) * 0.5 * k;
        if (a > 0.02)
          sheen.box(
            cx + along * 0.5,
            top + 0.011,
            cz - along * 0.5,
            0.8,
            0.004,
            0.07,
            gr,
            gg,
            gb,
            a,
            0,
            Math.PI / 4,
          );
      }
      const ra = this.rime[i]!;
      if (ra >= 0) {
        const cx = sp.wx(x);
        const cz = sp.wz(y);
        const g = 1 - (1 - Math.min(1, ra / 0.3)) ** 3;
        const fade = this.rimeFade[i]! >= 0 ? 1 - this.rimeFade[i]! / 0.35 : 1;
        const s = 0.97 * g;
        const h = (LAND_Y - WATER_Y) * g;
        sheen.box(cx, WATER_Y + h / 2, cz, s, h + 0.01, s, ir, ig, ib, 0.88 * fade, 0);
        // The creeping edge: cold rime, faintly lit (rime blue means cold), dimming as it sets.
        const e = 0.35 * (1 - g) + 0.08;
        const ey = WATER_Y + h + 0.006;
        const half = s / 2;
        const th = 0.035;
        sheen.box(cx, ey, cz - half, s, 0.012, th, rr, rg, rb, 0.9 * fade, e);
        sheen.box(cx, ey, cz + half, s, 0.012, th, rr, rg, rb, 0.9 * fade, e);
        sheen.box(cx - half, ey, cz, th, 0.012, s, rr, rg, rb, 0.9 * fade, e);
        sheen.box(cx + half, ey, cz, th, 0.012, s, rr, rg, rb, 0.9 * fade, e);
      }
    }

    // Ice shells on frozen units.
    for (const sh of this.shells) {
      const k = sh.k;
      if (k <= 0.01) continue;
      const big = sh.size === 2;
      const cx = big ? sp.wx(sh.x + 0.5) : sp.wx(sh.x);
      const cz = big ? sp.wz(sh.y + 0.5) : sp.wz(sh.y);
      const fy = sp.floorY(sh.x, sh.y);
      const e = k * (big ? 1.8 : 0.84);
      const hgt = (big ? 1.2 : 0.95) * k;
      sheen.box(cx, fy + hgt / 2, cz, e, hgt, e, ir, ig, ib, 0.5 * k, 0.05, 0.2);
      sheen.box(cx, fy + hgt + 0.01, cz, e * 0.9, 0.02, e * 0.9, rr, rg, rb, 0.7 * k, 0.3, 0.2);
    }

    // The fog bank: low, slow puffs over the spawn water, hiding which mark is where.
    if (this.fog > 0.01) {
      const ft = this.fogTiles;
      const f = this.fog;
      for (let i = 0; i < ft.length; i += 2) {
        const x = ft[i]!;
        const y = ft[i + 1]!;
        const cx = sp.wx(x);
        const cz = sp.wz(y);
        const fy = sp.floorY(x, y);
        for (let p = 0; p < FOG_PUFFS; p++) {
          const seed = (x * 73 + y * 151 + p * 37) % 97;
          const ph = t * (0.18 + (seed % 5) * 0.03) + seed;
          const dx = Math.sin(ph) * 0.3;
          const dz = Math.cos(ph * 0.8) * 0.3;
          const sz = 1.05 + (seed % 7) * 0.06;
          const yy = fy + 0.2 + p * 0.16 + Math.sin(ph * 1.3) * 0.04;
          soft.box(
            cx + dx,
            yy,
            cz + dz,
            sz,
            0.22,
            sz * 0.9,
            gr * 0.62,
            gg * 0.66,
            gb * 0.66,
            0.34 * f,
            0,
            seed,
          );
        }
      }
    }

    // The Maelstrom's whirl (tide motes spiralling in) or the Engine's charge vortex.
    if (this.bossK > 0.01 && this.bossPhase > 0) {
      const k = this.bossK;
      if (this.bossPhase === 2) {
        const wake = this.wake;
        const N = Math.max(10, Math.round(28 * this.scale));
        const [cr, cg, cb] = C.charge;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2 + t * (1.6 + (i % 3) * 0.4);
          const r = (1.05 + 0.3 * Math.sin(t * 2.1 + i * 1.7)) * (0.4 + 0.6 * wake);
          const yy = this.bossY + 0.15 + ((i * 0.37 + t * 0.6) % 1) * 1.3 * wake;
          const x0 = this.bossX + Math.cos(a) * r;
          const z0 = this.bossZ + Math.sin(a) * r;
          const a1 = a + 0.22;
          glow.seg(
            x0,
            yy,
            z0,
            this.bossX + Math.cos(a1) * r,
            yy + 0.05,
            this.bossZ + Math.sin(a1) * r,
            0.03,
            cr,
            cg,
            cb,
            1,
            4.5 * k * wake,
          );
        }
        // The core: a hot heart over the mouth.
        const pulse = 0.75 + 0.25 * Math.sin(t * 5.3);
        glow.box(
          this.bossX,
          this.bossY + 0.95 * wake,
          this.bossZ,
          0.22,
          0.22,
          0.22,
          cr,
          cg,
          cb,
          1,
          6 * k * wake * pulse,
          t,
        );
      } else {
        const N = Math.max(8, Math.round(22 * this.scale));
        const [tr, tg, tb] = C.tide;
        for (let i = 0; i < N; i++) {
          const life = (i / N + t * 0.22) % 1;
          const a = (i * 2.4 + t * 1.2) % (Math.PI * 2);
          const r = 1.5 * (1 - life) + 0.2;
          const yy = this.bossY + 0.03 + 0.05 * Math.sin(i + t);
          soft.box(
            this.bossX + Math.cos(a + life * 3) * r,
            yy,
            this.bossZ + Math.sin(a + life * 3) * r,
            0.14,
            0.03,
            0.06,
            tr * 1.6,
            tg * 1.6,
            tb * 1.6,
            0.45 * k * Math.sin(life * Math.PI),
            0,
            a,
          );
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
