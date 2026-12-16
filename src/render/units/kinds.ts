/**
 * Every unit kind's model, animator and measured extent. Pure geometry: runs in Node, so the
 * silhouette tests can measure the models without a GPU.
 */
import { GLOWS, type ModelDef, type ModelExtent, measure } from './build';
import {
  animateBeetle,
  animateEngine,
  animateMaelstrom,
  animateShellback,
  animateSiphon,
  animateSpitter,
  animateTidecaller,
  buildBeetle,
  buildEngine,
  buildMaelstrom,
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

export type UnitKind =
  | 'wren'
  | 'osric'
  | 'hesper'
  | 'beetle'
  | 'spitter'
  | 'shellback'
  | 'siphon'
  | 'tidecaller'
  | 'maelstrom';

export const UNIT_KINDS: readonly UnitKind[] = [
  'wren',
  'osric',
  'hesper',
  'beetle',
  'spitter',
  'shellback',
  'siphon',
  'tidecaller',
  'maelstrom',
];

/**
 * Every kind with a model: the gallery's nine plus the Engine, the Maelstrom's second phase
 * (it takes the Maelstrom's place on the board, so the gallery does not list it).
 */
export type ModelKind = UnitKind | 'engine';
export const MODEL_KINDS: readonly ModelKind[] = [...UNIT_KINDS, 'engine'];
/** Kinds that stand on a 2 × 2 footprint (placed at its centre; |x|, |z| up to 1). */
export const BIG_KINDS: readonly ModelKind[] = ['maelstrom', 'engine'];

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
 * well above them. A model may overhang its tile edge slightly (|x|,|z| <= 0.55).
 */
export const UNIT_SCALE: Record<ModelKind, number> = {
  wren: 1.32,
  osric: 1.18,
  hesper: 1.32,
  beetle: 1.12,
  spitter: 1.35,
  shellback: 1.15,
  siphon: 1.4,
  tidecaller: 1.25,
  maelstrom: 1.05,
  engine: 1.05,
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

/** Every kind's model and animator, built once (exported for the silhouette tests). */
export function buildKinds(): Record<ModelKind, KindSpec> {
  const spec = (
    kind: ModelKind,
    def: ModelDef,
    animate: Animator,
    light: (d: ModelDef) => Light | null = () => null,
  ): KindSpec => {
    const scale = UNIT_SCALE[kind];
    return { def, animate, scale, extent: scaled(measure(def), scale), light: light(def) };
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
    maelstrom: spec('maelstrom', buildMaelstrom(), animateMaelstrom),
    engine: spec('engine', buildEngine(), animateEngine),
  };
}
