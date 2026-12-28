/**
 * The Hint button (D-032): its plan, the two-tap reveal (ring the hero, then show where), the
 * ghost and arrow on the board, and step 2 of a hinted move.
 */

import { hintOutlook, hintPlan } from '../../game/controller';
import { describeHint } from '../../ui/hint';
import { findLegal, NO_SELECTION, type Selection, targetsOf, unitById } from '../battle-model';
import type { BattleCore } from './core';

export function mountHint(scene: BattleCore): void {
  scene.showHint = showHint;
  scene.showHintMarks = showHintMarks;
  scene.clearHint = clearHint;
  scene.stepTwo = stepTwo;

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
   * of turn 1. It is read again each turn, every "Try X" carries it while
   * it holds, and when the ★ comes back into reach the next "Try X" says so, once.
   */
  let told: 'out' | 'back' | null = null;
  let lookedAt = -1;
  let outlook: boolean | null = null;
  /** Read once a turn, at its first "Try X": a playout costs a few plans, and the turn's own
   *  steps (the Hint's, followed) lead where that reading already went. */
  const look = (): boolean | null => {
    const turn = scene.state().battle?.turn ?? -1;
    if (turn !== lookedAt) {
      lookedAt = turn;
      outlook = hintOutlook(scene.rules, scene.state(), scene.hintAfter);
    }
    return outlook;
  };

  // ---- the Hint (D-032, lane help) -------------------------------------------------------------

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
    const plan = hintPlan(scene.rules, scene.state(), scene.hintAfter, cueHero());
    scene.hintShown = plan;
    // flow15: the first tap rings the hero; the second (or a tap with that hero already picked,
    // or step 2 of a hinted move) shows where. It never arms: the player taps and confirms.
    const hero = plan?.kind === 'step' ? (plan.action as { unit?: string } | null)?.unit : null;
    const stage: 1 | 2 =
      hero && (scene.hintHero === hero || scene.sel.unit === hero || plan?.part === 2) ? 2 : 1;
    scene.hintHero = hero ?? null;
    let out = false;
    let back = false;
    if (plan?.kind === 'step' && stage === 1 && !cueHero()) {
      const o = look();
      // No reading (the playout ran out of plans, or did not win): the planner's own "no safe
      // way", said once.
      out = o === true || (o === null && !!plan.bonusOut && told !== 'out');
      back = o === false && told === 'out';
    }
    const focus = describeHint(
      scene.state(),
      plan ? { ...plan, bonusOut: out, bonusBack: back } : plan,
      scene.lastDevice !== 'mouse',
      stage,
    );
    if (!focus) return scene.audio.cue('invalid');
    if (out) told = 'out';
    else if (back) told = 'back';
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
    if (scene.cue?.dismiss !== 'onAction') return null;
    const u = scene.cue.highlight?.unit;
    return u && unitById(scene.state(), u)?.side === 'wright' ? u : null;
  }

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
