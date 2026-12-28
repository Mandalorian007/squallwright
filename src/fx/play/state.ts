/**
 * The fx layer's setup and shared state: the drawables (storm, bolts, arcs, overlays, marks,
 * particles), the three instance batches and their pre-warm, the effect scale (budget.ts) and
 * reduced motion, the cue clock (`at`), the per-group bookkeeping `play` fills (pushes,
 * shatters, falls, bumps) and the world helpers (`wx`, `wz`, `floor`, `n`).
 */
import { box } from '@thunderclap-engine/engine/geom';
import { createStandardMaterial, type Renderer } from '@thunderclap-engine/engine/render';
import { motionScale, onReducedMotion } from '../../game/a11y';
import type { RenderLayer } from '../../game/view';
import type { Coord, Dir, Unit } from '../../rules/types';
import { Arcs } from '../arcs';
import { Bolts } from '../bolts';
import { effectScale, readView, scaled } from '../budget';
import { Batch } from '../draw';
import { Flash } from '../flash';
import { Jitter } from '../jitter';
import { LightMix } from '../lights';
import { Marks, Pulses } from '../marks';
import { Overlays } from '../overlays';
import { Particles } from '../particles';
import { type BoardHeights, BoardSpace } from '../space';
import { Storm } from '../storm';
import { WARM_FRAMES } from './consts';
import type { FxCore } from './core';
import { retainedCore } from './retained';
import type { Cue } from './types';

export function mountState(fx: FxCore, renderer: Renderer, render: RenderLayer): void {
  // C11 types `render.core` as the stack Scene; the drawables need the renderer's RenderCore.
  const core = retainedCore(renderer);
  const space = new BoardSpace(render as unknown as BoardHeights);
  fx.space = space;
  // One governor for every light transient (WCAG 2.3.1, flash.ts): the sky's wash (bolts, the
  // Engine, sheet lightning) and every local one (a Bolt's bloom, chain arcs, contact bursts).
  const sky = new Flash();
  fx.sky = sky;
  const storm = new Storm(core, renderer, sky);
  fx.storm = storm;
  const bolts = new Bolts(core, sky);
  fx.bolts = bolts;
  // Reduced motion: the flash at half strength, sheet lightning at 0.3 (a11y R2).
  const overlays = new Overlays(space);
  fx.overlays = overlays;
  const marks = new Marks();
  fx.marks = marks;
  const pulses = new Pulses();
  fx.pulses = pulses;
  /** Reduced motion (vfx7): no stars, swells, dims or racing streaks; paths and contacts stay. */
  fx.still = false;
  const motion = () => {
    sky.scale = motionScale(0.5);
    storm.sheetScale = motionScale(0.6);
    fx.still = motionScale(0) === 0;
    overlays.still = fx.still;
  };
  motion();
  const offMotion = onReducedMotion(motion);
  fx.offMotion = offMotion;
  // Arcs ask the same governor for their strength (a chain beat inside the gap burns held).
  const arcs = new Arcs(sky);
  fx.arcs = arcs;
  const mix = new LightMix();
  fx.mix = mix;
  const particles = new Particles(1200);
  fx.particles = particles;
  const spec = particles.spec;
  fx.spec = spec;
  const jit = new Jitter(1234);
  fx.jit = jit;

  const cube = renderer.createMesh({ ...box({ size: [1, 1, 1] }), label: 'fx-cube' });
  fx.cube = cube;
  const glowMat = createStandardMaterial(renderer, {
    label: 'fx-glow',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.9,
  });
  const softMat = createStandardMaterial(renderer, {
    label: 'fx-soft',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.95,
    alphaMode: 'blend',
  });
  const sheenMat = createStandardMaterial(renderer, {
    label: 'fx-sheen',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.18,
    metallic: 0.05,
    alphaMode: 'blend',
  });
  const glow = new Batch(renderer, cube, glowMat, 1400);
  fx.glow = glow;
  const soft = new Batch(renderer, cube, softMat, 1400);
  fx.soft = soft;
  const sheen = new Batch(renderer, cube, sheenMat, 600);
  fx.sheen = sheen;

  /**
   * Pre-warm (perf lane: 142–167 ms first-strike stalls). A pipeline is compiled at its first
   * draw, and fx's three batches are empty until the first effect, so the first bolt paid for
   * all three mid-play. For the first frames after load each batch draws one zero-size,
   * transparent instance: the pipelines compile behind the battle's load, and nothing shows.
   * The engine's own `Lightning` and `Weather` are warmed by the render core.
   */
  fx.warmFrames = WARM_FRAMES;
  const warmBatch = (b: Batch) => {
    const v = b.v;
    v.fill(0);
    b.box();
  };
  fx.warmBatch = warmBatch;

  fx.forced = null;
  fx.scale = 1;
  const rescale = () => {
    fx.scale = fx.forced ?? effectScale(readView());
    storm.setScale(fx.scale);
    overlays.scale = fx.scale;
  };
  fx.rescale = rescale;
  rescale();
  addEventListener('resize', rescale);

  fx.clock = 0;
  const cues: Cue[] = [];
  fx.cues = cues;
  const at = (delay: number, run: () => void) => cues.push({ at: fx.clock + delay, run });
  fx.at = at;
  /** Units the Anchor's chain is dragging (push cause 'drag'), so their bump rattles too. */
  const dragged = new Set<string>();
  fx.dragged = dragged;
  /** Where each unit is and what it is, from the last state seen. */
  fx.units = new Map<string, Unit>();
  /** The tile each chain last came from, by its end tile, for a Siphon's pull. */
  fx.chainFrom = new Map<number, Coord>();
  /** A "clearing" after Calm: the sun lifts for a moment. */
  fx.clearing = 0;
  fx.dawn = 0;
  fx.dawnK = 0;
  /** The hero's wind-up dims the sky a breath (feel7 B1): seconds left of it, and its length. */
  fx.dimLeft = 0;
  fx.dimLen = 1;
  /** The cast whose wind-up just played: the next beat is what it does (vfx7). */
  fx.lastCast = null;
  /** Where the last shatter burst this beat (Splinter's shards fly from there). */
  fx.shatterAt = null;
  const addLight = (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    rad: number,
  ) => mix.add(x, y, z, r, g, b, rad);
  fx.addLight = addLight;
  const bossL = { x: 0, y: 0, z: 0, strength: 0 };
  fx.bossL = bossL;
  /** death7, per group: units a shatter killed; each unit's last shove direction. */
  const shatteredNow = new Set<string>();
  fx.shatteredNow = shatteredNow;
  /** death7: units that fell this group; their death is the fall's far splash (`fall`). */
  const fellNow = new Set<string>();
  fx.fellNow = fellNow;
  const pushDir = new Map<string, Dir>();
  fx.pushDir = pushDir;
  /** This group's shoves: seconds of push slide per unit (the board's, for a fall's start). */
  const pushSteps = new Map<string, number>();
  fx.pushSteps = pushSteps;
  /** fx8: seconds of push slide played so far this group, per unit (each step waits its turn). */
  const pushFx = new Map<string, number>();
  fx.pushFx = pushFx;
  /** fx8: when each shattered unit's blow lands this group, seconds (its ice breaks then). */
  const shatterLand = new Map<string, number>();
  fx.shatterLand = shatterLand;
  /** sync10: when each bump of this group meets its wall, by the tiles it joins (x + y·64). */
  const bumpFx = new Map<number, number>();
  fx.bumpFx = bumpFx;
  /** fx11: this group is the effect of Gust's cast (a hurl) / Rime's (a lance). */
  fx.hurlNow = false;
  fx.lanceNow = false;
  // A squall mark's crackle is ambient: always held by the governor, never a flash of its own.
  const crackleOpts = { life: 0.14, ambient: true };
  const crackle = {
    arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, life: number) {
      crackleOpts.life = life;
      arcs.add(ax, ay, az, bx, by, bz, crackleOpts);
    },
  };
  fx.crackle = crackle;

  // ── world helpers ──────────────────────────────────────────────────────────────────────────
  const wx = (x: number) => space.wx(x);
  fx.wx = wx;
  const wz = (y: number) => space.wz(y);
  fx.wz = wz;
  const floor = (c: Coord) => space.floorY(c.x, c.y);
  fx.floor = floor;
  const n = (count: number, min = 1) => scaled(count, fx.scale, min);
  fx.n = n;
}
