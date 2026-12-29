/**
 * The Hint button (D-032): its plan, the two-tap reveal (ring the hero, then show where), the
 * ghost and arrow on the board, and step 2 of a hinted move.
 */

import {
  type HintPlan,
  hintOutlook,
  hintPlan,
  type OutlookRun,
  outlookRun,
  usefulHero,
} from '../../game/controller';
import type { GameState } from '../../rules/types';
import { describeHint } from '../../ui/hint';
import { findLegal, NO_SELECTION, type Selection, targetsOf, unitById } from '../battle-model';
import type { BattleCore } from './core';
import { NO_STAR, type StarMemo, starNote } from './star-note';

export function mountHint(scene: BattleCore): void {
  scene.showHint = showHint;
  scene.showHintMarks = showHintMarks;
  scene.clearHint = clearHint;
  scene.stepTwo = stepTwo;
  scene.warmHint = warmHint;
  scene.hintTimes = [];
  scene.hintWarmed = () => !!ready()?.done;
  scene.usefulHero = () => usefulHero(verdict());

  /** D-032 help: the Hint's outline is up (cleared by the next action or selection change). */
  scene.hintOn = false;
  /** The wright the board's hint ghost and arrow are drawn for (refine3 #3), or null. */
  scene.hintUnit = null;
  scene.hintButton = null;
  /** refine4 #2: the plan the last hint showed, and the one whose move was just taken. */
  scene.hintShown = null;
  scene.hintAfter = null;
  /** refine4 #2: the hinted move was taken; show step 2 once it has played. */
  scene.hintStepTwo = false;
  // flow15: the Hint teaches in two taps: 1 rings the hero, 2 shows where. The hero rung last.
  scene.hintHero = null;

  /**
   * daily31: the Hint says when it sees no safe way to the bonus goal ("★ needs a water bolt:
   * Hint plays safe.").
   * hint32 (panel23h-a #2, panel23h-b #2: the note came on turn 2 after two heroes were spent,
   * showed on one tap only, and on Daily #15 was wrong: the Hint shattered for the ★ on turn
   * 5): the note now reads where following the Hint leads (`hintOutlook`), from the first tap
   * of turn 1. It is read again each turn, and when the ★ comes back into reach the next
   * "Try X" says so, once.
   * hint34 (panel23i-a #2): the note is said once a turn (`starNote`), not on every "Try X".
   */
  let told: StarMemo = NO_STAR;
  let lookedAt = -1;
  let outlook: boolean | null = null;
  /** Read once a turn, at its first "Try X": a playout costs a few plans, and the turn's own
   *  steps (the Hint's, followed) lead where that reading already went. */
  const look = (): boolean | null => {
    const turn = scene.state().battle?.turn ?? -1;
    if (turn !== lookedAt) {
      lookedAt = turn;
      const r = ready();
      if (r) {
        // gap33b: read ahead in idle time; finish what is left (the same steps, the same answer).
        while (!r.step());
        outlook = r.result;
        // hint34: the pill reads the same run (it finished here, not in an idle slice).
        tell(r);
      } else outlook = hintOutlook(scene.rules, scene.state(), scene.hintAfter);
    }
    return outlook;
  };

  // ---- reading ahead (gap33b) ------------------------------------------------------------------

  /**
   * gap33b: the first Hint tap of a turn read the outlook (a playout of up to 90 plans) and its
   * own plan on the spot: 50-80 ms on a desktop. The scene now reads both ahead, in idle time
   * once a playback settles, one plan per slice, for exactly the state and the plan in hand
   * (`scene.state()`, `scene.hintAfter`). The answer does not depend on when or how fast it ran:
   * the run is the very loop `hintOutlook` runs, counted in plans. Any change of state or plan
   * drops it (the tap then reads on the spot, as before). The bonus pill's outlook tag reads it too.
   */
  let warm: OutlookRun | null = null;
  let idleId: number | null = null;
  const idle: (cb: (d: { timeRemaining(): number }) => void) => number =
    typeof requestIdleCallback === 'function'
      ? (cb) => requestIdleCallback(cb, { timeout: 250 })
      : (cb) => setTimeout(() => cb({ timeRemaining: () => 8 }), 16) as unknown as number;
  const unidle = (id: number): void => {
    if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id);
    else clearTimeout(id);
  };
  scene.offs.push(() => {
    if (idleId !== null) unidle(idleId);
    idleId = null;
    warm = null;
  });
  /** The read-ahead run for the state and plan in hand, or null. */
  function ready(): OutlookRun | null {
    const r = warm;
    return r && r.state === scene.state() && r.prev === scene.hintAfter ? r : null;
  }
  const warmable = (): boolean => {
    const b = scene.state().battle;
    return !!b && b.phase === 'player' && b.difficulty !== 'tempest' && !scene.ended;
  };
  /** Called each frame the queue is idle: start a run for a new state; cheap otherwise. */
  function warmHint(): void {
    if (!warmable()) {
      scene.ui.setBonusOutlook?.(null);
      return;
    }
    let r = ready();
    if (!r) {
      r = warm = outlookRun(scene.rules, scene.state(), scene.hintAfter);
      if (r.done) tell(r);
    }
    if (!r.done && idleId === null) idleId = idle(slice);
  }
  function slice(d: { timeRemaining(): number }): void {
    idleId = null;
    const r = ready();
    if (!r || r.done || scene.queue.busy) return;
    // One plan at least, then more while the frame has room (a plan is a few ms at most).
    do r.step();
    while (!r.done && d.timeRemaining() > 6);
    if (r.done) tell(r);
    else idleId = idle(slice);
  }
  /** The pill's tag: where following the Hint leads the goal from here. */
  function tell(r: OutlookRun): void {
    // hint34 (panel23i-a #2: "★ 0/2 At risk" on the calm opening turn, before any move): no
    // tag until the Drowned are up. On the calm turn nothing can be sunk, so nothing has been put
    // at risk, and "On track" would only forecast the Hint's own playout, not anything the player
    // did. The first tap's note says what the Hint cannot do; the pill speaks from turn 2 on.
    const o = r.result === true ? 'risk' : r.result === false ? 'track' : null;
    scene.ui.setBonusOutlook?.(r.state.battle?.calm ? null : o);
  }

  // ---- the Hint (D-032, lane help) -------------------------------------------------------------

  /**
   * The plan a Hint tap shows for the state in hand. truth18 (casual 20/21: "Tap Osric…" up top,
   * "Try Wren" from Hint): while a tutorial line teaches one hero, the Hint plans for that hero,
   * so the two never point different ways. gap33b: with no such line, the read-ahead's first plan
   * is this very plan (same state, same `prev`, no hero): taken as is.
   *
   * hint34 (panel23i-b #4: "…then Rime. Sets up ★." and "Leave the rest for the ★" in the turn
   * whose note said the Hint will not get the ★): a step (or a hold) taken only for the ★, on a
   * turn whose reading says following the Hint misses it anyway, is not the Hint's advice: it
   * plans as if there were no ★, so the line and the note agree. The planner and the reading
   * are untouched (gap33b); this costs one more plan, on those taps only.
   *
   * `force`: read the turn's ★ outlook now if it is not yet known (a Hint tap). guard35: End
   * turn and the command line never force it (a playout on a render would undo gap33b's read
   * ahead); unread, the ★-only step stands, which is what the tap would show once the read-ahead
   * says the ★ is still in reach.
   */
  function pickPlan(force: boolean): HintPlan | null {
    const only = cueHero();
    const r = only ? null : ready();
    let plan =
      r && r.first !== undefined
        ? r.first
        : hintPlan(scene.rules, scene.state(), scene.hintAfter, only);
    const turn = scene.state().battle?.turn ?? -1;
    if (plan?.route && !only && (force || lookedAt === turn || !!r?.done) && look() === true)
      plan = hintPlan(scene.rules, scene.state(), scene.hintAfter, null, { bonus: false });
    seen = { state: scene.state(), prev: scene.hintAfter, cue: only, plan };
    return plan;
  }

  /** guard35: the last plan read, and what it was read for. */
  let seen: {
    state: GameState;
    prev: HintPlan | null;
    cue: string | null;
    plan: HintPlan | null;
  } | null = null;

  /**
   * guard35: the Hint's plan for the state in hand, as a Hint tap there would show it (the
   * tap's own plan once one was made for this state), or undefined where there is no Hint
   * (Tempest, a bot, not the player's go, the battle over).
   */
  function verdict(): HintPlan | null | undefined {
    const s = scene.state();
    const b = s.battle;
    if (scene.opts.bot || !b || b.phase !== 'player' || b.difficulty === 'tempest' || scene.ended)
      return undefined;
    if (seen && seen.state === s && seen.prev === scene.hintAfter && seen.cue === cueHero())
      return seen.plan ?? undefined;
    return pickPlan(false) ?? undefined;
  }

  /**
   * Show the Hint's plan (refine2, hint2): select its wright and ability and arm its action, so
   * the preview chip (and a move's ghost) show at once and one tap on the glow does it; pulse
   * the tile and, after a move, the target it sets up. With no step, say why and point at End turn.
   */
  function showHint() {
    // final5: an intro card is about to open; the Hint waits for it (silently: it is coming).
    if (scene.introPending()) return;
    if (scene.gameInputLocked() || scene.state().battle?.phase !== 'player')
      return scene.audio.cue('invalid');
    // depth24: Tempest has no Hint (its button is hidden; a key press does nothing).
    if (scene.state().battle?.difficulty === 'tempest') return scene.audio.cue('invalid');
    const t0 = scene.now();
    // truth18 (casual 20/21: "Tap Osric…" up top, "Try Wren" from Hint): while a tutorial line
    // teaches one hero, the Hint plans for that hero, so the two never point different ways.
    // gap33b: with no such line, the read-ahead's first plan is this very plan (same state, same
    // `prev`, no hero): taken as is.
    const only = cueHero();
    const plan = pickPlan(true);
    scene.hintShown = plan;
    // flow15: the first tap rings the hero; the second (or a tap with that hero already picked,
    // or step 2 of a hinted move) shows where. It never arms: the player taps and confirms.
    const hero = plan?.kind === 'step' ? (plan.action as { unit?: string } | null)?.unit : null;
    let stage: 1 | 2 =
      hero && (scene.hintHero === hero || scene.sel.unit === hero || plan?.part === 2) ? 2 : 1;
    scene.hintHero = hero ?? null;
    let out = false;
    let back = false;
    let next = told;
    if (plan?.kind === 'step' && stage === 1 && !only) {
      // hint34: said once a turn; already said and nothing changed, this tap shows where.
      const note = starNote(
        told,
        look(),
        !!plan.bonusOut,
        scene.state().battle?.turn ?? -1,
        plan.gain?.bonus === 'earns',
      );
      ({ out, back, next } = note);
      if (note.skip) stage = 2;
    }
    const focus = describeHint(
      scene.state(),
      plan ? { ...plan, bonusOut: out, bonusBack: back } : plan,
      scene.lastDevice !== 'mouse',
      stage,
    );
    // hint37: a tap that says the ★ note also shows where (describeHint gives the move's focus),
    // so the board's pin and ghost show as for a second tap, and the next tap reads the same.
    if (focus?.note) stage = 2;
    if (!focus) return scene.audio.cue('invalid');
    told = next;
    scene.inspect(null);
    scene.disarm();
    if (focus.select) {
      const L = scene.legal();
      const armed = focus.select.armed ? (findLegal(L, focus.select.armed) ?? null) : null;
      const next: Selection = { unit: focus.select.unit, ability: null, armed };
      if (
        focus.select.ability &&
        targetsOf(L, focus.select.unit, focus.select.ability as never).length > 0
      )
        next.ability = focus.select.ability as never;
      scene.applySelection(next);
    } else scene.applySelection(NO_SELECTION);
    scene.hintOn = true;
    scene.render.highlight?.(focus.tiles.length ? focus.tiles : null, focus.unit);
    showHintMarks(stage === 2 ? plan : null);
    // hint9: a hero would be lost on End turn: never point at it.
    if (!focus.unit && !focus.doomed) scene.ui.highlight?.('endTurn');
    scene.missNote = focus.text;
    scene.showHelp();
    // An armed step holds the readout with its preview: the hint's line goes over it (as a
    // refused tap's note does), so the words and the ghost show together.
    if (scene.sel.armed) scene.ui.sayNote?.(focus.text);
    scene.audio.cue('select');
    if (import.meta.env.DEV) {
      scene.hintTimes.push(scene.now() - t0);
      if (scene.hintTimes.length > 50) scene.hintTimes.shift();
    }
    if (import.meta.env.DEV && scene.now() - t0 > 50)
      console.warn(`[sw:hint] suggestion took ${Math.round(scene.now() - t0)} ms`);
  }

  /**
   * Refine3 #3 (overlay3): hand the plan's step to the board, which stands a see-through copy of
   * the wright on the move's end tile, draws a thick arrow there and dims the other lit tiles.
   */
  function showHintMarks(plan: ReturnType<typeof hintPlan> | null) {
    const a = plan?.action;
    if (!a || (a.type !== 'move' && a.type !== 'ability')) {
      if (scene.hintUnit !== null) scene.render.showHint?.(null);
      scene.hintUnit = null;
      return;
    }
    const f = plan.follow;
    scene.hintUnit = a.unit;
    scene.render.showHint?.({
      unit: a.unit,
      move: a.type === 'move' ? { x: a.x, y: a.y } : null,
      target:
        a.type === 'ability'
          ? { x: a.x, y: a.y }
          : f?.type === 'ability'
            ? { x: f.x, y: f.y }
            : null,
    });
  }

  /**
   * truth18: the hero the tutorial's line is teaching now (an instruction that names and rings a
   * hero, "Tap Osric, then throw the beetle."), or null.
   */
  function cueHero(): string | null {
    const s = scene.state();
    const u = scene.cue?.dismiss === 'onAction' ? scene.cue.highlight?.unit : undefined;
    if (u && unitById(s, u)?.side === 'wright') {
      cueKept = { state: s, prev: scene.hintAfter, hero: u };
      return u;
    }
    // guard35 (panel23j-b: "Prueba con Osric", then "Prueba con Wren" on the next tap): the
    // Hint's own first tap picks the cue's hero, and picking ends a "Tap Osric" cue. The Hint
    // keeps planning for that hero until the board changes, so the same tap on the same board
    // gives the same line.
    return cueKept && cueKept.state === s && cueKept.prev === scene.hintAfter ? cueKept.hero : null;
  }
  let cueKept: { state: GameState; prev: HintPlan | null; hero: string } | null = null;

  /** Drop the Hint's outline, giving the board back to the tutorial's cue (if any). */
  function clearHint() {
    showHintMarks(null);
    if (!scene.hintOn) return;
    scene.hintOn = false;
    const h = scene.cue?.highlight;
    scene.render.highlight?.(h?.tiles ?? null, h?.unit ?? null);
    scene.ui.highlight?.(h?.hudPart ?? null);
  }

  /**
   * refine4 #2: the hinted move has played; its plan's step 2 shows without another tap. An intro
   * card that opened on this settle goes first: step 2 waits for it to close (update polls), so the
   * hint never sits under the card (integrate refine4).
   */
  function stepTwo() {
    if (!scene.hintStepTwo || scene.queue.busy) return;
    if (scene.state().battle?.phase !== 'player') {
      scene.hintStepTwo = false;
      return;
    }
    if (scene.intros?.open()) return;
    scene.hintStepTwo = false;
    if (!scene.gameInputLocked()) showHint();
  }
}
