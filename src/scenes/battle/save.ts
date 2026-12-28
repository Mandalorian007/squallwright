/**
 * Save and resume: the battle's first state (a saved run resumed, a run's battle, a daily, a
 * situation or a fresh run), the state a restart from the result panel begins from, and the
 * title's Continue label (savedRunLabel). The controller saves after every action (C8).
 */

import { type ContentPack, setupForMap } from '../../content';
import { resume } from '../../game/controller';
import { battleState } from '../../game/controller/replay';
import { savedRun } from '../../game/mobile';
import { setupOf } from '../../rules/situations/fixtures';
import type { GameState } from '../../rules/types';
import { contentAndRules, DEPS } from '../battle-deps';
import { continuePlan, firstRunBattle, sceneFor } from '../flow';
import type { BattleCore } from './core';

/**
 * For the title's Continue: the saved run's place ("The Reedwater, battle 2 of 3"), "" for a
 * save with nothing to name (a plain "Continue"), or null when nothing is saved.
 */
export function savedRunLabel(): string | null {
  const save = DEPS.openSave();
  if (!save) return null;
  // D-018: a discarded slot holds { state: null }; savedRun reads that as no run.
  const saved = savedRun(save);
  if (!saved) return null;
  // cont34: the same plan Continue opens (main.ts resumeRun), so the two never disagree.
  const plan = continuePlan(contentAndRules().content as ContentPack, resume(save));
  if (!plan) return null;
  return plan.label ?? saved.label ?? '';
}

export function mountSave(scene: BattleCore): void {
  scene.freshState = freshState;
  scene.initialState = initialState;
  scene.restartState = restartState;

  function freshState(): GameState {
    if (scene.daily) return battleState(scene.rules, scene.daily.battle);
    if (scene.situation) {
      const line =
        scene.situation.lines.find((l) => l.rating === 'best') ?? scene.situation.lines[0]!;
      const setup = setupOf(scene.situation, line);
      // Dev only (vfx7 shots): `?upgrades=glacier,splinter` swaps the line's upgrades, so each
      // upgrade's look can be filmed on a fixed board.
      if (import.meta.env.DEV) {
        const up = new URLSearchParams(location.search).get('upgrades');
        if (up !== null) setup.upgrades = up.split(',').filter(Boolean) as typeof setup.upgrades;
        // `?frozen=B2` starts those units frozen (a shatter to film in one action).
        const fz = new URLSearchParams(location.search).get('frozen')?.split(',') ?? [];
        for (const u of setup.start?.units ?? []) if (fz.includes(u.id)) u.frozen = true;
        // fx11 (kit shots): `?rows=ggcgg.ggggg...` swaps the map's rows, `?units=id:def:x:y[:hp],..`
        // its units, so each kit11 moment (a hurl into the wall, a lance's wake) films on a set board.
        const q = new URLSearchParams(location.search);
        const rows = q.get('rows');
        if (rows) setup.map = { ...setup.map, rows: rows.split('.') };
        const us = q.get('units');
        if (us && setup.start)
          setup.start.units = us.split(',').map((t) => {
            const [id, def, x, y, hp] = t.split(':');
            return {
              id: id!,
              def: def!,
              x: Number(x),
              y: Number(y),
              ...(hp ? { hp: Number(hp) } : {}),
            };
          });
      }
      return { version: 1, run: null, battle: scene.rules.newBattle(setup) };
    }
    // Dev only (battles13 shots): `?map=sea-wall` opens that map as a lone battle, auto-deployed.
    if (import.meta.env.DEV) {
      const id = new URLSearchParams(location.search).get('map');
      const pack = scene.content as ContentPack;
      if (id && pack.maps?.[id]) {
        const setup = setupForMap(pack, id, { seed: scene.seedText });
        return { version: 1, run: null, battle: scene.rules.newBattle(setup) };
      }
    }
    return firstRunBattle(scene.rules, scene.seedText);
  }

  function initialState(): GameState {
    if (scene.opts.start) return scene.opts.start;
    if (scene.daily) return freshState();
    const saved = scene.opts.fresh || !scene.save ? null : resume(scene.save);
    const b = saved?.battle;
    // Only a battle still being fought resumes here; the run's screens belong to the run scene.
    if (!saved || !b || b.phase === 'won' || b.phase === 'lost') return freshState();
    if (sceneFor(saved) !== 'battle') return freshState();
    return saved;
  }

  function restartState(): GameState {
    if (scene.situation || scene.state().battle?.mapId === scene.startState.battle?.mapId)
      return structuredClone(scene.startState);
    return freshState();
  }
}
