/**
 * The battle scene (docs/workstreams/battle.md; C10, C11; D-012, D-014). It is the integrator:
 * it builds content, rules and the controller, the four view layers, and drives them.
 *
 *   input ─> resolveTap (battle-model) ─> controller.dispatch ─> event queue ─> layers ─> sync
 *
 * - Input is touch first (D-012): every act is two taps (the first previews, the second
 *   confirms); a mouse click acts at once because hovering already previewed. Drag pans, pinch
 *   zooms, hold sees through, tapping the sea zooms out. Gestures never count as taps
 *   (gestures.ts). Only actions from `controller.legal()` are ever dispatched.
 * - While events play, game input is locked; skip, pause, the camera and hold stay live.
 * - The run slot is saved after every action (C8), so a reload resumes exactly (D-014).
 * - Dev: every dispatch is checked against its events (event-shadow.ts) and a mismatch is a
 *   console error; `probe` is exposed as `window.__sw.battle` by main.ts.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { discard, resume, writeSave } from '../game/controller';
import type { SwCtx } from '../game/engine';
import { onBackground, onForeground, savedRun } from '../game/mobile';
import { PALETTE } from '../game/palette';
import type { AudioLayer, FxLayer, Pick, RenderLayer, UiIntent, UiLayer } from '../game/view';
import { createRng } from '../rules/rng';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { Action, GameEvent, GameState, Preview } from '../rules/types';
import { contentAndRules, DEPS, type RunSave } from './battle-deps';
import {
  actionUnder,
  type BoardCamera,
  type Controller,
  cameraOf,
  findLegal,
  highlightOf,
  NO_SELECTION,
  resolveTap,
  type Selection,
  selectionAfter,
  settle,
  type TapResult,
  targetsOf,
  unitById,
} from './battle-model';
import { EventQueue } from './event-queue';
import { eventMismatches } from './event-shadow';
import { GLASS_MAX, m1Place, newM1Battle, nextM1, progressLabel } from './flow';
import { bindGestures, Gestures, type PointerKind } from './gestures';

export interface BattleOptions {
  /** `?seed=`: the battle seed. */
  seed: number | null;
  /** `?situation=1..9`: a rules situation, played from its start (best line's setup). */
  situation: number | null;
  /** `?bot=1`: the controller's bot plays. */
  bot?: boolean;
  /** Ignore the save and begin M1 anew (the title's Start when a save exists). */
  fresh?: boolean;
  /** Start from this state (Continue to the next battle); otherwise resume the save, or begin M1. */
  start?: GameState;
  /** Leave the battle. `next` carries the next battle's state; `restart` the same battle anew. */
  onExit?(
    to:
      | { kind: 'title' }
      | { kind: 'next'; state: GameState }
      | { kind: 'restart'; state: GameState },
  ): void;
}

/** What the dev probe (`window.__sw.battle`) can see and do. Plain reads; dev only. */
export interface BattleProbe {
  state(): GameState;
  legal(): Action[];
  /** Dispatch through the scene exactly as input would; refuses an action not in legal(). */
  dispatch(action: Action): GameEvent[];
  busy(): boolean;
  paused(): boolean;
  selection(): Selection;
  /** Client (page) coordinates of a tile's centre, for taps in the tests. */
  screenOf(x: number, y: number): { x: number; y: number };
  skip(): void;
  /** Input-to-highlight timings, ms: in the handler, and to the next rendered frame. */
  latency(): { handler: number[]; frame: number[] };
  /** Every dispatch this scene made: the action, its event count, the playback length (s). */
  history(): { action: Action; events: number; seconds: number }[];
  mismatches(): string[];
  zoom(): number;
  speed(): number;
}

export interface BattleScene extends Scene<unknown, Frame, Camera> {
  readonly probe: BattleProbe;
}

/** The "Drowned act" playback speed, kept for the session (D-014: 2× in pause). */
let drownedSpeed = 1;
/**
 * The Drowned turn plays a little brisker than the player's own actions, to keep it inside
 * D-014's 2-4 s (measured with the real rules: 2.0-5.3 s at 1×, so about 1.5-3.8 s at this pace).
 */
const DROWNED_PACE = 1.4;

const STYLE = `
.sw-battle { position:absolute; inset:0; pointer-events:none; }
.sw-battle-panel { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; background:rgba(9,18,19,.72); pointer-events:auto; padding:max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); box-sizing:border-box; }
.sw-battle-panel h2 { margin:0; font:700 clamp(24px, 6vh, 40px)/1.1 'Big Shoulders Display', system-ui, sans-serif; color:${PALETTE.bone}; letter-spacing:.02em; text-align:center; }
.sw-battle-panel p { margin:0; color:${PALETTE.whitewash}; font:500 15px/1.3 system-ui, sans-serif; text-align:center; max-width:36em; }
.sw-battle-panel__row { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; }
.sw-battle-panel .sw-btn { min-height:44px; min-width:44px; }
`;

function ensureStyle(doc: Document) {
  if (doc.getElementById('sw-battle-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-battle-style';
  st.textContent = STYLE;
  doc.head.append(st);
}

export function createBattleScene(
  ctx: SwCtx,
  opts: BattleOptions = { seed: null, situation: null },
): BattleScene {
  const { content, rules } = contentAndRules();
  const doc = ctx.ui.layers.panels.ownerDocument;
  const canvas = ctx.surface.canvas as HTMLCanvasElement;
  const now = () => performance.now();

  // ---- what to play -------------------------------------------------------------------------
  const situation = opts.situation ? SITUATIONS.find((s) => s.id === opts.situation) : undefined;
  const seedText = opts.seed !== null ? `seed-${opts.seed}` : `m1-${Date.now().toString(36)}`;
  // Situations and bot battles are dev runs: they never touch the player's save.
  const save: RunSave | null = situation || opts.bot ? null : DEPS.openSave();

  function freshState(): GameState {
    if (situation) {
      const line = situation.lines.find((l) => l.rating === 'best') ?? situation.lines[0]!;
      return { version: 1, run: null, battle: rules.newBattle(setupOf(situation, line)) };
    }
    return newM1Battle(content, rules, 0, seedText);
  }

  function initialState(): GameState {
    if (opts.start) return opts.start;
    const saved = opts.fresh || !save ? null : resume(save);
    if (saved?.battle) return saved;
    return freshState();
  }

  // ---- built on enter --------------------------------------------------------------------------
  let controller!: Controller;
  let render!: RenderLayer;
  let fx!: FxLayer;
  let ui!: UiLayer;
  let audio!: AudioLayer;
  let camera: BoardCamera | null = null;
  let queue!: EventQueue;
  let startState!: GameState;
  const offs: (() => void)[] = [];

  let sel: Selection = NO_SELECTION;
  let endArmed = false;
  let rewindArmed = false;
  let paused = false;
  let ended = false;
  let panel: HTMLElement | null = null;
  let lastDevice: PointerKind = 'mouse';
  let armedAt: { px: number; py: number } | null = null;
  let fastPlayback = false;
  let botWait = 0;
  const botRng = createRng(`bot:${seedText}`);
  const history: { action: Action; events: number; seconds: number }[] = [];
  const mismatches: string[] = [];
  const latency = { handler: [] as number[], frame: [] as number[] };
  let pendingFrameMark: number | null = null;
  let playSeconds = 0;

  const state = () => controller.state;
  const legal = () => controller.legal();
  const gameInputLocked = () => queue.busy || paused || ended || !!opts.bot;

  // ---- feedback --------------------------------------------------------------------------------

  function showPreview(p: Preview | null) {
    render.showPreview(p);
    ui.showPreview(p);
  }

  /** Mirror the selection on the board and HUD; preview the armed action from the cache. */
  function applySelection(next: Selection, focus = true) {
    const was = sel.unit;
    sel = next;
    render.select(highlightOf(legal(), sel));
    ui.setSelection({ unit: sel.unit, ability: sel.ability });
    showPreview(
      sel.armed ? controller.preview(sel.armed) : endArmed ? controller.forecast() : null,
    );
    // The select zoom is for phones (D-012); a mouse player has the room, and a camera easing
    // under the pointer would move the next click.
    if (focus && camera && sel.unit && sel.unit !== was && lastDevice !== 'mouse') {
      const u = unitById(state(), sel.unit);
      if (u) camera.focus({ x: u.x, y: u.y }, 1.5);
    }
  }

  function disarm() {
    endArmed = false;
    rewindArmed = false;
  }

  function mark(t0: number) {
    latency.handler.push(now() - t0);
    if (latency.handler.length > 50) latency.handler.shift();
    pendingFrameMark = t0;
  }

  // ---- acting ----------------------------------------------------------------------------------

  function dispatch(action: Action): GameEvent[] {
    const ok = findLegal(legal(), action);
    if (!ok) throw new RangeError(`not a legal action: ${JSON.stringify(action)}`);
    const before = controller.state;
    disarm();
    showPreview(null);
    render.hover(null);
    render.select(null);
    const events = controller.dispatch(ok);
    const after = controller.state;
    if (import.meta.env.DEV) {
      const bad = eventMismatches(before, events, after);
      if (bad.length) {
        mismatches.push(...bad);
        console.error(`[sw:mismatch] ${ok.type}: ${bad.join('; ')}`);
      }
    }
    fastPlayback = ok.type === 'endTurn';
    playSeconds = 0;
    history.push({ action: ok, events: events.length, seconds: 0 });
    queue.push(events, after);
    return events;
  }

  function onSettled(s: GameState) {
    fastPlayback = false;
    const h = history[history.length - 1];
    if (h) h.seconds = Math.round(playSeconds * 100) / 100;
    sel = settle(
      legal(),
      sel.unit && unitById(s, sel.unit) ? { ...sel, armed: null } : NO_SELECTION,
    );
    applySelection(sel, false);
    const b = s.battle;
    if (b && (b.phase === 'won' || b.phase === 'lost')) showResult(s);
  }

  // ---- taps and gestures ----------------------------------------------------------------------

  function onTap(px: number, py: number, kind: PointerKind) {
    const t0 = now();
    lastDevice = kind;
    const pick = render.pick(px, py);
    if (gameInputLocked()) {
      if (queue.busy) audio.cue('invalid');
      return;
    }
    if (pick === null) camera?.focus(null);
    if (endArmed || rewindArmed) {
      disarm();
      showPreview(null);
    }
    // A second tap where the first one armed confirms it, even if the camera has eased under the
    // finger since (the select zoom) and the point now lands on the next tile.
    const again =
      kind !== 'mouse' &&
      sel.armed &&
      armedAt &&
      Math.hypot(px - armedAt.px, py - armedAt.py) <= 24;
    const r: TapResult = again
      ? { kind: 'dispatch', action: sel.armed!, sel: selectionAfter(sel.armed!) }
      : resolveTap(state(), legal(), sel, pick, kind === 'mouse' ? 'mouse' : 'touch');
    armedAt = r.kind === 'arm' ? { px, py } : null;
    switch (r.kind) {
      case 'select':
        ui.inspect(null, state());
        applySelection(settle(legal(), r.sel));
        audio.cue(r.cue);
        break;
      case 'arm':
        applySelection(r.sel);
        audio.cue('tap');
        break;
      case 'dispatch':
        audio.cue('confirm');
        sel = r.sel;
        dispatch(r.action);
        break;
      case 'inspect':
        ui.inspect(pick, state());
        audio.cue('tap');
        break;
      case 'none':
        ui.inspect(null, state());
        break;
    }
    mark(t0);
  }

  function onHover(p: { px: number; py: number } | null) {
    lastDevice = 'mouse';
    if (gameInputLocked()) return;
    const pick = p ? render.pick(p.px, p.py) : null;
    render.hover(pick ? { x: pick.x, y: pick.y } : null);
    if (sel.armed || endArmed) return;
    const a = actionUnder(legal(), sel, state(), pick);
    showPreview(a ? controller.preview(a) : null);
  }

  const gestures = new Gestures({
    tap: onTap,
    hover: onHover,
    holdStart(px, py) {
      const pick: Pick | null = render.pick(px, py);
      render.setSeeThrough(true);
      ui.inspect(pick, state());
    },
    holdEnd() {
      render.setSeeThrough(false);
      ui.inspect(null, state());
    },
    pan: (dx, dy) => camera?.panBy(dx, dy),
    zoom: (px, py, f) => camera?.zoomAt(px, py, f),
  });

  // ---- HUD intents -----------------------------------------------------------------------------

  function onIntent(i: UiIntent) {
    const t0 = now();
    if (i.kind === 'skip') return queue.skip();
    if (i.kind === 'pause') return openPause();
    if (gameInputLocked()) return;
    const L = legal();
    switch (i.kind) {
      case 'selectUnit':
        disarm();
        applySelection(settle(L, { unit: i.unit, ability: null, armed: null }));
        audio.cue('select');
        break;
      case 'chooseAbility': {
        disarm();
        const ability = i.ability as Selection['ability'] & string;
        if (sel.unit === i.unit && sel.ability === ability) {
          applySelection({ unit: i.unit, ability: null, armed: null });
          audio.cue('cancel');
        } else if (targetsOf(L, i.unit, ability as never).length > 0) {
          applySelection({ unit: i.unit, ability: ability as never, armed: null });
          audio.cue('select');
        } else audio.cue('invalid');
        break;
      }
      case 'cancel':
        disarm();
        applySelection(NO_SELECTION, false);
        audio.cue('cancel');
        break;
      case 'undoMove': {
        const a = findLegal(L, { type: 'undoMove', unit: i.unit });
        if (!a) return audio.cue('invalid');
        audio.cue('confirm');
        dispatch(a);
        break;
      }
      case 'rewind': {
        const a = findLegal(L, { type: 'rewind' });
        if (!a) return audio.cue('invalid');
        if (!rewindArmed) {
          rewindArmed = true;
          endArmed = false;
          audio.cue('tap');
          return;
        }
        audio.cue('confirm');
        sel = NO_SELECTION;
        dispatch(a);
        break;
      }
      case 'endTurn': {
        const a = L.find((x) => x.type === 'endTurn' || x.type === 'confirmDeploy');
        if (!a) return audio.cue('invalid');
        // Two taps (D-012): the first shows the forecast. A mouse that hovered has seen it.
        const previewed = endArmed || (lastDevice === 'mouse' && hoverEnd);
        if (!previewed && a.type === 'endTurn') {
          rewindArmed = false;
          endArmed = true;
          applySelection({ ...sel, armed: null }, false);
          audio.cue('tap');
          return;
        }
        audio.cue('confirm');
        sel = NO_SELECTION;
        dispatch(a);
        break;
      }
      case 'hoverAbility':
        if (i.ability && sel.unit === i.unit) {
          render.select({
            unit: i.unit,
            reach: [],
            targets: targetsOf(L, i.unit, i.ability as never),
          });
        } else render.select(highlightOf(L, sel));
        break;
      case 'hoverEndTurn':
        hoverEnd = i.on;
        if (!sel.armed && !endArmed && state().battle?.phase === 'player')
          showPreview(i.on ? controller.forecast() : null);
        break;
    }
    mark(t0);
  }
  let hoverEnd = false;

  // ---- panels ----------------------------------------------------------------------------------

  function closePanel() {
    panel?.remove();
    panel = null;
  }

  function openPanel(
    testid: string,
    title: string,
    lines: string[],
    buttons: [string, string, () => void][],
  ) {
    closePanel();
    const el = doc.createElement('section');
    el.className = 'sw-screen sw-battle-panel';
    el.dataset.testid = testid;
    el.setAttribute('role', 'dialog');
    const h = doc.createElement('h2');
    h.textContent = title;
    el.append(h);
    for (const l of lines) {
      const p = doc.createElement('p');
      p.textContent = l;
      el.append(p);
    }
    const row = doc.createElement('div');
    row.className = 'sw-battle-panel__row';
    for (const [label, id, fn] of buttons) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'sw-btn';
      b.dataset.testid = id;
      b.textContent = label;
      b.addEventListener('click', fn);
      row.append(b);
    }
    el.append(row);
    ctx.ui.layers.panels.append(el);
    panel = el;
    (row.firstElementChild as HTMLElement | null)?.focus();
  }

  function openPause() {
    if (ended || paused) return;
    paused = true;
    gestures.reset();
    const speedLabel = () => `Drowned act ${drownedSpeed === 2 ? '2×' : '1×'}`;
    openPanel(
      'pause',
      'Paused',
      [],
      [
        ['Resume', 'resume', resumePlay],
        ['Restart', 'restart', () => exit({ kind: 'restart', state: restartState() })],
        ['Quit', 'quit', () => exit({ kind: 'title' })],
        [
          speedLabel(),
          'speed',
          () => {
            drownedSpeed = drownedSpeed === 2 ? 1 : 2;
            const b = panel?.querySelector<HTMLButtonElement>('[data-testid="speed"]');
            if (b) b.textContent = speedLabel();
          },
        ],
      ],
    );
  }

  function resumePlay() {
    paused = false;
    closePanel();
  }

  function restartState(): GameState {
    if (situation || state().battle?.mapId === startState.battle?.mapId)
      return structuredClone(startState);
    return freshState();
  }

  function showResult(s: GameState) {
    ended = true;
    const b = s.battle!;
    const won = b.phase === 'won';
    const place = m1Place(content, s);
    const next = won && !situation ? nextM1(content, rules, s) : null;
    const lastOfM1 = won && place !== null && next === null;
    // The run is over (lost, or M1 done): nothing to continue.
    if (save && (!won || lastOfM1)) discard(save);
    const why =
      b.result?.outcome === 'lost'
        ? b.result.reason === 'glassEmpty'
          ? 'The storm-glass ran dry.'
          : 'All three wrights are down.'
        : b.stats.housesHit === 0
          ? `No house was hit. The glass rises to ${Math.min(GLASS_MAX, b.glass + 1)}.`
          : `${b.stats.housesHit} ${b.stats.housesHit === 1 ? 'house was' : 'houses were'} hit.`;
    const stats = `Glass ${b.glass} of ${b.glassMax} · Drowned sunk ${b.stats.kills} · Damage taken ${b.stats.wrightDamage}`;
    const where = place ? `${progressLabel(content, s)}` : situation ? situation.name : '';
    const buttons: [string, string, () => void][] = [];
    if (next) buttons.push(['Continue', 'continue', () => exit({ kind: 'next', state: next })]);
    if (!won)
      buttons.push(['Try again', 'retry', () => exit({ kind: 'restart', state: restartState() })]);
    buttons.push(['Title', 'title', () => exit({ kind: 'title' })]);
    const title = won ? (lastOfM1 ? 'Reedwater holds' : 'The valley holds') : 'The valley floods';
    openPanel('result', title, [where, why, stats].filter(Boolean), buttons);
  }

  function exit(to: Parameters<NonNullable<BattleOptions['onExit']>>[0]) {
    if (to.kind === 'title') save?.flush();
    if (save && to.kind !== 'title') writeSave(save, to.state);
    opts.onExit?.(to);
  }

  // ---- the probe -------------------------------------------------------------------------------

  const probe: BattleProbe = {
    state: () => controller.state,
    legal: () => controller.legal(),
    dispatch(action) {
      if (queue.busy) throw new Error('busy: events are playing');
      return dispatch(action);
    },
    busy: () => queue.busy,
    paused: () => paused,
    selection: () => sel,
    screenOf(x, y) {
      const r = canvas.getBoundingClientRect();
      const p = render.toScreen(x, y);
      return { x: r.left + p.px, y: r.top + p.py };
    },
    skip: () => queue.skip(),
    latency: () => ({ handler: [...latency.handler], frame: [...latency.frame] }),
    history: () => history.map((h) => ({ ...h })),
    mismatches: () => [...mismatches],
    zoom: () => camera?.zoom ?? 1,
    speed: () => drownedSpeed,
  };

  // ---- the scene -------------------------------------------------------------------------------

  return {
    name: 'battle',
    probe,
    enter() {
      ensureStyle(doc);
      // The scene's own marker (tests, and the shell's data-scene): fills the stage, takes no input.
      const marker = doc.createElement('div');
      marker.className = 'sw-battle';
      marker.dataset.testid = 'battle';
      ctx.ui.layers.panels.append(marker);
      offs.push(() => marker.remove());
      // The phone sends the page to the background (D-014): pause the battle and its sound. Back
      // in the foreground the sound returns and the pause panel stays up for the player.
      offs.push(
        onBackground(() => {
          openPause();
          ctx.audio.pause();
        }),
        onForeground(() => ctx.audio.unpause()),
      );
      startState = initialState();
      controller = DEPS.createController(rules, { initial: startState, save });
      if (save) writeSave(save, startState);
      render = DEPS.createRender(ctx);
      fx = DEPS.createFx(ctx, render);
      ui = DEPS.createUi(ctx);
      audio = DEPS.createAudio(ctx);
      camera = cameraOf(render);
      queue = new EventQueue({
        players: [render, fx, ui, audio],
        onBusy: (b) => ui.setBusy(b),
        onSettled,
      });
      for (const l of [render, fx, ui, audio]) l.sync(startState);
      offs.push(ui.onIntent(onIntent));
      offs.push(bindGestures(canvas, gestures, now));
      const onDown = (e: PointerEvent) => {
        lastDevice =
          e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
      };
      doc.addEventListener('pointerdown', onDown, { capture: true });
      offs.push(() => doc.removeEventListener('pointerdown', onDown, { capture: true }));
      sel = NO_SELECTION;
      applySelection(NO_SELECTION, false);
      const b = startState.battle;
      if (b && (b.phase === 'won' || b.phase === 'lost')) showResult(startState);
    },
    exit() {
      for (const off of offs.splice(0)) off();
      queue.clear();
      closePanel();
      for (const l of [render, fx, ui, audio]) l.dispose();
      save?.flush();
    },
    update(dt) {
      gestures.tick(now());
      if (ctx.input.pressed('back')) onBack();
      else if (ctx.input.pressed('confirm') && !gameInputLocked() && sel.armed) {
        audio.cue('confirm');
        const a = sel.armed;
        sel = NO_SELECTION;
        dispatch(a);
      }
      if (!paused) {
        const step = dt * (fastPlayback ? DROWNED_PACE * drownedSpeed : 1);
        if (queue.busy) playSeconds += dt;
        queue.update(step);
        for (const l of [render, fx, ui, audio]) l.update(dt);
        if (opts.bot && !queue.busy && !ended) {
          botWait -= dt;
          if (botWait <= 0) {
            botWait = 0.15;
            const b = state().battle;
            const a =
              b && (b.phase === 'player' || b.phase === 'deploy')
                ? DEPS.chooseBotAction(rules, state(), botRng)
                : null;
            if (a) dispatch(a);
          }
        }
      } else {
        render.update(0);
      }
    },
    render(frame, _camera, alpha) {
      render.render(frame, alpha);
      fx.render(frame, alpha);
      if (pendingFrameMark !== null) {
        latency.frame.push(now() - pendingFrameMark);
        if (latency.frame.length > 50) latency.frame.shift();
        pendingFrameMark = null;
      }
    },
  };

  function onBack() {
    if (paused) return resumePlay();
    if (ended) return;
    if (queue.busy) return queue.skip();
    if (endArmed || rewindArmed) {
      disarm();
      showPreview(null);
      return;
    }
    if (sel.armed) return applySelection({ ...sel, armed: null }, false);
    if (sel.ability) return applySelection({ unit: sel.unit, ability: null, armed: null }, false);
    if (sel.unit) {
      audio.cue('cancel');
      return applySelection(NO_SELECTION, false);
    }
    openPause();
  }
}

/** For the title's Continue: the label of the saved battle, or null when there is none. */
export function savedRunLabel(): string | null {
  const save = DEPS.openSave();
  if (!save) return null;
  // D-018: a discarded slot holds { state: null }; savedRun reads that as no run.
  const run = savedRun(save);
  if (!run) return null;
  const s = resume(save);
  if (!s?.battle) return null;
  // "" means a run is saved but has no label: the title shows a plain "Continue".
  return progressLabel(contentAndRules().content, s) ?? run.label ?? '';
}
