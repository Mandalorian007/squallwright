/**
 * Every unit kind's model, animator and measured extent. Pure geometry: runs in Node, so the
 * silhouette tests can measure the models without a GPU.
 */

import { WRIGHT_IDS } from '../../content/registry';
import {
  ANCHOR_CHAIN_JOINTS,
  ANCHOR_CHAIN_POINTS,
  animateAnchor,
  animateDredger,
  animateSinger,
  buildAnchor,
  buildDredger,
  buildSinger,
} from './bosses';
import { GLOWS, type ModelDef, type ModelExtent, measure } from './build';
import {
  animateBeetle,
  animateEngine,
  animateHarpooner,
  animateMaelstrom,
  animateRaker,
  animateShellback,
  animateSiphon,
  animateSpitter,
  animateTidecaller,
  buildBeetle,
  buildEngine,
  buildHarpooner,
  buildMaelstrom,
  buildRaker,
  buildShellback,
  buildSiphon,
  buildSpitter,
  buildTidecaller,
} from './drowned';
import type { Animator } from './pose';
import {
  animateHesper,
  animateOsric,
  animateWren,
  buildHesper,
  buildOsric,
  buildWren,
} from './wrights';

/** Every unit kind with a model, in gallery order. A new Drowned goes in this list. */
export const UNIT_KINDS = [
  ...WRIGHT_IDS,
  'beetle',
  'spitter',
  'shellback',
  'siphon',
  'tidecaller',
  'harpooner',
  'raker',
  'maelstrom',
  'dredger',
  'anchor',
  'singer',
] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

/**
 * Every kind with a model: the gallery's twelve plus the Engine, the Maelstrom's second phase
 * (it takes the Maelstrom's place on the board, so the gallery does not list it).
 */
export type ModelKind = UnitKind | 'engine';
export const MODEL_KINDS: readonly ModelKind[] = [...UNIT_KINDS, 'engine'];
/** Kinds that stand on a 2 × 2 footprint (placed at its centre; |x|, |z| up to 1). */
export const BIG_KINDS: readonly ModelKind[] = ['maelstrom', 'engine', 'anchor'];
/** The region bosses (D-026): they show the wounded look at half HP. */
export const REGION_BOSS_KINDS: readonly ModelKind[] = ['dredger', 'anchor', 'singer'];
/** True for a kind that stands on a 2 × 2 footprint. */
export const isBigKind = (k: ModelKind): boolean => BIG_KINDS.includes(k);
/**
 * Every boss on the board (boss5, critic4 #17): the three region bosses and the Maelstrom in
 * both phases. They stand on a violet ground ring under a violet keyline, so a boss reads as a
 * boss at a glance on a phone; the size-1 ones are also drawn larger than any other Drowned.
 */
export const BOSS_KINDS: readonly ModelKind[] = [
  'dredger',
  'anchor',
  'singer',
  'maelstrom',
  'engine',
];
/** True for a boss kind (`BOSS_KINDS`). */
export const isBossKind = (k: ModelKind): boolean => BOSS_KINDS.includes(k);
/**
 * How far a size-1 boss may overhang its tile centre (|x|, |z|), against 0.55 for every other
 * size-1 unit. Bosses are the one unit allowed to dominate (boss5): a little low hull or pool
 * edge over the tile line, never enough to cover a neighbour's model (they stand 0.5 further).
 */
export const BOSS_HALF = 0.62;

// ── Kinds ────────────────────────────────────────────────────────────────────────────────────

export interface Light {
  joint: number;
  at: readonly [number, number, number];
  glow: number;
  strength: number;
}

export interface KindSpec {
  def: ModelDef;
  animate: Animator;
  /** Uniform scale the runtime draws this kind at (phone-scale readability, D-012). */
  scale: number;
  /** Measured extent at `scale`, in tile units: what the board sees. */
  extent: ModelExtent;
  /** Points a light should sit at (lantern, rod tip, fed core). */
  light: Light | null;
  /**
   * Where chains leave the model (the Anchor's two drag chains: fore, then aft), each a joint
   * and a model point. Empty for a kind with none.
   */
  chains: readonly { joint: number; at: readonly [number, number, number] }[];
}

function lightAt(
  def: ModelDef,
  joint: string,
  at: readonly [number, number, number],
  glow: 'charge' | 'eye' | 'rime',
  strength: number,
): Light {
  const j = def.joints.findIndex((d) => d.name === joint);
  if (j < 0) throw new Error(`unit light: no joint ${joint}`);
  return { joint: j, at, glow: GLOWS.indexOf(glow), strength };
}

/** Every kind's model and animator, built once (exported for the silhouette tests). */
/**
 * Draw scale per kind. Models are authored at roughly 1 tile = 1 unit; at phone scale (a tile
 * is 45-60 px) the Drowned need to fill their tile to read, and the wrights need to stand
 * well above them (legible18: every hero and small Drowned a step larger, still inside). A model may overhang its tile edge slightly (|x|,|z| <= 0.55).
 */
export const UNIT_SCALE: Record<ModelKind, number> = {
  wren: 1.4,
  osric: 1.18,
  hesper: 1.42,
  beetle: 1.14,
  spitter: 1.45,
  shellback: 1.17,
  siphon: 1.4,
  tidecaller: 1.3,
  harpooner: 1.2,
  raker: 1.2,
  maelstrom: 1.05,
  engine: 1.05,
  // Size-1 bosses: a third larger than the small Drowned (boss5), inside `BOSS_HALF`.
  dredger: 1.5,
  anchor: 1.0,
  singer: 1.42,
};

function scaled(e: ModelExtent, s: number): ModelExtent {
  return {
    minX: e.minX * s,
    maxX: e.maxX * s,
    minY: e.minY * s,
    maxY: e.maxY * s,
    minZ: e.minZ * s,
    maxZ: e.maxZ * s,
    radius: e.radius * s,
    triangles: e.triangles,
  };
}

function withChains(s: KindSpec): KindSpec {
  const at = (name: string) => {
    const joint = s.def.joints.findIndex((d) => d.name === name);
    if (joint < 0) throw new Error(`unit chain: no joint ${name}`);
    return joint;
  };
  return {
    ...s,
    chains: [
      { joint: at(ANCHOR_CHAIN_JOINTS.fore), at: ANCHOR_CHAIN_POINTS.fore },
      { joint: at(ANCHOR_CHAIN_JOINTS.aft), at: ANCHOR_CHAIN_POINTS.aft },
    ],
  };
}

/** Every kind's model and animator, built once (exported for the silhouette tests). */
export function buildKinds(): Record<ModelKind, KindSpec> {
  const spec = (
    kind: ModelKind,
    def: ModelDef,
    animate: Animator,
    light: (d: ModelDef) => Light | null = () => null,
  ): KindSpec => {
    const scale = UNIT_SCALE[kind];
    return {
      def,
      animate,
      scale,
      extent: scaled(measure(def), scale),
      light: light(def),
      chains: [],
    };
  };
  return {
    wren: spec('wren', buildWren(), animateWren, (d) =>
      lightAt(d, 'rod', [0.19, 1.07, 0.06], 'charge', 1),
    ),
    osric: spec('osric', buildOsric(), animateOsric),
    hesper: spec('hesper', buildHesper(), animateHesper, (d) =>
      lightAt(d, 'lantern', [0.12, 1.1, 0.06], 'rime', 1),
    ),
    beetle: spec('beetle', buildBeetle(), animateBeetle),
    spitter: spec('spitter', buildSpitter(), animateSpitter),
    shellback: spec('shellback', buildShellback(), animateShellback),
    siphon: spec('siphon', buildSiphon(), animateSiphon, (d) =>
      lightAt(d, 'core', [0, 0.4, 0.27], 'eye', 0),
    ),
    tidecaller: spec('tidecaller', buildTidecaller(), animateTidecaller),
    harpooner: spec('harpooner', buildHarpooner(), animateHarpooner),
    raker: spec('raker', buildRaker(), animateRaker),
    maelstrom: spec('maelstrom', buildMaelstrom(), animateMaelstrom),
    engine: spec('engine', buildEngine(), animateEngine),
    dredger: spec('dredger', buildDredger(), animateDredger),
    anchor: withChains(spec('anchor', buildAnchor(), animateAnchor)),
    singer: spec('singer', buildSinger(), animateSinger),
  };
}
