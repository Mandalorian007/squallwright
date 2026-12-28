/**
 * Acting and playback: dispatch (the one way an action reaches the controller), the event queue's
 * settle, the Drowned turn's pace (hold to fast-forward), the bot's turn, the per-frame update and
 * render, and the probe's history, beats and latency marks.
 */

import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { createRng } from '../../rules/rng';
import type { Action, GameEvent, GameState } from '../../rules/types';
import { DEPS } from '../battle-deps';
import { findLegal, NO_SELECTION, settle, unitById } from '../battle-model';
import { eventMismatches } from '../event-shadow';
import type { BattleCore } from './core';

/**
 * The Drowned turn plays a little brisker than the player's own actions. pace7 (feel7 E1): 1.4 →
 * 1.5, with the one-strip banner, the shorter ribbon and house beats, a typical turn is ≤ 1.8 s
 * at 1× (was 2.7-4.3 s on Reedwater battle 1; docs/archive/workstreams/pace7.md has the timings).
 */
export const DROWNED_PACE = 1.5;
/** pace7 (feel7 E2): a finger held down anywhere during the Drowned turn plays it at this. */
export const HOLD_PACE = 2.5;
/** The Drowned turn's playback rate: the pace times the saved speed, or the hold's when faster. */
export function drownedPace(speed: 1 | 2, holding: boolean): number {
  const r = DROWNED_PACE * speed;
  return holding ? Math.max(r, DROWNED_PACE * HOLD_PACE) : r;
}

export function mountPlayback(scene: BattleCore): void {
  scene.mark = mark;
  scene.dispatch = dispatch;
  scene.onSettled = onSettled;
  scene.updateScene = updateScene;
  scene.renderScene = renderScene;

  /** Houses hit in the turn now playing (the HUD keeps the same count for its loss panel). */
  scene.turnHits = 0;
  let hitsTurn = -1;
  scene.fastPlayback = false;
  /** Pointers pressed down during the Drowned turn and not yet lifted (hold to fast-forward). */
  scene.held = new Set<number>();
  let botWait = 0;
  /** The bot's dice, per battle: a run's battle by its place in the run, so a seed replays. */
  scene.botRng = createRng(`bot:${scene.seedText}`);
  scene.history = [];
  /** The last dispatch's beats (probe `beats()`). */
  scene.beatLog = [];
  scene.mismatches = [];
  scene.latency = { handler: [] as number[], frame: [] as number[], interval: [] as number[] };
  let pendingFrameMark: number | null = null;
  let lastRenderAt = 0;
  let playSeconds = 0;
  /** Unpaused seconds since the battle began on this page (Stormwatch's `play_seconds`). */
  scene.liveSeconds = 0;
  /** The Drowned-act playback speed: the HUD saves it; read once at battle start (D-021). */
  scene.drownedSpeed = 1;
  /** The last dispatch's events, handed to the tutorial once they have played. */
  let lastEvents: GameEvent[] = [];
  scene.settledEvents = [];

  function mark(t0: number) {
    scene.latency.handler.push(scene.now() - t0);
    if (scene.latency.handler.length > 50) scene.latency.handler.shift();
    pendingFrameMark = t0;
  }

  // ---- acting ----------------------------------------------------------------------------------

  function dispatch(action: Action): GameEvent[] {
    const ok = findLegal(scene.legal(), action);
    if (!ok) throw new RangeError(`not a legal action: ${JSON.stringify(action)}`);
    const before = scene.controller.state;
    // refine4 #2: taking the hinted move keeps the plan, so step 2 follows it; anything else drops it.
    const hinted = scene.hintShown?.action;
    scene.hintAfter =
      hinted?.type === 'move' &&
      scene.hintShown?.follow &&
      ok.type === 'move' &&
      ok.unit === hinted.unit &&
      ok.x === hinted.x &&
      ok.y === hinted.y
        ? scene.hintShown
        : null;
    scene.hintStepTwo = scene.hintAfter !== null;
    scene.hintShown = null;
    scene.hintHero = null;
    scene.disarm();
    scene.clearHint();
    scene.showPreview(null);
    scene.render.hover(null);
    scene.render.select(null);
    // polish14: the peek chips ("Kills") go with the pick they described: a stale one stayed up
    // through the Drowned's turn after End turn.
    scene.peekChips?.set(null, []);
    // story17: the forecast is cached for this state already (End turn shows it), so this is free.
    const doom =
      ok.type === 'ability' && before.battle?.phase === 'player'
        ? scene.houseDoom(scene.controller.forecast())
        : 0;
    const events = scene.controller.dispatch(ok);
    const after = scene.controller.state;
    scene.barkFrom = { action: ok, before, doom };
    if (import.meta.env.DEV) {
      const bad = eventMismatches(before, events, after);
      if (bad.length) {
        scene.mismatches.push(...bad);
        console.error(`[sw:mismatch] ${ok.type}: ${bad.join('; ')}`);
      }
    }
    scene.fastPlayback = ok.type === 'endTurn';
    scene.ownPlay = ok.type !== 'endTurn' && ok.type !== 'confirmDeploy';
    scene.tapAfter = null;
    if (ok.type === 'endTurn') scene.render.setReady?.(null);
    playSeconds = 0;
    scene.history.push({ action: ok, events: events.length, seconds: 0 });
    scene.beatLog = [];
    lastEvents = events;
    scene.ui.heard?.(events);
    for (const e of events) {
      if (e.type === 'step' && e.turn !== hitsTurn) {
        hitsTurn = e.turn;
        scene.turnHits = 0;
      } else if (e.type === 'houseHit') scene.turnHits++;
    }
    scene.queue.push(events, after);
    return events;
  }

  function onSettled(s: GameState) {
    scene.fastPlayback = false;
    // Any later playback the battle did not dispatch (a weather pass, an intro) is not "own".
    scene.ownPlay = false;
    scene.held.clear();
    const h = scene.history[scene.history.length - 1];
    if (h) h.seconds = Math.round(playSeconds * 100) / 100;
    // The tutorial hears the dispatch's events now they have played (applySelection steps it).
    scene.settledEvents = lastEvents;
    lastEvents = [];
    scene.hearBark(s);
    scene.sel = settle(
      scene.legal(),
      scene.sel.unit && unitById(s, scene.sel.unit) ? { ...scene.sel, armed: null } : NO_SELECTION,
    );
    scene.applySelection(scene.sel, false);
    // A unit that is gone closes its card; anything else reads the new intent, health and tile.
    if (scene.inspected) scene.ui.inspect(scene.inspected, s);
    const b = s.battle;
    if (b && (b.phase === 'won' || b.phase === 'lost')) scene.battleOver(s);
    else {
      scene.noteWeather(s);
      scene.checkIntros(s);
    }
    scene.showForecast(s);
    scene.stepTwo();
    // camera17: a board tap held through the player's own playback lands now.
    const tap = scene.tapAfter;
    scene.tapAfter = null;
    if (tap && !scene.gameInputLocked() && s.battle?.phase === 'player') tap();
  }

  function updateScene(dt: number) {
    scene.gestures.tick(scene.now());
    if (scene.ctx.input.pressed('back')) scene.onBack();
    else if (
      scene.ctx.input.pressed('confirm') &&
      !scene.gameInputLocked() &&
      scene.sel.armed &&
      !scene.wouldDoNothing(scene.sel.armed)
    ) {
      scene.audio.cue('confirm');
      const a = scene.sel.armed;
      scene.sel = NO_SELECTION;
      dispatch(a);
    }
    if (!scene.paused) {
      scene.liveSeconds += dt;
      const step =
        dt * (scene.fastPlayback ? drownedPace(scene.drownedSpeed, scene.held.size > 0) : 1);
      if (scene.queue.busy) playSeconds += dt;
      scene.queue.update(step);
      for (const l of [scene.render, scene.fx, scene.ui, scene.audio]) l.update(dt);
      scene.edgeTick();
      scene.peekChips?.tick(scene.peekAt, scene.peekAvoid);
      if (scene.hintStepTwo) scene.stepTwo();
      else if (!scene.queue.busy) scene.warmHint();
      scene.tickWeatherRibbon(dt);
      const held = scene.resultHold;
      if (held && !scene.queue.busy) {
        held.left -= dt;
        if (held.left <= 0) {
          scene.resultHold = null;
          held.go();
        }
      }
      if (scene.winHold > 0 && !scene.queue.busy) {
        scene.winHold -= dt;
        if (scene.winHold <= 0 && scene.onward) scene.exit(scene.onward);
      }
      if (scene.opts.bot && !scene.queue.busy && !scene.ended) {
        botWait -= dt;
        if (botWait <= 0) {
          botWait = 0.15;
          const b = scene.state().battle;
          const a =
            b && (b.phase === 'player' || b.phase === 'deploy')
              ? DEPS.chooseBotAction(scene.rules, scene.state(), scene.botRng)
              : null;
          if (a) dispatch(a);
        }
      }
    } else {
      scene.render.update(0);
    }
  }

  function renderScene(frame: Frame, _camera: Camera, alpha: number) {
    scene.render.render(frame, alpha);
    scene.fx.render(frame, alpha);
    const t = scene.now();
    if (pendingFrameMark !== null) {
      scene.latency.frame.push(t - pendingFrameMark);
      scene.latency.interval.push(lastRenderAt > 0 ? t - lastRenderAt : 0);
      if (scene.latency.frame.length > 50) {
        scene.latency.frame.shift();
        scene.latency.interval.shift();
      }
      pendingFrameMark = null;
    }
    lastRenderAt = t;
  }
}
