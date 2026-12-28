/**
 * The board as drawn: per-tile and per-unit view models. `sync` writes them straight from a
 * GameState; playback eases them between events. Render reads only these.
 */
import type {
  AlmanacCard,
  BattleState,
  Coord,
  Intent,
  Side,
  SpawnMark,
  TileKind,
  Unit,
  UnitDefId,
  UnitId,
} from '../rules/types';

export interface TileView {
  kind: TileKind;
  wet: number;
  hits: number;
  /** A change flash, 1 → 0 (tile change, freeze). */
  flash: number;
  /** Linear RGB of the flash. */
  flashColor: Float32Array;
  /** House shake, 1 → 0. */
  shake: number;
}

/** What the units lane's API will be handed: everything a model needs to pose itself. */
export type UnitPose = 'idle' | 'move' | 'act' | 'hit' | 'die';

export interface UnitView {
  id: UnitId;
  def: UnitDefId;
  side: Side;
  size: 1 | 2;
  hp: number;
  maxHp: number;
  frozen: boolean;
  mired: boolean;
  /** bosses14: a diving boss, under water until its called Drowned are sunk. */
  submerged: boolean;
  charge: number;
  intent: Intent | null;
  /** Tile position (floats while moving); top-left of the footprint. */
  x: number;
  y: number;
  /** Height offset from the tile it stands on (hops, falls, surfacing). */
  lift: number;
  /** 0..1 (death, fall, surfacing). */
  alpha: number;
  /** Scale (eaten shrinks). */
  scale: number;
  /** Damage flash, 1 → 0. */
  hit: number;
  /** Facing, radians about y (0 = +x). */
  facing: number;
  /** death7: a dying unit's extra yaw (whirl), roll (tumble) and height scale (slump). */
  spin: number;
  tumble: number;
  squat: number;
  /** fall9: a forward/back tip (rad): a shoved unit bracing, a unit going over a chasm's lip. */
  pitch: number;
  pose: UnitPose;
  /** Removed from the board by playback (dead, fallen, eaten): not drawn or picked. */
  gone: boolean;
  /** Per-unit phase for idle motion. */
  seed: number;
  /** What the 3D model was last told (render bookkeeping). */
  marching: boolean;
  shown: UnitPose;
  /** fix29b: a step aside, world units along the screen's across axis (nudge.ts). */
  nudge: number;
  /** hero30: 0 alone … 1 with a neighbour (gap33a: on to 2 packed in); it draws smaller in company. */
  crowd: number;
}

export function newTileView(): TileView {
  return { kind: 'ground', wet: 0, hits: 0, flash: 0, flashColor: new Float32Array(3), shake: 0 };
}

export function newUnitView(id: UnitId): UnitView {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return {
    id,
    def: '',
    side: 'drowned',
    size: 1,
    hp: 1,
    maxHp: 1,
    frozen: false,
    mired: false,
    submerged: false,
    charge: 0,
    intent: null,
    x: 0,
    y: 0,
    lift: 0,
    alpha: 1,
    scale: 1,
    hit: 0,
    facing: -Math.PI / 4,
    spin: 0,
    tumble: 0,
    squat: 1,
    pitch: 0,
    pose: 'idle',
    gone: false,
    marching: false,
    shown: 'idle',
    nudge: 0,
    crowd: 0,
    seed: ((h >>> 0) % 1000) / 1000,
  };
}

/** Is this a tall wright silhouette (for picking boxes and drawing)? */
export const isWright = (u: UnitView): boolean => u.side === 'wright';

/** The whole drawn board: tiles, units, the marks the board shows. */
export class BoardModel {
  w = 0;
  h = 0;
  tiles: TileView[] = [];
  units: UnitView[] = [];
  readonly byId = new Map<UnitId, UnitView>();
  spawns: readonly SpawnMark[] = [];
  card: AlmanacCard | null = null;
  /** The map's deploy tiles, marked while the deploy phase is open (empty otherwise). */
  deploy: readonly Coord[] = [];
  /** Bumped whenever a tile's kind or wetness changes: the terrain lists rebuild. */
  terrainVersion = 0;

  tile(x: number, y: number): TileView | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.tiles[y * this.w + x] ?? null;
  }

  /** The unit view with this id, gone or not. */
  unitById(id: string): UnitView | null {
    for (let i = 0; i < this.units.length; i++) if (this.units[i]!.id === id) return this.units[i]!;
    return null;
  }

  /** The unit (not gone) whose footprint covers (x, y), or null. */
  unitAt(x: number, y: number): UnitView | null {
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i]!;
      if (u.gone) continue;
      const ux = Math.round(u.x);
      const uy = Math.round(u.y);
      if (x >= ux && y >= uy && x < ux + u.size && y < uy + u.size) return u;
    }
    return null;
  }

  /** Snap to a battle state with no animation. Unit views are reused by id. */
  sync(b: BattleState | null): void {
    if (!b) {
      this.w = 0;
      this.h = 0;
      this.tiles.length = 0;
      this.units.length = 0;
      this.byId.clear();
      this.spawns = [];
      this.card = null;
      this.deploy = [];
      this.terrainVersion++;
      return;
    }
    this.w = b.width;
    this.h = b.height;
    const n = b.width * b.height;
    while (this.tiles.length < n) this.tiles.push(newTileView());
    this.tiles.length = n;
    for (let i = 0; i < n; i++) {
      const s = b.tiles[i]!;
      const t = this.tiles[i]!;
      t.kind = s.kind;
      t.wet = s.wet;
      t.hits = s.hits;
      t.flash = 0;
      t.shake = 0;
    }
    this.terrainVersion++;
    const keep = new Set<UnitId>();
    this.units.length = 0;
    for (const s of b.units) {
      keep.add(s.id);
      let u = this.byId.get(s.id);
      if (!u) {
        u = newUnitView(s.id);
        this.byId.set(s.id, u);
      }
      copyUnit(u, s);
      this.units.push(u);
    }
    for (const id of [...this.byId.keys()]) if (!keep.has(id)) this.byId.delete(id);
    // A won or lost board marks no spawns (critic5 #3: "NEXT TURN" stayed through the win).
    this.spawns = b.phase === 'won' || b.phase === 'lost' ? [] : b.spawns;
    this.card = b.almanac.current;
    this.deploy = b.phase === 'deploy' ? b.deploy : [];
  }
}

/** Copy a rules unit into its view, at rest. */
export function copyUnit(u: UnitView, s: Unit): void {
  u.def = s.def;
  u.side = s.side;
  u.size = s.size;
  u.hp = s.hp;
  u.maxHp = s.maxHp;
  u.frozen = s.frozen;
  u.mired = s.mired;
  u.submerged = s.submerged === true;
  u.charge = s.charge;
  u.intent = s.intent;
  u.x = s.x;
  u.y = s.y;
  u.lift = 0;
  u.alpha = 1;
  u.scale = 1;
  u.spin = 0;
  u.tumble = 0;
  u.squat = 1;
  u.pitch = 0;
  u.hit = 0;
  u.pose = 'idle';
  u.gone = false;
}
