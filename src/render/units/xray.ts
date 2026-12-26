/**
 * The x-ray: a flat, matte silhouette of a unit drawn only where something nearer the camera
 * hides it (a house, a hill, another unit, the bank in front of a flooded tile). Critic2 C10.
 *
 * ```ts
 * const xray = createXray(renderer, kinds);        // once; merges each kind's model
 * xray.begin();                                    // every frame
 * xray.add(kind, joints, box);                     // a unit: posed joints and its box
 * frame.drawable(xray);                            // drawn after the opaque scene
 * ```
 *
 * How it knows a unit is hidden, with no CPU test and no stencil: every x-ray fragment takes the
 * depth of the point where its view ray leaves the unit's box toward the camera (the box is the
 * unit's tile column, `half` wide and `y0..y1` tall), and the pipeline's depth test is `greater`.
 * A fragment so passes only where the depth buffer already holds something nearer than the
 * unit's own box: the unit itself, standing in the open, never passes. Depth is tested and never
 * written, so nothing later is disturbed.
 *
 * The look: the model's silhouette in the outline colour through a half-tone screen (so the
 * occluder still shows), ringed by a solid 2 px rim in the unit's identity colour (a wright's
 * own colour, bone for the Drowned). Unlit and written with no emissive (it also clears the
 * emissive under it), so it cannot glow or bloom.
 *
 * The rim is the model grown outward in screen space, kept off the fill with the colour target's
 * alpha as a scratch mask, in four stages: prime (grown hull, alpha 1), fill (alpha 0), rim
 * (grown hull, weighed by the target's alpha) and seal (alpha back to 1, the scene's clear value).
 *
 * Cost: one storage buffer upload a frame (the posed joints, which the units already have), four
 * draws per kind on the board, and almost no fragments, since the depth test rejects them all
 * unless a unit is hidden. Nothing allocates per frame.
 */

import {
  createShaderModule,
  type Drawable,
  type Frame,
  type Renderer,
  WGSL_GLOBALS,
} from '@thunderclap-engine/engine/render';
import { AFFINE_FLOATS } from './affine';
import { lin4, UNIT_HEX } from './colors';
import type { KindSpec, ModelKind } from './kinds';
import { MODEL_KINDS } from './kinds';

/** Most joints a kind may have (the instance stride is fixed). */
export const XRAY_MAX_JOINTS = 12;
/** vec4s per instance: the box, the colour, then three rows per joint. */
const HEAD = 2;
const STRIDE = HEAD + XRAY_MAX_JOINTS * 3;
export const XRAY_INSTANCE_FLOATS = STRIDE * 4;
/** Floats per x-ray vertex: model x, y, z and the joint it rides. */
export const XRAY_VERTEX_FLOATS = 4;
/** How far the rim grows past the model, in CSS px. */
const RIM_PX = 2;
/**
 * How far the Drowned's keyline grows past the model, in CSS px (readable1). units14: every
 * unit in the open is inked (`HERO_EDGE_PX`) and its side's colour shows outside the ink, so the
 * Drowned's lilac shows 1.5 px past their ink the way a wright's colour shows past hers.
 */
// legible18: 4.5 px (was 4): a dark Drowned's light rim must carry its whole silhouette.
const KEYLINE_PX = 4.5;
/** How far a boss's keyline grows past the model, in CSS px (boss5): bold enough to name it. */
export const BOSSLINE_PX = 5;
/**
 * hero10 (critic9 P1: Wren vanished on a gold tile, Osric among the beetles): a wright is inked,
 * a dark outline-colour keyline hugging her model out to `HERO_EDGE_PX`, then a halo in her
 * identity colour out to `HERO_RIM_PX`. The ink separates her from any tile tint (her own gold
 * included); the halo names her on the dark board.
 */
// legible18 (panel 17: units sank into the board): a bolder ink line on every unit.
export const HERO_EDGE_PX = 3;
export const HERO_RIM_PX = 5;
/** The ink line inside a wright's colour halo: the outline colour (hero10). */
export const HERO_EDGE_HEX = UNIT_HEX.outline;

/**
 * Which pass this is. `xray`: units hidden behind something, as above. `keyline` (readable1):
 * the same rim around a Drowned standing in the open, so a dark shell on dark water still has
 * an edge. Its depth test is `less` (nothing nearer than the unit's box), its fill draws no
 * colour (it only cuts the mask), and its tone is a dim bone: a matte line, never a light.
 * `boss` (boss5, critic4 #17): the keyline for a boss, twice as wide and in the boss violet
 * (`BOSSLINE_HEX`), so the one unit that matters most reads at a glance. Still matte.
 * `hero` then `heroEdge` (hero10): a wright in the open, her colour halo (`HERO_RIM_PX`) and a
 * dark ink line inside it (`HERO_EDGE_PX`); drawn in that order, the ink lies over the halo's
 * inner part. Same depth test and blends as `keyline`.
 */
export type XrayMode = 'xray' | 'keyline' | 'boss' | 'hero' | 'heroEdge';

/**
 * The keyline's tone: the enemy rim (board8: the dim bone edge vanished on the wet green, the
 * Drowned read as dark brown blobs). units14: a light lilac, the Drowned's own violet family
 * (the boss violet is its bold form), clear of the threat orange, the move cyan, the hero
 * colours (the old pale teal sat next to Osric's) and the target gold. Matte, never a glow.
 */
export const KEYLINE_HEX = '#c9a8ff';
/** The boss keyline's tone: the boss violet (`UNIT_HEX.boss`), shared with its ground ring. */
export const BOSSLINE_HEX = UNIT_HEX.boss;

export const XRAY_WGSL = xrayWgsl(RIM_PX);

export function xrayWgsl(rimPx: number): string {
  return /* wgsl */ `
${WGSL_GLOBALS}
@group(1) @binding(0) var<storage, read> inst: array<vec4f>;

struct VSOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) @interpolate(flat) box: vec4f,
  @location(2) @interpolate(flat) tone: vec4f,
};
struct FragOut {
  @location(0) color: vec4f,
  @location(1) emissive: vec4f,
  @builtin(frag_depth) depth: f32,
};

fn place(pos: vec4f, ii: u32, grow: f32) -> VSOut {
  let b = ii * ${STRIDE}u;
  let j = b + ${HEAD}u + u32(pos.w) * 3u;
  let p = vec4f(pos.xyz, 1.0);
  let w = vec3f(dot(inst[j], p), dot(inst[j + 1u], p), dot(inst[j + 2u], p));
  let box = inst[b];
  let tone = inst[b + 1u];
  var clip = camera.view_proj * vec4f(w, 1.0);
  if (grow > 0.0) {
    // Grow away from the unit's upright axis, on screen: watertight, whatever the normals.
    let ay = clamp(w.y, box.y - tone.w * 0.55, box.y + tone.w * 0.55);
    let axis = camera.view_proj * vec4f(box.x, ay, box.z, 1.0);
    let size = globals.targetSize;
    let d = (clip.xy / clip.w - axis.xy / axis.w) * size;
    let px = grow * size.x / max(globals.logicalSize.x, 1.0);
    clip = vec4f(clip.xy + d / max(length(d), 1e-3) * px * 2.0 / size * clip.w, clip.zw);
  }
  var o: VSOut;
  o.clip = clip;
  o.world = w;
  o.box = box;
  o.tone = tone;
  return o;
}

@vertex fn vs_rim(@location(0) pos: vec4f, @builtin(instance_index) ii: u32) -> VSOut {
  return place(pos, ii, ${rimPx});
}
@vertex fn vs_fill(@location(0) pos: vec4f, @builtin(instance_index) ii: u32) -> VSOut {
  return place(pos, ii, 0.0);
}

// The depth of the point where this fragment's view ray leaves the unit's box toward the
// camera (the camera is orthographic, so every ray runs along its z axis). -1: the ray misses.
fn box_depth(in: VSOut) -> f32 {
  let v = normalize(vec3f(camera.view[0].z, camera.view[1].z, camera.view[2].z));
  let half = vec3f(in.box.w, in.tone.w, in.box.w);
  let a = (in.box.xyz - half - in.world) / v;
  let c = (in.box.xyz + half - in.world) / v;
  let lo = min(a, c);
  let hi = max(a, c);
  let near = max(max(lo.x, lo.y), lo.z);
  let far = min(min(hi.x, hi.y), hi.z);
  // A miss, or a part that sticks out of the box toward the camera (it has nothing to show
  // through but the unit itself).
  if (near > far || far < 0.0) { return -1.0; }
  let q = camera.view_proj * vec4f(in.world + v * far, 1.0);
  return clamp(q.z / q.w, 0.0, 1.0);
}

// A half-tone screen in device px (coarser on a dense screen), shared by the rim and the fill.
fn screened(clip: vec4f) -> bool {
  let cell = max(1.0, floor(globals.targetSize.x / max(globals.logicalSize.x, 1.0) / 1.5));
  let p = vec2u(clip.xy / cell);
  return ((p.x + p.y) & 1u) == 1u;
}

fn shade(in: VSOut, rgb: vec3f, a: f32) -> FragOut {
  let depth = box_depth(in);
  if (depth < 0.0) { discard; }
  var o: FragOut;
  o.color = vec4f(rgb, a);
  o.emissive = vec4f(0.0, 0.0, 0.0, a);
  o.depth = depth;
  return o;
}

// The fill: the outline colour through the screen. Its blend also zeroes the colour target's
// alpha over the whole silhouette, holes included, which is the mask the rim reads.
@fragment fn fs_fill(in: VSOut) -> FragOut {
  let a = select(1.0, 0.0, screened(in.clip));
  return shade(in, mix(vec3f(${lin4(UNIT_HEX.outline).slice(0, 3).join(', ')}), in.tone.rgb, 0.35), a);
}
// The rim: solid, and kept off the fill by the mask (its blend weighs it by the target's alpha).
@fragment fn fs_rim(in: VSOut) -> FragOut {
  return shade(in, in.tone.rgb, 1.0);
}
// The seal: puts the target's alpha back to 1 over everything the fill and the rim touched.
@fragment fn fs_seal(in: VSOut) -> FragOut {
  return shade(in, vec3f(0.0), 1.0);
}
`;
}

type Stage = 'prime' | 'fill' | 'rim' | 'seal';
const STAGES: readonly Stage[] = ['prime', 'fill', 'rim', 'seal'];
const KEEP: GPUBlendComponent = { srcFactor: 'zero', dstFactor: 'one', operation: 'add' };
const OVER: GPUBlendComponent = {
  srcFactor: 'src-alpha',
  dstFactor: 'one-minus-src-alpha',
  operation: 'add',
};
/** Per stage: the blend of the colour target, then of the emissive target (null: not written). */
const BLENDS: Record<Stage, readonly [GPUBlendState, GPUBlendState | null]> = {
  prime: [{ color: KEEP, alpha: { srcFactor: 'one', dstFactor: 'zero', operation: 'add' } }, null],
  fill: [
    { color: OVER, alpha: { srcFactor: 'zero', dstFactor: 'zero', operation: 'add' } },
    { color: OVER, alpha: KEEP },
  ],
  rim: [
    {
      color: { srcFactor: 'dst-alpha', dstFactor: 'one-minus-dst-alpha', operation: 'add' },
      alpha: KEEP,
    },
    null,
  ],
  seal: [{ color: KEEP, alpha: { srcFactor: 'one', dstFactor: 'zero', operation: 'add' } }, null],
};

/** The keyline's fill only cuts the mask: colour and emissive are left as the scene drew them. */
const KEYLINE_FILL: readonly [GPUBlendState, GPUBlendState | null] = [
  { color: KEEP, alpha: { srcFactor: 'zero', dstFactor: 'zero', operation: 'add' } },
  null,
];

/** The scene pass's targets for one stage: colour and emissive as `BLENDS`, aux left alone. */
function stageTargets(
  renderer: Renderer,
  aux: number,
  stage: Stage,
  mode: XrayMode,
): GPUColorTargetState[] {
  const [color, emissive] = mode !== 'xray' && stage === 'fill' ? KEYLINE_FILL : BLENDS[stage];
  return renderer.sceneTargets(undefined, aux).map((t, i) => {
    if (i === 0) return { format: t.format, blend: color };
    if (i === 1)
      return { format: t.format, blend: emissive ?? undefined, writeMask: emissive ? 0xf : 0 };
    return t;
  });
}

/** One kind's slice of the merged x-ray geometry. */
export interface XrayRange {
  firstIndex: number;
  indexCount: number;
  baseVertex: number;
}

export interface XrayGeometry {
  /** `XRAY_VERTEX_FLOATS` per vertex. */
  vertices: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
  ranges: Record<ModelKind, XrayRange>;
}

/** Merge every kind's groups into one position + joint buffer (build time, pure). */
export function buildXrayGeometry(kinds: Record<ModelKind, KindSpec>): XrayGeometry {
  let nv = 0;
  let ni = 0;
  for (const kind of MODEL_KINDS) {
    const def = kinds[kind].def;
    if (def.joints.length > XRAY_MAX_JOINTS) {
      throw new Error(`xray: ${kind} has ${def.joints.length} joints, over ${XRAY_MAX_JOINTS}`);
    }
    for (const g of def.groups) {
      nv += g.geometry.vertices.length / g.geometry.layout.floats;
      ni += g.geometry.indices.length;
    }
  }
  const vertices = new Float32Array(nv * XRAY_VERTEX_FLOATS);
  const indices = new Uint32Array(ni);
  const ranges = {} as Record<ModelKind, XrayRange>;
  let v = 0;
  let i = 0;
  for (const kind of MODEL_KINDS) {
    const baseVertex = v;
    const firstIndex = i;
    for (const g of kinds[kind].def.groups) {
      const src = g.geometry.vertices;
      const floats = g.geometry.layout.floats;
      const local = v - baseVertex;
      for (let s = 0; s < src.length; s += floats, v++) {
        const o = v * XRAY_VERTEX_FLOATS;
        vertices[o] = src[s]!;
        vertices[o + 1] = src[s + 1]!;
        vertices[o + 2] = src[s + 2]!;
        vertices[o + 3] = g.joint;
      }
      const idx = g.geometry.indices;
      for (let k = 0; k < idx.length; k++) indices[i++] = idx[k]! + local;
    }
    ranges[kind] = { firstIndex, indexCount: i - firstIndex, baseVertex };
  }
  return { vertices, indices, ranges };
}

/** The identity colour of a kind's rim, linear RGB: a wright's own colour, the enemy lilac for the rest. */
export function xrayTone(kind: ModelKind): readonly [number, number, number] {
  const hex =
    kind === 'wren'
      ? UNIT_HEX.idWren
      : kind === 'osric'
        ? UNIT_HEX.idOsric
        : kind === 'hesper'
          ? UNIT_HEX.idHesper
          : KEYLINE_HEX;
  const c = lin4(hex);
  return [c[0], c[1], c[2]];
}

/** The keyline's tone, linear RGB (the boss violet for a boss keyline). */
export function keylineTone(
  mode: 'keyline' | 'boss' | 'heroEdge' = 'keyline',
): readonly [number, number, number] {
  const c = lin4(
    mode === 'boss' ? BOSSLINE_HEX : mode === 'heroEdge' ? HERO_EDGE_HEX : KEYLINE_HEX,
  );
  return [c[0], c[1], c[2]];
}

/** How far each mode's line grows past the model, CSS px. */
export function linePx(mode: XrayMode): number {
  switch (mode) {
    case 'keyline':
      return KEYLINE_PX;
    case 'boss':
      return BOSSLINE_PX;
    case 'hero':
      return HERO_RIM_PX;
    case 'heroEdge':
      return HERO_EDGE_PX;
    default:
      return RIM_PX;
  }
}

export interface Xray extends Drawable {
  /** Start a frame: forget last frame's units. */
  begin(): void;
  /**
   * A unit to x-ray this frame: its posed joint matrices (`joints`, 3×4 each) and its box as
   * five floats: the centre on the ground (x, z), the bottom and the top (y), then half the
   * width. The box comes in an array so that no number is boxed on the way in. `k` scales the
   * tone (hero10: a wright done for the turn wears a dimmer rim).
   */
  add(kind: ModelKind, joints: Float32Array, box: Float32Array, k?: number): void;
  /** Units added since `begin`. */
  readonly count: number;
  /** Draws issued by the last `draw`. */
  readonly draws: number;
  destroy(): void;
}

export function createXray(
  renderer: Renderer,
  kinds: Record<ModelKind, KindSpec>,
  capacity: number,
  mode: XrayMode = 'xray',
): Xray {
  const device = renderer.device;
  const geo = buildXrayGeometry(kinds);
  const vbuf = device.createBuffer({
    label: 'units-xray-vertices',
    size: geo.vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vbuf, 0, geo.vertices);
  const ibuf = device.createBuffer({
    label: 'units-xray-indices',
    size: geo.indices.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(ibuf, 0, geo.indices);

  // Instances: each kind owns `capacity` slots, so a kind's units are one contiguous run.
  const nk = MODEL_KINDS.length;
  const data = new Float32Array(nk * capacity * XRAY_INSTANCE_FLOATS);
  const sbuf = device.createBuffer({
    label: 'units-xray-instances',
    size: data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  const layout = device.createBindGroupLayout({
    label: 'units-xray',
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const group = device.createBindGroup({
    label: 'units-xray',
    layout,
    entries: [{ binding: 0, resource: { buffer: sbuf } }],
  });
  const module = createShaderModule(
    device,
    mode === 'xray' ? XRAY_WGSL : xrayWgsl(linePx(mode)),
    `units-${mode}`,
  );
  const pipelineLayout = device.createPipelineLayout({
    label: 'units-xray',
    bindGroupLayouts: [renderer.globalsLayout, layout],
  });

  const counts = new Int32Array(nk);
  const kindIndex = {} as Record<ModelKind, number>;
  const tones: (readonly [number, number, number])[] = [];
  const ranges: XrayRange[] = [];
  MODEL_KINDS.forEach((k, i) => {
    kindIndex[k] = i;
    tones.push(mode === 'xray' || mode === 'hero' ? xrayTone(k) : keylineTone(mode));
    ranges.push(geo.ranges[k]);
  });

  // Pipelines per (depth format, aux key): fill, rim, seal. Built on first use.
  const cache = new Map<GPUTextureFormat, (GPURenderPipeline[] | undefined)[]>();
  const pipelines = (format: GPUTextureFormat, aux: number): GPURenderPipeline[] => {
    let row = cache.get(format);
    if (!row) {
      row = [undefined, undefined, undefined, undefined];
      cache.set(format, row);
    }
    let pair = row[aux & 3];
    if (!pair) {
      const make = (stage: Stage) =>
        device.createRenderPipeline({
          label: `units-${mode}-${stage}:${format}:${aux}`,
          layout: pipelineLayout,
          vertex: {
            module,
            entryPoint: stage === 'fill' ? 'vs_fill' : 'vs_rim',
            buffers: [
              {
                arrayStride: XRAY_VERTEX_FLOATS * 4,
                attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }],
              },
            ],
          },
          fragment: {
            module,
            entryPoint: stage === 'prime' ? 'fs_seal' : `fs_${stage}`,
            targets: stageTargets(renderer, aux, stage, mode),
          },
          primitive: { topology: 'triangle-list', cullMode: 'none' },
          // Behind something nearer than the unit's own box: tested, never written.
          // The keyline: nothing nearer than the unit's box, so it stands in the open.
          depthStencil: {
            format,
            depthWriteEnabled: false,
            depthCompare: mode === 'xray' ? 'greater' : 'less',
          },
        });
      pair = STAGES.map(make);
      row[aux & 3] = pair;
    }
    return pair;
  };

  let total = 0;
  let dirty = false;
  let draws = 0;

  const api: Xray = {
    get count() {
      return total;
    },
    get draws() {
      return draws;
    },

    begin() {
      counts.fill(0);
      total = 0;
      dirty = false;
    },

    add(kind, joints, box, k = 1) {
      const ki = kindIndex[kind];
      const n = counts[ki]!;
      if (n >= capacity) return;
      counts[ki] = n + 1;
      total++;
      dirty = true;
      const o = (ki * capacity + n) * XRAY_INSTANCE_FLOATS;
      const tone = tones[ki]!;
      data[o] = box[0]!;
      data[o + 1] = (box[2]! + box[3]!) * 0.5;
      data[o + 2] = box[1]!;
      data[o + 3] = box[4]!;
      data[o + 4] = tone[0] * k;
      data[o + 5] = tone[1] * k;
      data[o + 6] = tone[2] * k;
      data[o + 7] = (box[3]! - box[2]!) * 0.5;
      const len = Math.min(joints.length, XRAY_MAX_JOINTS * AFFINE_FLOATS);
      const at = o + HEAD * 4;
      for (let k = 0; k < len; k++) data[at + k] = joints[k]!;
    },

    prepare() {
      if (!dirty) return;
      dirty = false;
      // One upload per kind on the board (its used run only).
      for (let ki = 0; ki < nk; ki++) {
        const n = counts[ki]!;
        if (n === 0) continue;
        const o = ki * capacity * XRAY_INSTANCE_FLOATS;
        device.queue.writeBuffer(sbuf, o * 4, data, o, n * XRAY_INSTANCE_FLOATS);
      }
    },

    draw(pass, frame: Frame) {
      draws = 0;
      const format = frame.depthFormat;
      if (total === 0 || !format) return;
      const pair = pipelines(format, frame.auxKey);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(0, vbuf);
      pass.setIndexBuffer(ibuf, 'uint32');
      for (let stage = 0; stage < STAGES.length; stage++) {
        pass.setPipeline(pair[stage]!);
        for (let ki = 0; ki < nk; ki++) {
          const n = counts[ki]!;
          if (n === 0) continue;
          const r = ranges[ki]!;
          pass.drawIndexed(r.indexCount, n, r.firstIndex, r.baseVertex, ki * capacity);
          draws++;
        }
      }
    },

    destroy() {
      vbuf.destroy();
      ibuf.destroy();
      sbuf.destroy();
      cache.clear();
    },
  };
  return api;
}
