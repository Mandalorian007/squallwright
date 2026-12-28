/**
 * The scene's lifecycle: enter() builds the controller, the four layers, the queue, the tutorial,
 * hint, barks and intro cards and binds input; exit() tears them down. Also the probe
 * (window.__sw.battle) and the scene's own CSS.
 */

import { FIRST_MAP } from '../../content';
import { deployed } from '../../game/casual';
import { writeSave } from '../../game/controller';
import { createGlassTrack } from '../../game/daily';
import { onBackground, onForeground } from '../../game/mobile';
import { keepStart, retryOffer } from '../../game/retry';
import { createTutorial, loadProgress, saveProgress } from '../../game/tutorial';
import { createRng } from '../../rules/rng';
import { createBarks } from '../../ui/barks';
import { bindHintButton } from '../../ui/hint';
import { createIntros } from '../../ui/intro-card';
import { createPeekChips } from '../../ui/peek-chips';
import { DEPS } from '../battle-deps';
import { NO_SELECTION } from '../battle-model';
import { createEdgeHints } from '../edge-hint';
import { EventQueue } from '../event-queue';
import { tutorialMap } from '../flow';
import { bindGestures } from '../gestures';
import type { BattleCore } from './core';
import { openRetryStore } from './end';
import { openTutorialStore, tutorialText } from './tutorial';

/** The scene's marker fills the stage and takes no input (the HUD owns every panel, D-021). */
const STYLE = `
.sw-battle { position:absolute; inset:0; pointer-events:none; }
`;

/**
 * The Daily Squall on the HUD's result panel: the daily card takes the place of the run's
 * stats and notes (it has its own), and Continue goes to the title.
 */
const DAILY_STYLE = `
.sw-result--daily > :not(.sw-panel__title):not(.sw-panel__row):not(.sw-daily) { display:none; }
.sw-result--daily > .sw-panel__title { display:none; }
.sw-result--daily .sw-daily { display:flex; flex-direction:column; gap:8px; }
.sw-result--daily .swdc { max-width:none; border:0; padding:0; background:transparent; }
.sw-daily__note { margin:0; font-size:13px; color:rgba(221, 210, 179, 0.72); }
@media (max-height: 500px) and (orientation: landscape) {
  .tc-overlay .sw-panel.sw-result.sw-result--daily { width: min(600px, calc(100vw - 120px));
    max-width: none; }
  /* fit34: two columns that fill in reading order (the name, stars and stats; then the text to
     share, the buttons and the streak). The old fixed grid had no place for the stars or the
     missed-bonus line, which fell out under the buttons. */
  .sw-result--daily .swdc { display:block; column-count:2; column-gap:14px; }
  .sw-result--daily .swdc > * { break-inside:avoid; }
  .sw-result--daily .swdc__title { font-size:24px; margin:2px 0 4px; }
  .sw-result--daily .swdc__stars { font-size:24px; margin:0 0 4px; }
  .sw-result--daily .swdc__miss { font-size:12px; margin:0 0 6px; }
  .sw-result--daily .swdc__stats { margin:0; }
  .sw-result--daily .swdc__stat { padding:3px 6px; }
  .sw-result--daily .swdc__stat b { font-size:18px; }
  .sw-result--daily .swdc__stat span { font-size:10px; letter-spacing:0.03em; }
  .sw-result--daily .swdc__share { break-before:column; margin:0; font-size:12px; line-height:1.3; }
  .sw-result--daily .swdc__legend { margin:4px 0 0; font-size:11px; }
  .sw-result--daily .swdc__row { margin-top:6px; }
  :root[data-sw-text] .sw-result--daily .swdc button { --tc-text-scale:1; padding:0 8px; }
  .sw-result--daily .swdc__share { padding:6px 10px; }
  .sw-panel.sw-result--daily .sw-panel__row .sw-hb.sw-hb--primary { min-height:52px; }
  .sw-result--daily .swdc__streak { margin:4px 0 0; font-size:12px; line-height:1.3; }
}
/* fit34 (panel23i-b: at 360x640 with Larger text Continue sat at y 639-699, under the fold, with
   nothing to say the card went on). Continue is now the card's foot and never leaves the screen:
   the panel stops scrolling and the daily card scrolls inside it when it is taller than the
   room. On a short phone the card's small print (date line, the text that Copy takes, the key to
   the squares, the stat labels) keeps its Normal size so the whole card fits; where it still
   cannot (a long language at Larger text), a fade and an arrow over the foot say there is more. */
.tc-panel:has(> .sw-result--daily) { display:flex; flex-direction:column; overflow:hidden; }
.sw-panel.sw-result--daily { min-height:0; flex:0 1 auto; }
.sw-result--daily > .sw-panel__row { flex:none; }
.sw-result--daily .sw-daily { position:relative; flex:0 1 auto; min-height:0; overflow-x:hidden; overflow-y:auto;
  overscroll-behavior:contain; }
.sw-result--daily .sw-daily > * { flex-shrink:0; }
.sw-result--daily .sw-daily[data-more]::after { content:'\\25BE'; position:sticky; bottom:0; flex:none; height:34px;
  margin-top:-42px; display:flex; align-items:flex-end; justify-content:center; font-size:22px; line-height:1;
  color:var(--sc-gold, #ffc83d); text-shadow:0 2px 0 rgba(2, 8, 10, 0.9); pointer-events:none;
  background:linear-gradient(to bottom, transparent, var(--sc-glass-solid, #14262b) 55%); }
@media (orientation: portrait) and (max-height: 700px), (orientation: landscape) and (max-height: 500px) {
  :root[data-sw-text] .sw-result--daily :is(.swdc__kicker, .swdc__share, .swdc__legend, .swdc__stat span, .swdc__miss) {
    --tc-text-scale: 1; }
  :root[data-sw-text] .sw-result--daily .swdc__streak { --tc-text-scale: 1.1; }
  :root[data-sw-text] .sw-result--daily .swdc button { --tc-text-scale: 1.1; }
}
@media (orientation: portrait) and (max-height: 700px) {
  .sw-panel.sw-result--daily, .sw-result--daily .sw-daily { gap:6px; }
  .sw-result--daily .swdc__title { margin:2px 0 6px; }
  .sw-result--daily .swdc__stars { margin-bottom:4px; }
  .sw-result--daily .swdc__miss { margin-bottom:6px; }
  .sw-result--daily .swdc__stats { margin-bottom:8px; }
  .sw-result--daily .swdc__stat { padding:4px 6px; }
  .sw-result--daily .swdc__share { margin-bottom:8px; padding:6px 10px; line-height:1.35; }
  .sw-result--daily .swdc__legend { margin:-2px 0 8px; }
  .sw-result--daily .swdc__streak { margin-top:6px; }
  .sw-result--daily .swdc__streak--hook { line-height:1.3; }
}
/* In the battle: the Almanac's label says it is the Daily Squall, on every form factor. */
.sw-daily-tag { color: var(--sw-lamp); }
.sw-daily-tag::after { content: ' · '; color: rgba(221, 210, 179, 0.72); }
.sw-daily-tag__short { display: none; }
/* fix25b (panel23c P7): on phones the tag is its own small navy tab over the sky (end.ts places
   it under the help line or the town chip), never on the weather chip. */
.sw-daily-tag--float { position: absolute; z-index: 2; line-height: 1; padding: 3px 7px; border-radius: 8px;
  background: var(--sc-line); pointer-events: none; white-space: nowrap;
  font-family: var(--sw-font-display); text-transform: uppercase; letter-spacing: 0.06em; }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag { font-size: 11px; font-weight: 800; color: var(--sc-gold); }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag::after { content: none; }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag__full { display: none; }
.tc-overlay[data-form-factor^="phone"] .sw-daily-tag__short { display: inline; }`;

function ensureStyle(doc: Document) {
  if (doc.getElementById('sw-battle-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-battle-style';
  st.textContent = STYLE + DAILY_STYLE;
  doc.head.append(st);
}

export function mountScene(scene: BattleCore): void {
  scene.enterScene = enterScene;
  scene.exitScene = exitScene;

  // ---- the probe -------------------------------------------------------------------------------

  scene.probe = {
    bark: () => scene.barks?.showing ?? null,
    state: () => scene.controller.state,
    legal: () => scene.controller.legal(),
    dispatch(action) {
      if (scene.queue.busy) throw new Error('busy: events are playing');
      return scene.dispatch(action);
    },
    busy: () => scene.queue.busy,
    paused: () => scene.paused,
    selection: () => scene.sel,
    hinted: () => scene.hintShown?.action ?? null,
    hintTimes: () => [...scene.hintTimes],
    hintWarmed: () => scene.hintWarmed(),
    screenOf(x, y) {
      const r = scene.canvas.getBoundingClientRect();
      const p = scene.render.toScreen(x, y);
      return { x: r.left + p.px, y: r.top + p.py };
    },
    bodyOf(unit) {
      const r = scene.canvas.getBoundingClientRect();
      const b = scene.render.bodyRect?.(unit);
      return b ? { x: r.left + b.x, y: r.top + b.y, w: b.w, h: b.h } : null;
    },
    pickAt(x, y) {
      const r = scene.canvas.getBoundingClientRect();
      return scene.render.pick(x - r.left, y - r.top);
    },
    skip: () => scene.queue.skip(),
    latency: () => ({
      handler: [...scene.latency.handler],
      frame: [...scene.latency.frame],
      interval: [...scene.latency.interval],
    }),
    history: () => scene.history.map((h) => ({ ...h })),
    beats: () => scene.beatLog.map((b) => ({ types: [...b.types], seconds: b.seconds })),
    mismatches: () => [...scene.mismatches],
    zoom: () => scene.render.camera.zoom,
    speed: () => scene.drownedSpeed,
  };

  // ---- the scene -------------------------------------------------------------------------------

  function enterScene() {
    ensureStyle(scene.doc);
    // The scene's own marker (tests, and the shell's data-scene): fills the stage, takes no input.
    const marker = scene.doc.createElement('div');
    marker.className = 'sw-battle';
    marker.dataset.testid = 'battle';
    scene.ctx.ui.layers.panels.append(marker);
    scene.offs.push(() => marker.remove());
    // The phone sends the page to the background (D-014): pause the battle and its sound. Back
    // in the foreground the sound returns and the pause panel stays up for the player.
    scene.offs.push(
      onBackground(() => {
        scene.openPause();
        scene.ctx.audio.pause();
      }),
      onForeground(() => scene.ctx.audio.unpause()),
    );
    // D-032: no deploy phase. A battle still in deploy is placed and begun (auto-deploy).
    scene.startState = deployed(scene.rules, scene.initialState());
    const run = scene.startState.run;
    if (run) scene.botRng = createRng(`bot:${run.seed}/${run.region}/${run.battleIndex}`);
    scene.controller = DEPS.createController(scene.rules, {
      initial: scene.startState,
      save: scene.save,
    });
    if (scene.save) writeSave(scene.save, scene.startState);
    if (scene.daily) {
      const t = createGlassTrack(scene.daily.battle.glassMax);
      scene.track = t;
      if (scene.startState.battle) t.note(scene.startState.battle);
      scene.offs.push(scene.controller.subscribe((_e, st) => st.battle && t.note(st.battle)));
    }
    // The tutorial teaches one battle (D-023): a run's first, whatever map the Reedwater drew
    // (flow.ts tutorialMap), and never bot runs, situations or the daily.
    scene.tutorial = null;
    scene.cue = null;
    if (!scene.opts.bot && !scene.situation && !scene.daily && !scene.opts.replay) {
      const store = openTutorialStore();
      scene.tutorial = createTutorial(
        {
          mapId: tutorialMap(scene.startState, FIRST_MAP),
          text: tutorialText(scene.words?.tutorial),
        },
        store ? { progress: loadProgress(store), onProgress: (p) => saveProgress(store, p) } : {},
      );
    }
    // This battle is the one the tutorial teaches (not merely "the tutorial is unfinished":
    // after "replay the tutorial", a saved run's later battles are still real battles).
    scene.taught =
      scene.tutorial !== null &&
      !scene.tutorial.finished &&
      scene.startState.battle?.mapId === tutorialMap(scene.startState, FIRST_MAP);
    // D-032: every hand-played battle of a standard run can be played again if lost; its
    // start (hearts and all, after auto-deploy) is kept for "Try again".
    const runBattle =
      !scene.opts.bot &&
      !scene.situation &&
      !scene.daily &&
      !scene.opts.noSave &&
      scene.startState.run?.mode === 'standard';
    scene.retry = retryOffer({ teaches: scene.taught, runBattle });
    if (scene.retry) keepStart(openRetryStore(), scene.startState);
    scene.retryState = null;
    scene.pendingEnd = null;
    scene.liveSeconds = 0;
    scene.render = DEPS.createRender(scene.ctx);
    scene.fx = DEPS.createFx(scene.ctx, scene.render);
    scene.audio = DEPS.createAudio(scene.ctx);
    scene.ui = DEPS.createUi(scene.ctx, { audio: scene.audio });
    const hints = createEdgeHints(scene.doc, scene.ctx.ui.layers.panels);
    scene.edges = hints;
    scene.offs.push(() => {
      hints.dispose();
      if (scene.edges === hints) scene.edges = null;
    });
    const chips = createPeekChips(scene.doc, scene.ctx.ui.layers.layout);
    scene.peekChips = chips;
    scene.offs.push(() => {
      chips.dispose();
      if (scene.peekChips === chips) scene.peekChips = null;
    });
    if (scene.daily) scene.tagDaily(scene.daily);
    scene.drownedSpeed = scene.ui.speed;
    scene.ui.offerRetry?.(scene.retry);
    scene.queue = new EventQueue({
      players: [scene.render, scene.fx, scene.ui, scene.audio],
      onBusy: (b) => scene.ui.setBusy(b, b && scene.ownPlay),
      onSettled: scene.onSettled,
      onGroup: (g, d) => {
        if (scene.beatLog.length < 200)
          scene.beatLog.push({ types: g.map((e) => e.type), seconds: d });
      },
    });
    for (const l of [scene.render, scene.fx, scene.ui, scene.audio]) l.sync(scene.startState);
    scene.offs.push(scene.ui.onIntent(scene.onIntent), scene.ui.onExtra(scene.onExtra));
    // depth24: the battle the tutorial teaches keeps its lesson clear of the bonus goal.
    // fix25a (panel23c #5): only the calm turn's "Bonus ★: …" line; the quiet chip still shows
    // the goal its result scores.
    scene.ui.setBonusOff?.(scene.taught);
    if (!scene.opts.bot) {
      // guard35: End turn's confirm asks about the hero the Hint would point at, never another.
      scene.ui.setUseful?.(() => scene.usefulHero());
      const hb = bindHintButton(scene.doc, scene.doc.body, scene.ctx.ui.layers.panels, () => {
        const t0 = scene.now();
        scene.showHint();
        scene.mark(t0);
      });
      scene.hintButton = hb;
      scene.offs.push(() => {
        hb.dispose();
        if (scene.hintButton === hb) scene.hintButton = null;
      });
    }
    scene.offs.push(bindGestures(scene.canvas, scene.gestures, scene.now));
    const onDown = (e: PointerEvent) => {
      scene.lastDevice =
        e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
      // The inspect card goes at the next press anywhere (hud4): it never outstays the tap that
      // opened it. A tap that inspects again reopens it when the finger lifts. hud17: its own
      // "More" (a boss card's other rules) is the one press that keeps it.
      const more = e.target instanceof Element && e.target.closest('.sw-insp__morebtn');
      if (scene.inspected && !more) scene.inspect(null);
      // pace7 (feel7 E2): a press that starts during the Drowned turn fast-forwards it while held.
      if (scene.fastPlayback && scene.queue.busy) scene.held.add(e.pointerId);
    };
    const onUp = (e: PointerEvent) => {
      scene.held.delete(e.pointerId);
    };
    scene.doc.addEventListener('pointerdown', onDown, { capture: true });
    scene.doc.addEventListener('pointerup', onUp, { capture: true });
    scene.doc.addEventListener('pointercancel', onUp, { capture: true });
    scene.offs.push(() => {
      scene.doc.removeEventListener('pointerdown', onDown, { capture: true });
      scene.doc.removeEventListener('pointerup', onUp, { capture: true });
      scene.doc.removeEventListener('pointercancel', onUp, { capture: true });
      scene.held.clear();
    });
    scene.sel = NO_SELECTION;
    scene.ended = false;
    scene.winHold = 0;
    scene.resultHold = null;
    scene.onward = null;
    scene.applySelection(NO_SELECTION, false);
    scene.showForecast(scene.startState);
    scene.lastWeather = scene.startState.battle?.almanac.current?.kind ?? null;
    scene.weatherRibbonIn = 0;
    scene.weatherRibbonKind = null;
    if (!scene.opts.bot && !scene.situation) {
      const bk = createBarks({ doc: scene.doc, host: scene.ctx.ui.layers.panels });
      scene.barks = bk;
      scene.offs.push(() => {
        bk.dispose();
        if (scene.barks === bk) scene.barks = null;
      });
      const it = createIntros({
        doc: scene.doc,
        host: scene.ctx.ui.layers.panels,
        // fix25b: a first Daily Squall opens on one short card saying what it is.
        modes: scene.daily ? ['mode:daily'] : [],
      });
      scene.intros = it;
      scene.offs.push(() => {
        it.dispose();
        if (scene.intros === it) scene.intros = null;
      });
      // onboard13: the first battle's Drowned are taught on the board (the red-badge line points
      // at one), so their cards are spent here, never shown a battle late.
      if (scene.taught) {
        const defs = (scene.startState.battle?.units ?? [])
          .filter((u) => u.side === 'drowned' && u.hp > 0)
          .map((u) => u.def);
        it.taughtHere([...new Set(defs)]);
      }
      // intro9 (critic8 P1: on Continue the card came 1-4 s after the board, as the player
      // tapped): a battle's cards open now, before the board's first frame takes a tap.
      // intro10: later turns' cards open on the Drowned turn's settle the same way.
      scene.checkIntros(scene.startState);
    }
  }

  function exitScene() {
    for (const off of scene.offs.splice(0)) off();
    scene.dailyCard?.dispose();
    scene.dailyCard = null;
    scene.doc.querySelector('.sw-daily--alone')?.remove();
    scene.queue.clear();
    for (const l of [scene.render, scene.fx, scene.ui, scene.audio]) l.dispose();
    scene.save?.flush();
  }
}
