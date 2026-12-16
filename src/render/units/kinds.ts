/**
 * Every unit kind's model, animator and measured extent. Pure geometry: runs in Node, so the
 * silhouette tests can measure the models without a GPU.
 */
import { GLOWS, type ModelDef, type ModelExtent, measure } from './build';
import {
  animateBeetle,
  animateMaelstrom,
  animateShellback,
  animateSiphon,
  animateSpitter,
  animateTidecaller,
  buildBeetle,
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
export function buildKinds(): Record<UnitKind, KindSpec> {
  const spec = (
    def: ModelDef,
    animate: Animator,
    light: (d: ModelDef) => Light | null = () => null,
  ): KindSpec => ({ def, animate, extent: measure(def), light: light(def) });
  return {
    wren: spec(buildWren(), animateWren, (d) => lightAt(d, 'rod', [0.19, 1.07, 0.06], 'charge', 1)),
    osric: spec(buildOsric(), animateOsric),
    hesper: spec(buildHesper(), animateHesper, (d) =>
      lightAt(d, 'lantern', [0.12, 1.1, 0.06], 'rime', 1),
    ),
    beetle: spec(buildBeetle(), animateBeetle),
    spitter: spec(buildSpitter(), animateSpitter),
    shellback: spec(buildShellback(), animateShellback),
    siphon: spec(buildSiphon(), animateSiphon, (d) => lightAt(d, 'core', [0, 0.4, 0.27], 'eye', 0)),
    tidecaller: spec(buildTidecaller(), animateTidecaller),
    maelstrom: spec(buildMaelstrom(), animateMaelstrom),
  };
}
