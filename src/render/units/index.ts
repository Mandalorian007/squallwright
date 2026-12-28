/**
 * The units: procedural 3D models of the three wrights, six Drowned and four bosses, posed and
 * drawn as instanced batches. The board lane owns the RenderLayer and calls this.
 *
 * ```ts
 * type UnitKind = 'wren' | 'osric' | 'hesper' | 'beetle' | 'spitter' | 'shellback' | 'siphon'
 *   | 'tidecaller' | 'maelstrom' | 'dredger' | 'anchor' | 'singer';
 * type ModelKind = UnitKind | 'engine';
 * type UnitPose = 'idle' | 'move' | 'act' | 'hit' | 'die' | 'frozen' | 'mired' | 'fed'
 *   | 'wounded';
 * type MoveStyle = 'walk' | 'slide' | 'fall';
 *
 * function unitKindOf(def: string): UnitKind | null;   // a rules UnitDefId to a model
 * function facingOf(dir: 'N' | 'E' | 'S' | 'W'): number; // a rules Dir to a yaw (radians)
 * function createUnitModels(renderer: Renderer, opts?: UnitModelsOptions): UnitModels;
 *
 * interface UnitModelsOptions { capacity?: number }  // units per kind, default 16
 *
 * interface UnitModels {
 *   add(id: string, kind: UnitKind): void;           // hidden until placed
 *   remove(id: string): void;
 *   has(id: string): boolean;
 *   place(id, x, y, z, yaw?): void;                  // snap; cancels a move
 *   moveTo(id, x, y, z, opts?: { secs?, style?, queue? }): number;  // seconds until it lands
 *   face(id, yaw, secs = 0.18): void;
 *   play(id, 'act' | 'hit' | 'die'): number;         // seconds the motion takes
 *   setStatus(id, { frozen?, mired?, charge?, wounded? }): void;  // wounded: hp × 2 ≤ maxHp
 *   revive(id): void;                                // undo a die (undo, previews)
 *   pose(id, pose: UnitPose): number;                // gallery convenience
 *   setMarching(id, on): void;                       // walk in place
 *   busy(id): boolean;                               // moving or mid-motion
 *   hitBox(id, min: number[3], max: number[3]): boolean;
 *   glowPoint(id, out: number[3]): number;           // light strength 0 = none
 *   chainPoint(id, out: number[3], end?: 'fore' | 'aft'): boolean; // where a drag chain leaves
 *   chainPointToward(id, dx, dz, out: number[3]): boolean; // the Anchor's chain end facing (dx, dz)
 *   silhouette: boolean;                             // solid black, no glow (dev)
 *   xray: boolean;                                   // hidden units show through (default on)
 *   setXray(id: string, on: boolean): void;          // leave one unit out of the x-ray
 *   setFade(id: string, alpha: number): void;        // ghost a unit that hides another (1 = solid)
 *   readonly drawCalls: number;                      // batches issued last render
 *   readonly triangles: number;                      // triangles issued last render
 *   update(dt: number): void;
 *   render(frame: Frame): void;
 *   destroy(): void;
 * }
 * ```
 *
 * World space follows the board: a tile is 1 × 1, rules (x, y) is world (x, z), and `y` is the
 * top of the tile the unit stands on. A 2 × 2 unit (the Maelstrom, the Engine, the Anchor) is
 * placed at the centre of its footprint. Yaw 0 faces +z (rules S); `facingOf` maps the rest.
 *
 * Cost: each kind is a few meshes, one per (joint, glow); every unit of a kind shares them, so
 * a frame issues one draw per mesh of each kind on the board, plus one for frozen shells and one
 * for mire rings. `update` and `render` allocate nothing.
 */

import {
  flatShade,
  GEOMETRY_FLOATS,
  type Geometry,
  GeometryWriter,
  icosphere,
  torus,
} from '@thunderclap-engine/engine/geom';
import type { Frame, Material, Mesh, Renderer } from '@thunderclap-engine/engine/render';
import {
  createStandardMaterial,
  INSTANCE_PARAM_FLOATS,
  type InstanceParams,
  writeInstanceParams,
} from '@thunderclap-engine/engine/render';
import { looksLike, WRIGHT_IDS } from '../../content/registry';
import { motionScale, onReducedMotion } from '../../game/a11y/motion';
import { AFFINE_FLOATS, affine, jointLocal, mul, trsFrom } from './affine';
import { GLOWS } from './build';
import { lin4, UNIT_HEX } from './colors';
import {
  buildKinds,
  isBigKind,
  isBossKind,
  type KindSpec,
  MODEL_KINDS,
  type ModelKind,
} from './kinds';
import { type AnimIn, type AnimOut, POSE_FLOATS } from './pose';
import { heroTint, noteHeroTinted } from './scheme';
import { createXray } from './xray';

export { ANCHOR_CHAIN_POINT, ANCHOR_CHAIN_POINTS } from './bosses';
export {
  BIG_KINDS,
  BOSS_KINDS,
  buildKinds,
  isBigKind,
  isBossKind,
  MODEL_KINDS,
  type ModelKind,
  REGION_BOSS_KINDS,
  UNIT_KINDS,
  UNIT_SCALE,
  type UnitKind,
} from './kinds';

export type UnitPose =
  'idle' | 'move' | 'act' | 'hit' | 'die' | 'frozen' | 'mired' | 'fed' | 'wounded';
export const UNIT_POSES: readonly UnitPose[] = [
  'idle',
  'move',
  'act',
  'hit',
  'die',
  'frozen',
  'mired',
  'fed',
  'wounded',
];

export type MoveStyle = 'walk' | 'slide' | 'fall';

export interface MoveOptions {
  /** Seconds for the move (default: 0.24 s a tile walking, 0.2 s sliding, 0.7 s falling). */
  secs?: number;
  /** walk: steps and turns to face the way; slide: shoved, keeps facing; fall: drops out. */
  style?: MoveStyle;
  /** Queue after the current move instead of starting from where the unit is now. */
  queue?: boolean;
}

export interface UnitStatus {
  frozen?: boolean;
  mired?: boolean;
  /** bosses14: a diving boss, sunk partway into its tile and dimmed. */
  submerged?: boolean;
  /** Siphon charge 0..2 (shown as the fed glow). */
  charge?: number;
  /**
   * At half HP or below (hp × 2 ≤ maxHp, R-12.x.0). The region bosses lean, crack and dim;
   * other kinds ignore it.
   */
  wounded?: boolean;
}

export interface UnitModelsOptions {
  /** Most units of one kind at once (default 16). */
  capacity?: number;
}

export interface UnitModels {
  add(id: string, kind: ModelKind): void;
  remove(id: string): void;
  has(id: string): boolean;
  place(id: string, x: number, y: number, z: number, yaw?: number): void;
  moveTo(id: string, x: number, y: number, z: number, opts?: MoveOptions): number;
  face(id: string, yaw: number, secs?: number): void;
  play(id: string, motion: 'act' | 'hit' | 'die'): number;
  /**
   * impact7: flash the unit toward linear `rgb` at strength `k` (0..1): held a frame, then gone
   * over `ms`. A per-instance tint and glow, no draws.
   */
  flash(id: string, rgb: readonly [number, number, number], k: number, ms: number): void;
  /** impact7: the 180 ms squash-and-stretch on the unit's root (feel7 A2). */
  squash(id: string): void;
  /**
   * death7: a dying unit's extra root motion (feel7 C1): `tumble` rolls it (rad, a blown-off
   * unit cartwheeling), `squat` scales its height (1 none; a sunk unit slumps to 0.6).
   * fall9: `pitch` tips it forward or back (rad, a shoved unit bracing or going over a lip) and
   * `scale` shrinks it whole (1 none; a unit dropping into a chasm shrinks into the dark).
   */
  deathPose(id: string, tumble: number, squat: number, pitch?: number, scale?: number): void;
  setStatus(id: string, status: UnitStatus): void;
  revive(id: string): void;
  pose(id: string, pose: UnitPose): number;
  setMarching(id: string, on: boolean): void;
  busy(id: string): boolean;
  hitBox(id: string, min: number[], max: number[]): boolean;
  glowPoint(id: string, out: number[]): number;
  /**
   * Where one of the unit's chains leaves its model, in world space and posed: the Anchor's bow
   * anchor ring (`fore`, toward its facing, the default) or its stern one (`aft`), which are
   * `ANCHOR_CHAIN_POINTS` in model space. False for a kind with no chain, or unplaced.
   */
  chainPoint(id: string, out: number[], end?: 'fore' | 'aft'): boolean;
  /**
   * The chain end that leads toward world direction (dx, dz), e.g. a throw's lane: whichever of
   * fore and aft lies further that way from the unit's centre. False as for `chainPoint`.
   */
  chainPointToward(id: string, dx: number, dz: number, out: number[]): boolean;
  silhouette: boolean;
  /**
   * Draw a flat, matte silhouette of every unit where something nearer the camera hides it
   * (critic2 C10; see `xray.ts`). Default true. The test is per pixel on the GPU, so a unit in
   * the open draws nothing extra.
   */
  xray: boolean;
  /** Leave one unit out of the x-ray (a ghost, a preview, a unit the board fades). Default on. */
  setXray(id: string, on: boolean): void;
  /**
   * Ghost a unit that stands in front of something the player needs to see (the board's
   * occlusion fade). `alpha` 1 is solid (the default), lower lets the scene show through; the
   * unit eases to it over about a fifth of a second. A ghosted unit is drawn blended, without
   * depth, so what it hides is seen through it and is not x-rayed.
   */
  setFade(id: string, alpha: number): void;
  /** A unit's ghost alpha now, as `setFade` eases it (1 solid; 1 for a unit with no model). */
  fadeOf(id: string): number;
  /**
   * Dim a unit that is done for the turn (polish5 critic4 #16): it stays a solid model, only
   * darker, cooler and greyer, with its glows turned down. `k` 0 is normal, 1 fully dimmed; it
   * eases there like `setFade`.
   */
  setDim(id: string, k: number): void;
  readonly drawCalls: number;
  readonly triangles: number;
  update(dt: number): void;
  render(frame: Frame): void;
  destroy(): void;
}

/**
 * Rules unit defs to models: its own, else the one its units.json `looksLike` names (change27).
 * Anything still unknown draws nothing (render/units/models.test.ts fails on such a unit).
 */
export function unitKindOf(def: string): ModelKind | null {
  const kinds = MODEL_KINDS as readonly string[];
  if (kinds.includes(def)) return def as ModelKind;
  const like = looksLike(def);
  return kinds.includes(like) ? (like as ModelKind) : null;
}

/** Rules Dir to yaw: S faces +z (toward the camera's left-front), E +x, N −z, W −x. */
export function facingOf(dir: 'N' | 'E' | 'S' | 'W'): number {
  return dir === 'S' ? 0 : dir === 'E' ? Math.PI / 2 : dir === 'N' ? Math.PI : -Math.PI / 2;
}

/** Motion lengths in seconds. */
export const ACT_SECS = 0.75;
export const HIT_SECS = 0.42;
export const DIE_SECS = 0.95;

// ── Runtime ──────────────────────────────────────────────────────────────────────────────────

const MAX_QUEUE = 12;

interface Rec {
  id: string;
  kind: ModelKind;
  spec: KindSpec;
  placed: boolean;
  phase: number;
  // Where it stands and faces.
  x: number;
  y: number;
  z: number;
  yaw: number;
  yawFrom: number;
  yawTo: number;
  yawT: number;
  yawDur: number;
  // The move in flight and the queue behind it (x, y, z, secs, style).
  moving: boolean;
  fx: number;
  fy: number;
  fz: number;
  tx: number;
  ty: number;
  tz: number;
  mt: number;
  mDur: number;
  mStyle: MoveStyle;
  queue: Float32Array;
  queued: number;
  // Clocks.
  t: number;
  gait: number;
  stride: number;
  marching: boolean;
  act: number;
  hit: number;
  /** impact7: flash age (s, −1 none), length (s), strength and colour; squash age (−1 none). */
  fl: number;
  flDur: number;
  flK: number;
  flC: Float32Array;
  sq: number;
  /** death7: roll (rad) and height scale from `deathPose`. */
  tumble: number;
  squat: number;
  /** fall9: extra pitch (rad) and whole-body scale from `deathPose`. */
  pitch: number;
  shrink: number;
  die: number;
  dead: boolean;
  fallen: boolean;
  fall: number;
  // Status, set and eased.
  frozen: boolean;
  mired: boolean;
  charge: number;
  wounded: boolean;
  submerged: boolean;
  freezeK: number;
  mireK: number;
  subK: number;
  chargeK: number;
  woundK: number;
  /** The shared clock as this unit last saw it (it stops while the unit is frozen). */
  world: number;
  /** Shown through whatever hides it. */
  xray: boolean;
  /** Opacity now and where it is easing to (`setFade`). */
  fade: number;
  fadeTo: number;
  /** Done-for-the-turn dimming now and where it is easing to (`setDim`). */
  dim: number;
  dimTo: number;
  // Per-frame output.
  root: Float32Array;
  joints: Float32Array;
  local: Float32Array;
  anim: AnimIn;
  out: AnimOut;
}

interface Group {
  mesh: Mesh;
  joint: number;
  glow: number;
  power: number;
  triangles: number;
  matrices: Float32Array;
  params: Float32Array;
  count: number;
  /** The same group for ghosted units (`setFade`), drawn blended. */
  ghost: { matrices: Float32Array; params: Float32Array; count: number };
}

const ease = (k: number) => k * k * (3 - 2 * k);

const STYLE_CODE: Record<MoveStyle, number> = { walk: 0, slide: 1, fall: 2 };
const CODE_STYLE: readonly MoveStyle[] = ['walk', 'slide', 'fall'];

/**
 * units14: the ground shadow's height over the tile top: under the wrights' own base discs
 * (0.008-0.02), clear of the tile face.
 */
const SHADOW_Y = 0.005;
/** Darkest share of the ground shadow, at its centre. */
export const SHADOW_ALPHA = 0.62;

/**
 * The soft ground shadow: a flat disc of diameter 1 in the xz plane, facing up, the outline
 * colour from `SHADOW_ALPHA` at the centre fading to clear at the edge (vertex alpha), so it
 * reads as a soft blob, never a hard plate. Build time only.
 */
export function shadowBlob(segments = 20): Geometry {
  const rings = [0, 0.55, 0.8, 1];
  const alphas = [1, 0.85, 0.42, 0];
  const w = new GeometryWriter(
    1 + (rings.length - 1) * segments,
    segments * 3 + (rings.length - 2) * segments * 6,
  );
  w.vertex(0, 0, 0, 0, 1, 0, 0.5, 0.5);
  for (let ri = 1; ri < rings.length; ri++) {
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const r = rings[ri]! * 0.5;
      w.vertex(
        Math.cos(a) * r,
        0,
        Math.sin(a) * r,
        0,
        1,
        0,
        0.5 + Math.cos(a) * r,
        0.5 + Math.sin(a) * r,
      );
    }
  }
  const at = (ri: number, i: number) => (ri === 0 ? 0 : 1 + (ri - 1) * segments + (i % segments));
  for (let i = 0; i < segments; i++) w.tri(0, at(1, i + 1), at(1, i));
  for (let ri = 1; ri < rings.length - 1; ri++) {
    for (let i = 0; i < segments; i++) {
      w.quad(at(ri, i), at(ri, i + 1), at(ri + 1, i + 1), at(ri + 1, i));
    }
  }
  const g = w.finish();
  const c = lin4(UNIT_HEX.outline);
  const n = g.vertices.length / GEOMETRY_FLOATS;
  for (let v = 0; v < n; v++) {
    const o = v * GEOMETRY_FLOATS + 8;
    const ri = v === 0 ? 0 : 1 + Math.floor((v - 1) / segments);
    g.vertices[o] = c[0];
    g.vertices[o + 1] = c[1];
    g.vertices[o + 2] = c[2];
    g.vertices[o + 3] = SHADOW_ALPHA * alphas[ri]!;
  }
  return g;
}

function hashPhase(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) / 4294967296) * 40;
}

function angleLerp(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/**
 * The wrights: no cool Drowned keyline. hero10: each wears her own (`hero` + `heroEdge` x-ray
 * modes), a dark ink line inside a halo in her colour.
 */
const WRIGHT_KINDS: ReadonlySet<ModelKind> = new Set<ModelKind>(WRIGHT_IDS);

/** impact7: the flash's full-strength hold (one frame), its HDR push and its glow. */
const FLASH_HOLD = 1 / 60;
const FLASH_HDR = 3.2;
const FLASH_GLOW = 0.9;
/** impact7: squash keys (feel7 A2): (xz, y) at 0, 70 and 180 ms. */
export const SQUASH_SECS = 0.18;
const SQ_MID = 0.07;

/** The flash strength now (0 when none): held a frame at full, then linear to 0. */
function flashAt(r: { fl: number; flDur: number; flK: number }): number {
  if (r.fl < 0) return 0;
  if (r.fl <= FLASH_HOLD) return r.flK;
  return r.flK * Math.max(0, 1 - (r.fl - FLASH_HOLD) / r.flDur);
}

/** Squash scale (xz, y) `t` s into a squash (t < 0: none), into `out`. */
export function squashAt(t: number, out: { [i: number]: number }): void {
  if (t < 0 || t >= SQUASH_SECS) {
    out[0] = 1;
    out[1] = 1;
    return;
  }
  if (t < SQ_MID) {
    const k = t / SQ_MID;
    const e = k * k * (3 - 2 * k);
    out[0] = 1.25 + (0.92 - 1.25) * e;
    out[1] = 0.78 + (1.1 - 0.78) * e;
    return;
  }
  const k = (t - SQ_MID) / (SQUASH_SECS - SQ_MID);
  const e = k * k * (3 - 2 * k);
  out[0] = 0.92 + (1 - 0.92) * e;
  out[1] = 1.1 + (1 - 1.1) * e;
}

export function createUnitModels(renderer: Renderer, opts: UnitModelsOptions = {}): UnitModels {
  const cap = opts.capacity ?? 16;
  const kinds = buildKinds();

  const solid: Material = createStandardMaterial(renderer, {
    label: 'units-solid',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.82,
    metallic: 0,
  });
  const glass: Material = createStandardMaterial(renderer, {
    label: 'units-ice',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.2,
    metallic: 0,
    alphaMode: 'blend',
  });

  /** Ghosted units (`setFade`): the same matte surface, blended. */
  const ghost: Material = createStandardMaterial(renderer, {
    label: 'units-ghost',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.82,
    metallic: 0,
    alphaMode: 'blend',
  });

  /** units14: the soft ground shadow under every unit (matte, blended, never lit bright). */
  const shade: Material = createStandardMaterial(renderer, {
    label: 'units-shadow',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 1,
    metallic: 0,
    alphaMode: 'blend',
  });

  const groups: Record<ModelKind, Group[]> = {} as Record<ModelKind, Group[]>;
  const meshes: Mesh[] = [];
  for (const kind of MODEL_KINDS) {
    groups[kind] = kinds[kind].def.groups.map((g, i) => {
      const mesh = renderer.createMesh({ ...g.geometry, label: `unit-${kind}-${i}` });
      meshes.push(mesh);
      return {
        mesh,
        joint: g.joint,
        glow: GLOWS.indexOf(g.glow),
        power: g.power,
        triangles: g.geometry.indices.length / 3,
        matrices: new Float32Array(cap * AFFINE_FLOATS),
        params: new Float32Array(cap * INSTANCE_PARAM_FLOATS),
        count: 0,
        ghost: {
          matrices: new Float32Array(cap * AFFINE_FLOATS),
          params: new Float32Array(cap * INSTANCE_PARAM_FLOATS),
          count: 0,
        },
      };
    });
  }
  // The frozen shell: a faceted rime crystal sized to each unit.
  const shellGeo = flatShade(
    icosphere({ radius: 0.5, subdivisions: 1, color: lin4(UNIT_HEX.ice) }),
  );
  const shellMesh = renderer.createMesh({ ...shellGeo, label: 'unit-ice-shell' });
  const shellTris = shellGeo.indices.length / 3;
  const mireGeo = flatShade(
    torus({ radius: 0.5, tube: 0.06, segments: [4, 18], color: lin4(UNIT_HEX.silt) }),
  );
  const mireMesh = renderer.createMesh({ ...mireGeo, label: 'unit-mire' });
  const mireTris = mireGeo.indices.length / 3;
  // The boss ring (boss5, critic4 #17): a glowing violet frame on the ground around a boss's
  // own tiles, so the one unit that matters most reads as a boss at a glance on a phone. A
  // four-sided torus is a square frame; its corners stand out past the model, where a round
  // ring was hidden by the hull. Radius 0.5 puts its edges' centre line at 0.5·cos 45°.
  const ringGeo = flatShade(
    torus({ radius: 0.5, tube: 0.065, segments: [4, 4], color: lin4(UNIT_HEX.boss) }),
  );
  const ringMesh = renderer.createMesh({ ...ringGeo, label: 'unit-boss-ring' });
  const ringTris = ringGeo.indices.length / 3;
  const blobGeo = shadowBlob();
  const blobMesh = renderer.createMesh({ ...blobGeo, label: 'unit-shadow' });
  const blobTris = blobGeo.indices.length / 3;
  meshes.push(shellMesh, mireMesh, ringMesh, blobMesh);
  const total = cap * MODEL_KINDS.length;
  const shell = {
    matrices: new Float32Array(total * AFFINE_FLOATS),
    params: new Float32Array(total * INSTANCE_PARAM_FLOATS),
    count: 0,
  };
  const mire = {
    matrices: new Float32Array(total * AFFINE_FLOATS),
    params: new Float32Array(total * INSTANCE_PARAM_FLOATS),
    count: 0,
  };
  const ring = {
    matrices: new Float32Array(total * AFFINE_FLOATS),
    params: new Float32Array(total * INSTANCE_PARAM_FLOATS),
    count: 0,
  };
  const blob = {
    matrices: new Float32Array(total * AFFINE_FLOATS),
    params: new Float32Array(total * INSTANCE_PARAM_FLOATS),
    count: 0,
  };

  // The shared clock and the motion scale (reduced motion cuts shared sways).
  // Kept in an array, with the step's dt: a closure number or a number argument is boxed on
  // every write or call, an array element is not.
  const tick = new Float64Array(2);
  const CLOCK = 0;
  const DT = 1;
  let motion = motionScale(0);
  const offMotion = onReducedMotion((on) => {
    motion = on ? 0 : 1;
  });

  const recs = new Map<string, Rec>();
  const live: Rec[] = [];
  const counts: Record<ModelKind, number> = {} as Record<ModelKind, number>;
  for (const k of MODEL_KINDS) counts[k] = 0;

  // Reused scratch.
  const tint = new Float32Array(4);
  const ip: InstanceParams = { tint, emissive: 0, castShadow: true, receiveShadow: true };
  const shellTint = lin4(UNIT_HEX.rime, 0.42);
  const shellP: InstanceParams = {
    tint: shellTint,
    emissive: 0.35,
    castShadow: false,
    receiveShadow: false,
  };
  const mireP: InstanceParams = { tint: [1, 1, 1, 1], emissive: 0, castShadow: false };
  const ringP: InstanceParams = {
    tint: [1, 1, 1, 1],
    emissive: 0,
    castShadow: false,
    receiveShadow: false,
  };
  const blobTint = new Float32Array([1, 1, 1, 1]);
  const blobP: InstanceParams = {
    tint: blobTint,
    emissive: 0,
    castShadow: false,
    receiveShadow: false,
  };
  const tmp = affine();
  const tmp2 = affine();
  /** The root transform's nine arguments (see `trsFrom`). */
  const rootArgs = new Float64Array(9);
  /** A unit's x-ray box (see `Xray.add`). */
  const xbox = new Float32Array(5);

  const sqOut = new Float64Array(2);

  const get = (id: string): Rec => {
    const r = recs.get(id);
    if (!r) throw new Error(`units: no unit ${id}`);
    return r;
  };

  const xray = createXray(renderer, kinds, cap);
  /** The Drowned's keyline (readable1): a dim bone edge, so a dark shell reads on dark water. */
  const keyline = createXray(renderer, kinds, cap, 'keyline');
  /** A boss's keyline (boss5): the same edge, twice as wide and in the boss violet. */
  const bossline = createXray(renderer, kinds, cap, 'boss');
  /** hero10: a wright's colour halo, then her dark ink line inside it (drawn in that order). */
  const heroRim = createXray(renderer, kinds, cap, 'hero');
  const heroEdge = createXray(renderer, kinds, cap, 'heroEdge');

  const api: UnitModels = {
    silhouette: false,
    xray: true,
    drawCalls: 0,
    triangles: 0,

    add(id, kind) {
      if (recs.has(id)) api.remove(id);
      if (counts[kind] >= cap) throw new Error(`units: more than ${cap} ${kind}`);
      counts[kind]++;
      const spec = kinds[kind];
      const n = spec.def.joints.length;
      const r: Rec = {
        id,
        kind,
        spec,
        placed: false,
        phase: hashPhase(id),
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        yawFrom: 0,
        yawTo: 0,
        yawT: 1,
        yawDur: 0,
        moving: false,
        fx: 0,
        fy: 0,
        fz: 0,
        tx: 0,
        ty: 0,
        tz: 0,
        mt: 0,
        mDur: 0,
        mStyle: 'walk',
        queue: new Float32Array(MAX_QUEUE * 5),
        queued: 0,
        t: 0,
        gait: 0,
        stride: 0,
        marching: false,
        act: -1,
        hit: -1,
        fl: -1,
        flDur: 0.12,
        flK: 0,
        flC: new Float32Array(3),
        sq: -1,
        tumble: 0,
        squat: 1,
        pitch: 0,
        shrink: 1,
        die: -1,
        dead: false,
        fallen: false,
        fall: 0,
        frozen: false,
        mired: false,
        charge: 0,
        wounded: false,
        freezeK: 0,
        mireK: 0,
        submerged: false,
        subK: 0,
        chargeK: 0,
        woundK: 0,
        world: tick[CLOCK]!,
        xray: true,
        fade: 1,
        fadeTo: 1,
        dim: 0,
        dimTo: 0,
        root: affine(),
        joints: new Float32Array(n * AFFINE_FLOATS),
        local: affine(),
        anim: {
          t: 0,
          phase: 0,
          gait: 0,
          stride: 0,
          act: -1,
          hit: -1,
          charge: 0,
          mired: 0,
          wounded: 0,
          world: 0,
          motion: 1,
        },
        out: { pose: new Float32Array(n * POSE_FLOATS), glow: new Float32Array(GLOWS.length) },
      };
      r.anim.phase = r.phase;
      recs.set(id, r);
      live.push(r);
    },

    remove(id) {
      const r = recs.get(id);
      if (!r) return;
      recs.delete(id);
      counts[r.kind]--;
      const i = live.indexOf(r);
      if (i >= 0) live.splice(i, 1);
    },

    has: (id) => recs.has(id),

    place(id, x, y, z, yaw) {
      const r = get(id);
      r.placed = true;
      r.moving = false;
      r.queued = 0;
      r.fallen = false;
      r.fall = 0;
      r.x = x;
      r.y = y;
      r.z = z;
      if (yaw !== undefined) {
        r.yaw = yaw;
        r.yawTo = yaw;
        r.yawT = 1;
      }
    },

    moveTo(id, x, y, z, o = {}) {
      const r = get(id);
      const style = o.style ?? 'walk';
      const dist = Math.hypot(
        x - (o.queue && r.moving ? r.tx : r.x),
        z - (o.queue && r.moving ? r.tz : r.z),
      );
      const secs =
        o.secs ?? (style === 'fall' ? 0.7 : Math.max(0.12, dist * (style === 'walk' ? 0.24 : 0.2)));
      if (o.queue && r.moving && r.queued < MAX_QUEUE) {
        const q = r.queued * 5;
        r.queue[q] = x;
        r.queue[q + 1] = y;
        r.queue[q + 2] = z;
        r.queue[q + 3] = secs;
        r.queue[q + 4] = STYLE_CODE[style];
        r.queued++;
        let left = r.mDur - r.mt;
        for (let i = 0; i < r.queued; i++) left += r.queue[i * 5 + 3]!;
        return left;
      }
      r.placed = true;
      r.queued = 0;
      startMove(r, x, y, z, secs, style);
      return secs;
    },

    face(id, yaw, secs = 0.18) {
      const r = get(id);
      r.yawFrom = r.yaw;
      r.yawTo = yaw;
      r.yawT = 0;
      r.yawDur = secs;
      if (secs <= 0) {
        r.yaw = yaw;
        r.yawT = 1;
      }
    },

    flash(id, rgb, k, ms) {
      const r = recs.get(id);
      if (!r) return;
      r.fl = 0;
      r.flDur = Math.max(0.03, ms / 1000);
      r.flK = k;
      r.flC[0] = rgb[0];
      r.flC[1] = rgb[1];
      r.flC[2] = rgb[2];
    },

    squash(id) {
      const r = recs.get(id);
      if (r) r.sq = 0;
    },

    deathPose(id, tumble, squat, pitch = 0, scale = 1) {
      const r = recs.get(id);
      if (!r) return;
      r.tumble = tumble;
      r.squat = squat;
      r.pitch = pitch;
      r.shrink = scale;
    },

    play(id, motion) {
      const r = get(id);
      if (motion === 'act') {
        r.act = 0;
        return ACT_SECS;
      }
      if (motion === 'hit') {
        r.hit = 0;
        return HIT_SECS;
      }
      r.die = 0;
      return DIE_SECS;
    },

    setStatus(id, s) {
      const r = get(id);
      if (s.frozen !== undefined) r.frozen = s.frozen;
      if (s.mired !== undefined) r.mired = s.mired;
      if (s.submerged !== undefined) r.submerged = s.submerged;
      if (s.charge !== undefined) r.charge = Math.max(0, Math.min(2, s.charge));
      if (s.wounded !== undefined) r.wounded = s.wounded;
    },

    revive(id) {
      const r = get(id);
      r.dead = false;
      r.tumble = 0;
      r.squat = 1;
      r.pitch = 0;
      r.shrink = 1;
      r.die = -1;
      r.fallen = false;
      r.fall = 0;
    },

    pose(id, p) {
      const r = get(id);
      switch (p) {
        case 'idle':
          api.revive(id);
          r.marching = false;
          r.frozen = false;
          r.mired = false;
          r.charge = 0;
          r.wounded = false;
          r.act = -1;
          r.hit = -1;
          return 0;
        case 'move':
          r.marching = true;
          return 0;
        case 'act':
        case 'hit':
        case 'die':
          if (p !== 'die') api.revive(id);
          return api.play(id, p);
        case 'frozen':
          r.frozen = true;
          return 0.25;
        case 'mired':
          r.mired = true;
          return 0.25;
        case 'fed':
          r.charge = r.charge >= 2 ? 1 : r.charge + 1;
          return 0.3;
        case 'wounded':
          r.wounded = !r.wounded;
          return 0.4;
      }
    },

    setMarching(id, on) {
      get(id).marching = on;
    },

    setXray(id, on) {
      get(id).xray = on;
    },

    setFade(id, alpha) {
      const r = recs.get(id);
      if (r) r.fadeTo = Math.max(0, Math.min(1, alpha));
    },

    fadeOf(id) {
      return recs.get(id)?.fade ?? 1;
    },

    setDim(id, k) {
      const r = recs.get(id);
      if (r) r.dimTo = Math.max(0, Math.min(1, k));
    },

    busy(id) {
      const r = get(id);
      return r.moving || r.act >= 0 || r.hit >= 0 || (r.die >= 0 && !r.dead);
    },

    hitBox(id, min, max) {
      const r = recs.get(id);
      if (!r?.placed || r.dead) return false;
      const e = r.spec.extent;
      const rad = Math.min(e.radius, isBigKind(r.kind) ? 1 : 0.55);
      min[0] = r.x - rad;
      min[1] = r.y + e.minY;
      min[2] = r.z - rad;
      max[0] = r.x + rad;
      max[1] = r.y + e.maxY;
      max[2] = r.z + rad;
      return true;
    },

    glowPoint(id, out) {
      const r = recs.get(id);
      const l = r?.spec.light;
      if (!r || !l || !r.placed || r.dead) return 0;
      const m = r.joints;
      const o = l.joint * AFFINE_FLOATS;
      const lx = l.at[0];
      const ly = l.at[1];
      const lz = l.at[2];
      out[0] = m[o]! * lx + m[o + 1]! * ly + m[o + 2]! * lz + m[o + 3]!;
      out[1] = m[o + 4]! * lx + m[o + 5]! * ly + m[o + 6]! * lz + m[o + 7]!;
      out[2] = m[o + 8]! * lx + m[o + 9]! * ly + m[o + 10]! * lz + m[o + 11]!;
      const g = r.out.glow[l.glow]!;
      const strength = l.strength > 0 ? l.strength * g : r.chargeK * 0.5;
      return strength * (1 - 0.7 * r.freezeK);
    },

    chainPoint(id, out, end = 'fore') {
      const r = recs.get(id);
      const c = r?.spec.chains[end === 'aft' ? 1 : 0];
      if (!r || !c || !r.placed || r.dead) return false;
      const m = r.joints;
      const o = c.joint * AFFINE_FLOATS;
      const lx = c.at[0];
      const ly = c.at[1];
      const lz = c.at[2];
      out[0] = m[o]! * lx + m[o + 1]! * ly + m[o + 2]! * lz + m[o + 3]!;
      out[1] = m[o + 4]! * lx + m[o + 5]! * ly + m[o + 6]! * lz + m[o + 7]!;
      out[2] = m[o + 8]! * lx + m[o + 9]! * ly + m[o + 10]! * lz + m[o + 11]!;
      return true;
    },

    chainPointToward(id, dx, dz, out) {
      if (!this.chainPoint(id, out, 'fore')) return false;
      const fx = out[0]!;
      const fy = out[1]!;
      const fz = out[2]!;
      if (!this.chainPoint(id, out, 'aft')) {
        out[0] = fx;
        out[1] = fy;
        out[2] = fz;
        return true;
      }
      // The two ends straddle the centre, so the sign of (fore − aft)·d picks the end.
      if ((fx - out[0]!) * dx + (fz - out[2]!) * dz >= 0) {
        out[0] = fx;
        out[1] = fy;
        out[2] = fz;
      }
      return true;
    },

    update(dt) {
      const d = Math.min(dt, 0.1);
      tick[CLOCK] = tick[CLOCK]! + d;
      tick[DT] = d;
      for (let i = 0; i < live.length; i++) step(live[i]!);
    },

    render(frame) {
      let draws = 0;
      let tris = 0;
      // Indexed loops throughout: for-of iterators cost ~5 KB a frame here (perf lane).
      for (let ki = 0; ki < MODEL_KINDS.length; ki++) {
        const gl = groups[MODEL_KINDS[ki]!];
        for (let gi = 0; gi < gl.length; gi++) {
          gl[gi]!.count = 0;
          gl[gi]!.ghost.count = 0;
        }
      }
      shell.count = 0;
      mire.count = 0;
      ring.count = 0;
      blob.count = 0;
      const sil = api.silhouette;
      const seeThrough = api.xray && !sil;
      xray.begin();
      keyline.begin();
      bossline.begin();
      heroEdge.begin();
      heroRim.begin();
      for (let li = 0; li < live.length; li++) {
        const r = live[li]!;
        if (!r.placed || r.dead) continue;
        const gs = groups[r.kind];
        // Tint: white (vertex colours), a pale flash when hit, cool when frozen.
        const flash = r.hit >= 0 ? (1 - r.hit) * (1 - r.hit) * 0.55 : 0;
        // impact7: the impact flash, held one frame then linear over its length.
        const fl = sil ? 0 : flashAt(r);
        const f = r.freezeK;
        if (sil) {
          tint[0] = 0;
          tint[1] = 0;
          tint[2] = 0;
        } else {
          tint[0] = (1 - 0.3 * f) * (1 + flash);
          tint[1] = (1 - 0.12 * f) * (1 + flash * 0.9);
          tint[2] = (1 + 0.1 * f) * (1 + flash * 0.8);
          // Done for the turn: darker and cooler, so the hue drains toward a slate grey
          // (vertex colours only multiply, so this is as close to grey as a tint gets).
          // bosses14: under water, darker and bluer (the tile's water closes over it).
          const w = r.subK;
          if (w > 0) {
            tint[0] *= 1 - 0.45 * w;
            tint[1] *= 1 - 0.3 * w;
            tint[2] *= 1 - 0.1 * w;
          }
          const d = r.dim;
          if (d > 0) {
            tint[0] *= 1 - 0.6 * d;
            tint[1] *= 1 - 0.55 * d;
            tint[2] *= 1 - 0.4 * d;
          } // unlocks21: the chosen hero colour scheme (render/units/scheme.ts).
          const ht = WRIGHT_KINDS.has(r.kind) ? heroTint() : null;
          if (ht) {
            tint[0] *= ht[0];
            tint[1] *= ht[1];
            tint[2] *= ht[2];
            noteHeroTinted();
          }
        }
        // A ghosted unit goes to its groups' blended batches (never in the silhouette view).
        const ghosted = !sil && r.fade < 0.995;
        if (fl > 0) {
          // Vertex colours multiply the tint, so "white" is an HDR push the tonemap blows out.
          const c = r.flC;
          tint[0] = tint[0]! * (1 - fl) + c[0]! * FLASH_HDR * fl;
          tint[1] = tint[1]! * (1 - fl) + c[1]! * FLASH_HDR * fl;
          tint[2] = tint[2]! * (1 - fl) + c[2]! * FLASH_HDR * fl;
        }
        tint[3] = ghosted ? r.fade : 1;
        for (let gi = 0; gi < gs.length; gi++) {
          const g = gs[gi]!;
          const b = ghosted ? g.ghost : g;
          const i = b.count++;
          for (let k = 0; k < AFFINE_FLOATS; k++) {
            b.matrices[i * AFFINE_FLOATS + k] = r.joints[g.joint * AFFINE_FLOATS + k]!;
          }
          ip.emissive =
            sil || g.power === 0
              ? 0
              : g.power *
                r.out.glow[g.glow]! *
                (1 - 0.6 * f) *
                (1 - 0.8 * r.dim) *
                (ghosted ? r.fade : 1);
          if (fl > 0) ip.emissive += FLASH_GLOW * fl;
          writeInstanceParams(b.params, i * INSTANCE_PARAM_FLOATS, ip);
        }
        const e = r.spec.extent;
        // The x-ray: standing units only (not one dying or going over the edge). Its box is the
        // unit's tile column, a hair inside the tile so a bank or a wall on the edge counts.
        if (seeThrough && r.xray && !ghosted && r.die < 0 && r.fall === 0) {
          xbox[0] = r.x;
          xbox[1] = r.z;
          xbox[2] = r.y + Math.min(0, e.minY) - 0.05;
          xbox[3] = r.y + e.maxY + 0.12;
          xbox[4] = Math.min(e.radius, isBigKind(r.kind) ? 1 : 0.5) - 0.015;
          xray.add(r.kind, r.joints, xbox);
          if (isBossKind(r.kind)) bossline.add(r.kind, r.joints, xbox);
          else if (!WRIGHT_KINDS.has(r.kind)) keyline.add(r.kind, r.joints, xbox);
          // Done for the turn: the halo dims with the model, the ink stays.
          else heroRim.add(r.kind, r.joints, xbox, 1 - 0.55 * r.dim);
          // units14: every unit in the open is inked, a dark line hugging its model inside its
          // side's colour, so each silhouette reads crisp on the calm ground at phone size.
          heroEdge.add(r.kind, r.joints, xbox);
        }
        // units14: the soft ground shadow (research: units carry a ground shadow). It sits flat
        // on the tile under the feet, fades as the unit fades, dies or lifts off, and is gone
        // in the silhouette view and over the edge.
        if (!sil && r.fall === 0) {
          const big = isBigKind(r.kind);
          const lift = Math.max(0, -Math.min(0, e.minY));
          const k =
            (r.die >= 0 ? Math.max(0, 1 - r.die * 1.5) : 1) * (ghosted ? r.fade : 1) * r.shrink;
          if (k > 0.02) {
            const w = Math.min(e.radius * 2 * 1.12, big ? 1.9 : 0.86) * (1 - 0.2 * lift);
            rootArgs[0] = r.x;
            rootArgs[1] = r.y + SHADOW_Y;
            rootArgs[2] = r.z;
            rootArgs[3] = 0;
            rootArgs[4] = 0;
            rootArgs[5] = 0;
            rootArgs[6] = w;
            rootArgs[7] = 1;
            rootArgs[8] = w;
            trsFrom(tmp, rootArgs);
            blob.matrices.set(tmp, blob.count * AFFINE_FLOATS);
            blobTint[3] = k;
            writeInstanceParams(blob.params, blob.count * INSTANCE_PARAM_FLOATS, blobP);
            blob.count++;
          }
        }
        if (f > 0.01) {
          const w = Math.min(e.radius * 2 + 0.12, isBigKind(r.kind) ? 2 : 1.05);
          const h = (e.maxY - Math.max(0, e.minY)) * 1.08 + 0.06;
          const s = 0.6 + 0.4 * f;
          rootArgs[0] = r.x;
          rootArgs[1] = r.y + h * 0.5 * s - 0.02;
          rootArgs[2] = r.z;
          rootArgs[3] = 0;
          rootArgs[4] = r.yaw + 0.4;
          rootArgs[5] = 0;
          rootArgs[6] = w * s;
          rootArgs[7] = h * s;
          rootArgs[8] = w * s;
          trsFrom(tmp, rootArgs);
          shell.matrices.set(tmp, shell.count * AFFINE_FLOATS);
          shellTint[3] = sil ? 0 : 0.42 * f;
          shellP.emissive = 0.3 * f;
          writeInstanceParams(shell.params, shell.count * INSTANCE_PARAM_FLOATS, shellP);
          shell.count++;
        }
        // The boss ring: on the ground at the boss's feet, a slow breath of glow (held steady
        // under reduced motion), gone as it dies or goes over the edge.
        if (!sil && r.fall === 0 && isBossKind(r.kind)) {
          const k = r.die >= 0 ? Math.max(0, 1 - r.die * 2) : 1;
          if (k > 0.01) {
            // The frame's centre line just inside the tile edge (0.46 of the tile's 0.5 half, the
            // 2 × 2 bosses' 0.96 of 1): it rims the boss's own tiles and never a neighbour's.
            const w = ((isBigKind(r.kind) ? 0.97 : 0.5) * 2) / Math.SQRT1_2;
            rootArgs[0] = r.x;
            rootArgs[1] = r.y + 0.03;
            rootArgs[2] = r.z;
            rootArgs[3] = 0;
            rootArgs[4] = Math.PI / 4;
            rootArgs[5] = 0;
            rootArgs[6] = w;
            rootArgs[7] = 0.5;
            rootArgs[8] = w;
            trsFrom(tmp, rootArgs);
            ring.matrices.set(tmp, ring.count * AFFINE_FLOATS);
            ringP.emissive =
              k * (1 - 0.6 * r.dim) * (0.75 + 0.2 * motion * Math.sin(tick[CLOCK]! * 2.2));
            writeInstanceParams(ring.params, ring.count * INSTANCE_PARAM_FLOATS, ringP);
            ring.count++;
          }
        }
        if (r.mireK > 0.01 && !sil) {
          const w = Math.min(e.radius * 2 + 0.1, isBigKind(r.kind) ? 1.9 : 0.95);
          const s = r.mireK;
          rootArgs[0] = r.x;
          rootArgs[1] = r.y + 0.01;
          rootArgs[2] = r.z;
          rootArgs[3] = 0;
          rootArgs[4] = 0;
          rootArgs[5] = 0;
          rootArgs[6] = w * s;
          rootArgs[7] = 0.6;
          rootArgs[8] = w * s;
          trsFrom(tmp, rootArgs);
          mire.matrices.set(tmp, mire.count * AFFINE_FLOATS);
          writeInstanceParams(mire.params, mire.count * INSTANCE_PARAM_FLOATS, mireP);
          mire.count++;
        }
      }
      if (blob.count > 0) {
        frame.meshes(blobMesh, shade, blob);
        draws++;
        tris += blobTris * blob.count;
      }
      for (let ki = 0; ki < MODEL_KINDS.length; ki++) {
        const gl = groups[MODEL_KINDS[ki]!];
        for (let gi = 0; gi < gl.length; gi++) {
          const g = gl[gi]!;
          if (g.count > 0) {
            frame.meshes(g.mesh, solid, g);
            draws++;
            tris += g.triangles * g.count;
          }
          if (g.ghost.count > 0) {
            frame.meshes(g.mesh, ghost, g.ghost);
            draws++;
            tris += g.triangles * g.ghost.count;
          }
        }
      }
      if (ring.count > 0) {
        frame.meshes(ringMesh, solid, ring);
        draws++;
        tris += ringTris * ring.count;
      }
      if (mire.count > 0) {
        frame.meshes(mireMesh, solid, mire);
        draws++;
        tris += mireTris * mire.count;
      }
      if (shell.count > 0 && !sil) {
        frame.meshes(shellMesh, glass, shell);
        draws++;
        tris += shellTris * shell.count;
      }
      if (xray.count > 0) frame.drawable(xray);
      if (keyline.count > 0) frame.drawable(keyline);
      if (bossline.count > 0) frame.drawable(bossline);
      if (heroRim.count > 0) frame.drawable(heroRim);
      if (heroEdge.count > 0) frame.drawable(heroEdge);
      // The x-ray's own draws (four a kind on the board) as of the frame before.
      (api as { drawCalls: number }).drawCalls =
        draws + xray.draws + keyline.draws + bossline.draws + heroEdge.draws + heroRim.draws;
      (api as { triangles: number }).triangles = tris;
    },

    destroy() {
      offMotion();
      for (const m of meshes) m.destroy?.();
      xray.destroy();
      keyline.destroy();
      bossline.destroy();
      heroEdge.destroy();
      heroRim.destroy();
      recs.clear();
      live.length = 0;
    },
  };

  function startMove(r: Rec, x: number, y: number, z: number, secs: number, style: MoveStyle) {
    r.fx = r.x;
    r.fy = r.y;
    r.fz = r.z;
    r.tx = x;
    r.ty = y;
    r.tz = z;
    r.mt = 0;
    r.mDur = Math.max(0.01, secs);
    r.mStyle = style;
    r.moving = true;
    if (style === 'walk' && (Math.abs(x - r.x) > 1e-3 || Math.abs(z - r.z) > 1e-3)) {
      api.face(r.id, Math.atan2(x - r.x, z - r.z), 0.14);
    }
  }

  function step(r: Rec) {
    const dt = tick[DT]!;
    // Status easing.
    r.freezeK = Math.min(1, Math.max(0, r.freezeK + (r.frozen ? dt : -dt) * 5));
    r.mireK = Math.min(1, Math.max(0, r.mireK + (r.mired ? dt : -dt) * 4));
    // bosses14: a slow, calm sink (about 0.8 s) and rise.
    r.subK = Math.min(1, Math.max(0, r.subK + (r.submerged ? dt : -dt) * 1.25));
    r.chargeK += (r.charge - r.chargeK) * Math.min(1, dt * 6);
    if (r.fade !== r.fadeTo) {
      r.fade += (r.fadeTo - r.fade) * Math.min(1, dt * 12);
      if (Math.abs(r.fade - r.fadeTo) < 0.005) r.fade = r.fadeTo;
    }
    if (r.dim !== r.dimTo) {
      r.dim += (r.dimTo - r.dim) * Math.min(1, dt * 8);
      if (Math.abs(r.dim - r.dimTo) < 0.005) r.dim = r.dimTo;
    }
    r.woundK = Math.min(1, Math.max(0, r.woundK + (r.wounded ? dt : -dt) * 2.5));
    const frozen = r.frozen;
    // Facing.
    if (r.yawT < 1) {
      r.yawT = Math.min(1, r.yawT + dt / Math.max(0.01, r.yawDur));
      r.yaw = angleLerp(r.yawFrom, r.yawTo, ease(r.yawT));
    }
    // Movement.
    let walking = r.marching && !frozen;
    let lean = 0;
    if (r.moving) {
      r.mt += dt;
      const k = Math.min(1, Math.max(0, r.mt / r.mDur));
      const style = r.mStyle;
      const kk = style === 'walk' ? k : style === 'slide' ? 1 - (1 - k) * (1 - k) : k;
      r.x = r.fx + (r.tx - r.fx) * kk;
      r.z = r.fz + (r.tz - r.fz) * kk;
      if (style === 'fall') {
        // Over the edge, then down: the board's chasm takes it.
        const edge = Math.min(1, k / 0.35);
        r.x = r.fx + (r.tx - r.fx) * ease(edge);
        r.z = r.fz + (r.tz - r.fz) * ease(edge);
        r.fall = k < 0.35 ? 0 : ((k - 0.35) / 0.65) ** 2;
        r.y = r.fy + (r.ty - r.fy) * k;
      } else {
        r.y = r.fy + (r.ty - r.fy) * kk;
      }
      if (style === 'walk') walking = true;
      if (style === 'slide') lean = -0.25 * (1 - k);
      if (k >= 1) {
        r.moving = false;
        if (style === 'fall') {
          r.fallen = true;
          r.dead = true;
        }
        if (r.queued > 0) {
          const q = r.queue;
          startMove(r, q[0]!, q[1]!, q[2]!, q[3]!, CODE_STYLE[q[4]!]!);
          q.copyWithin(0, 5, r.queued * 5);
          r.queued--;
        }
      }
    }
    // Clocks: frozen units hold still, and so does the walk cycle.
    if (!frozen) {
      r.t += dt;
      r.world = tick[CLOCK]!;
      r.gait += ((walking ? 1 : 0) - r.gait) * Math.min(1, dt * 10);
      r.stride += dt * 11 * r.gait;
      if (r.act >= 0) r.act = r.act + dt / ACT_SECS >= 1 ? -1 : r.act + dt / ACT_SECS;
    }
    if (r.hit >= 0) r.hit = r.hit + dt / HIT_SECS >= 1 ? -1 : r.hit + dt / HIT_SECS;
    if (r.fl >= 0) r.fl = r.fl + dt >= FLASH_HOLD + r.flDur ? -1 : r.fl + dt;
    if (r.sq >= 0) r.sq = r.sq + dt >= SQUASH_SECS ? -1 : r.sq + dt;
    if (r.die >= 0 && !r.dead) {
      r.die = Math.min(1, r.die + dt / DIE_SECS);
      if (r.die >= 1) r.dead = true;
    }
    // Animate.
    const a = r.anim;
    a.t = r.t;
    a.gait = r.gait;
    a.stride = r.stride;
    a.act = r.act;
    a.hit = r.hit;
    a.charge = r.chargeK;
    a.mired = r.mireK;
    a.wounded = r.woundK;
    a.world = r.world;
    a.motion = motion;
    r.out.glow.fill(1);
    r.spec.animate(a, r.out);
    // Root: position, facing, recoil, die, mire, fall.
    const hk = r.hit >= 0 ? (1 - r.hit) * (1 - r.hit) : 0;
    const dk = r.die >= 0 ? ease(r.die) : 0;
    const ext = r.spec.extent;
    const sub = r.subK > 0 ? ease(r.subK) * 0.45 * (ext.maxY - ext.minY) : 0;
    const sink = 0.09 * r.mireK + 0.45 * dk * dk + 2.2 * r.fall + sub;
    const back = 0.07 * hk;
    const bx = -Math.sin(r.yaw) * back;
    const bz = -Math.cos(r.yaw) * back;
    const shrink = 1 - 0.35 * dk - 0.5 * r.fall;
    const wobble = r.die >= 0 ? 0.1 * Math.sin(r.die * 26) * (1 - dk) : 0;
    const sc = shrink * r.shrink * r.spec.scale;
    rootArgs[0] = r.x + bx;
    rootArgs[1] = r.y - sink;
    rootArgs[2] = r.z + bz;
    rootArgs[3] = lean - 0.12 * hk - 0.9 * dk * dk + 0.5 * r.fall + r.pitch;
    rootArgs[4] = r.yaw;
    rootArgs[5] = wobble + r.tumble;
    // impact7: squash-and-stretch about the feet (feel7 A2).
    squashAt(r.sq, sqOut);
    rootArgs[6] = sc * sqOut[0]!;
    rootArgs[7] = sc * (1 - 0.06 * r.mireK) * sqOut[1]! * r.squat;
    rootArgs[8] = sc * sqOut[0]!;
    trsFrom(r.root, rootArgs);
    // Joints, parents first.
    const def = r.spec.def;
    const pose = r.out.pose;
    for (let j = 0; j < def.joints.length; j++) {
      const jd = def.joints[j]!;
      jointLocal(r.local, jd.pivot, pose, j * POSE_FLOATS);
      if (jd.parent < 0) {
        mul(r.joints, r.root, r.local, j * AFFINE_FLOATS);
      } else {
        const po = jd.parent * AFFINE_FLOATS;
        for (let k = 0; k < AFFINE_FLOATS; k++) tmp2[k] = r.joints[po + k]!;
        mul(r.joints, tmp2, r.local, j * AFFINE_FLOATS);
      }
    }
  }

  return api;
}
