/**
 * The C11 `FxLayer` object the battle calls: `sync`, `play` (per-group bookkeeping, attack
 * leads), `update` (cue clock, hit-stop), `render` (lights: sky flash, gloom, bolt, arc, boss
 * and Engine glows; then the three batches), `dispose`, and the dev `debug` hooks.
 */
import type { Frame } from '@thunderclap-engine/engine/render';
import type { FxLayer } from '../../game/view';
import { impact } from '../../render/impact';
import type { GameEvent, GameState } from '../../rules/types';
import { C } from '../color';
import { attackLead, blowContact, isLightning } from '../contact';
import { groupDuration, hurlSteps, pushStep } from '../durations';
import { SEA_Y } from '../space';
import { WARM_FRAMES } from './consts';
import type { FxCore } from './core';
import type { FxDebug } from './types';

/** feel27: the storm-break's light: seconds to come up, and how far the island's gloom lifts. */
const DAWN_S = 0.9;
const DAWN_LIFT = 0.9;
const dawnEase = (k: number): number => k * k * (3 - 2 * k);

export function mountLayer(fx: FxCore): FxLayer & { debug: FxDebug; warm(): void } {
  const {
    addLight,
    arcs,
    at,
    bolts,
    bossL,
    bumpFx,
    crackle,
    cube,
    cues,
    dragged,
    fellNow,
    glow,
    marks,
    mix,
    offMotion,
    overlays,
    particles,
    pulses,
    pushDir,
    pushFx,
    pushSteps,
    rescale,
    shatterLand,
    shatteredNow,
    sheen,
    sky,
    soft,
    space,
    storm,
    warmBatch,
  } = fx;

  const layer: FxLayer & { debug: FxDebug; warm(): void } = {
    /** Draw the warm-up instances again for a few frames (a new device, a scene re-entry). */
    warm() {
      fx.warmFrames = WARM_FRAMES;
    },

    sync(state: GameState) {
      const b = state.battle;
      cues.length = 0;
      marks.clear();
      pulses.clear();
      fx.lastCast = null;
      fx.dimLeft = 0;
      fx.chainFrom = new Map();
      dragged.clear();
      pushDir.clear();
      fx.units = new Map();
      fx.clearing = 0;
      // feel27: a won shore stays sunlit while its state stands (a skip lands here too).
      const r = b?.result;
      fx.dawn =
        r?.outcome === 'won' && (r.reason === 'shoreCleared' || r.reason === 'survived') ? 1 : 0;
      if (fx.dawn === 0) fx.dawnK = 0;
      if (!b) {
        storm.setCard(null);
        storm.snap();
        return;
      }
      fx.indexUnits(b);
      if (space.sync(b)) storm.rebuildOcclusion(space);
      overlays.sync(b);
      storm.setCard(b.almanac.current);
      storm.snap();
      if (fx.dawn > 0) storm.breakStorm();
      const boss = b.units.find((u) => u.size === 2 && u.phase === 2);
      storm.engine = boss ? 2 : 1;
    },

    play(events: readonly GameEvent[], state: GameState): number {
      const b = state.battle;
      fx.indexUnits(b);
      fx.shatterAt = null;
      const cast = fx.lastCast;
      fx.lastCast = null;
      fx.hurlNow = cast?.ability === 'gust';
      fx.lanceNow = cast?.ability === 'rime';
      if (cast && !events.some((e) => e.type === 'cast')) fx.castImpact(cast, events, b);
      shatteredNow.clear();
      fellNow.clear();
      shatterLand.clear();
      // pushDir lives across this dispatch's groups (a push and its fall are often two beats);
      // sync clears it. pushSteps is this group's: a fall in a later group waits for none.
      pushSteps.clear();
      pushFx.clear();
      bumpFx.clear();
      for (const e of events) {
        if (e.type === 'thaw' && e.cause === 'shatter') shatteredNow.add(e.unit);
        else if (e.type === 'damage' && e.mods.includes('shatter')) {
          shatteredNow.add(e.unit);
          // sync10: the ice breaks at the blow's contact (fx/contact), a frame after a stroke.
          const c = e.source === 'attack' ? 0 : blowContact(e, events);
          shatterLand.set(e.unit, c > 0 && isLightning(e.source) ? c + 0.02 : c);
        } else if (e.type === 'fall') fellNow.add(e.unit);
        else if (e.type === 'push') {
          pushDir.set(e.unit, e.dir);
          const t = pushSteps.get(e.unit);
          pushSteps.set(
            e.unit,
            (t ?? 0) + pushStep(e.cause, t === undefined, hurlSteps(events, e.unit)),
          );
        }
      }
      // A melee attacker winds up first, a spitter's glob flies (fx/contact `attackLead`): the
      // blow's fx wait for it.
      let lead = 0;
      let freezes = 0;
      for (const e of events) {
        const order = freezes;
        if (lead > 0) at(lead, () => fx.playOne(e, b, events, order));
        else fx.playOne(e, b, events, order);
        if (e.type === 'freeze') freezes++;
        if (e.type === 'attack') lead = attackLead(e.intent);
      }
      if (events.some((e) => e.type === 'bossPhase')) storm.engine = 2;
      return groupDuration(events);
    },

    update(dt: number) {
      // impact7: a hit-stop on the board freezes the effects with it (sparks, bolts, cues).
      // The sky's flash (and its WCAG governor) keeps wall time: a frozen full-screen wash is noise.
      sky.update(dt);
      dt = impact.held(dt);
      fx.clock += dt;
      let i = 0;
      while (i < cues.length) {
        const c = cues[i]!;
        if (c.at <= fx.clock) {
          cues[i] = cues[cues.length - 1]!;
          cues.length--;
          c.run();
          continue;
        }
        i++;
      }
      storm.update(dt);
      bolts.update(dt);
      arcs.update(dt);
      overlays.update(dt, crackle);
      particles.update(dt);
      marks.update(dt);
      pulses.update(dt);
      fx.dimLeft = Math.max(0, fx.dimLeft - dt);
      mix.update(dt);
      fx.clearing = Math.max(0, fx.clearing - dt / 3.5);
      // feel27: the light comes up over about a second (at once under reduced motion).
      if (fx.dawnK !== fx.dawn)
        fx.dawnK = fx.still ? fx.dawn : Math.min(fx.dawn, fx.dawnK + dt / DAWN_S);
    },

    render(frame: Frame) {
      // Lights: the board's, flashed by the sky, plus fx's charge lights.
      mix.flash = sky.value;
      mix.gloom =
        -0.6 * Math.sin(Math.min(1, fx.clearing) * Math.PI) -
        DAWN_LIFT * dawnEase(fx.dawnK) +
        // The wind-up's breath in: the sky dims ~15% and comes back with the strike.
        (fx.dimLeft > 0 ? 0.45 * Math.sin((1 - fx.dimLeft / fx.dimLen) * Math.PI * 0.5) : 0);
      mix.warm = dawnEase(fx.dawnK);
      mix.begin(frame.lights);
      const cr = C.charge[0];
      const cg = C.charge[1];
      const cb = C.charge[2];
      for (let i = 0; i < bolts.size; i++) {
        const g = bolts.glow(i);
        if (g > 0.01)
          mix.add(bolts.x(i), bolts.y(i) + 0.4, bolts.z(i), cr * 6 * g, cg * 6 * g, cb * 6 * g, 3);
      }
      const al = arcs.light;
      if (al.strength > 0.01) {
        const s = 3 * al.strength;
        mix.add(al.x, al.y + 0.2, al.z, cr * s, cg * s, cb * s, 3.2);
      }
      overlays.bossLight(bossL);
      if (bossL.strength > 0.01) {
        const s = 4 * bossL.strength;
        mix.add(bossL.x, bossL.y, bossL.z, cr * s, cg * s, cb * s, 4.5);
      }
      // The Engine far out at sea: a faint charge glow under the horizon (the far corner).
      const eg = storm.engineGlow();
      if (eg > 0.01 && overlays.bossPhase === 0) {
        const fx = -space.width / 2 - 2.5;
        const fz = -space.height / 2 - 2.5;
        mix.add(fx, SEA_Y + 0.4, fz, cr * eg, cg * eg, cb * eg, 7);
      }
      pulses.each(addLight);
      frame.lights = mix.lights;

      glow.begin();
      soft.begin();
      sheen.begin();
      overlays.render(glow, soft, sheen);
      arcs.render(glow);
      particles.render(glow, soft);
      marks.render(glow, soft, sheen);
      if (fx.warmFrames > 0) {
        fx.warmFrames--;
        warmBatch(glow);
        warmBatch(soft);
        warmBatch(sheen);
      }
      sheen.draw(frame);
      glow.draw(frame);
      soft.draw(frame);
    },

    dispose() {
      removeEventListener('resize', rescale);
      offMotion();
      cues.length = 0;
      storm.destroy();
      bolts.destroy();
      glow.destroy();
      soft.destroy();
      sheen.destroy();
      cube.destroy?.();
    },

    debug: {
      get scale() {
        return fx.scale;
      },
      forceScale(k: number | null) {
        fx.forced = k;
        rescale();
      },
      stats: () => ({
        marks: marks.count,
        particles: particles.count,
        arcs: arcs.count,
        glow: glow.count,
        soft: soft.count,
        sheen: sheen.count,
      }),
      flashes: () => sky.onsets,
    },
  };
  return layer;
}
