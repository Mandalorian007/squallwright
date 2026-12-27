/**
 * The tutorial (D-023) and intro cards: which battle it teaches, its cue line and highlights after
 * every selection and settle, and when intro cards for new Drowned, bosses and weather open.
 * Also the tutorial's words (tutorialText, forMouse) and its progress store.
 */

import { createSaveStore } from '@thunderclap-engine/engine/save';
import {
  type CueId,
  type ProgressStore,
  type TutorialCue,
  type TutorialProgress,
  tutorialStoreOptions,
} from '../../game/tutorial';
import type { GameState, Preview } from '../../rules/types';
import { mouseWords } from '../../ui/words';
import { helpsFromHere } from '../guide-truth';
import type { BattleCore } from './core';

/** The tutorial's hands-on cues: an intro card waits while one of them is up (refine2). */
const HANDS_ON: ReadonlySet<string> = new Set(['select', 'move', 'ability']);

// ---- the tutorial (D-014, D-023) ------------------------------------------------------------

/** The tutorial's save slot, opened once per page; null where storage is unavailable. */
let tutorialStore: ProgressStore | null | undefined;
export function openTutorialStore(): ProgressStore | null {
  if (tutorialStore !== undefined) return tutorialStore;
  try {
    tutorialStore = createSaveStore<TutorialProgress>(tutorialStoreOptions());
  } catch {
    tutorialStore = null;
  }
  return tutorialStore;
}

/**
 * The words lane's tutorial ids (content `text.tutorial`) onto the tutorial's cue ids: the five
 * casual cues (D-032) and the onboard13 lessons.
 */
const TUTORIAL_WORDS: Readonly<Record<string, CueId>> = {
  selectWright: 'select',
  move: 'move',
  ability: 'ability',
  intents: 'intents',
  endTurn: 'endTurn',
  throwPick: 'throwPick',
  throwAim: 'throwAim',
  lancePick: 'lancePick',
  lanceAim: 'lanceAim',
};

/** "Tap a wright" for a finger, "Click a wright" for a mouse. */
export function forMouse(line: string): string {
  return mouseWords(line);
}

export function tutorialText(
  words: Readonly<Record<string, string>> | undefined,
): Partial<Record<CueId, string>> {
  const out: Partial<Record<CueId, string>> = {};
  if (!words) return out;
  for (const [id, cue] of Object.entries(TUTORIAL_WORDS)) {
    const line = words[id];
    if (typeof line === 'string' && line) out[cue] = line;
  }
  return out;
}

export function mountTutorial(scene: BattleCore): void {
  scene.stepTutorial = stepTutorial;
  scene.showCue = showCue;
  scene.checkIntros = checkIntros;

  /** refine2 (words5): a card the first time each kind of Drowned or boss is on the board. */
  scene.intros = null;
  /** The battle began with the tutorial still to teach. */
  scene.taught = false;
  /** Millrace's teaching (null off it, in bot runs, situations and the daily). */
  scene.tutorial = null;
  scene.cue = null;

  /**
   * Feed the tutorial one moment: after every selection change (no events) and after every
   * dispatch has played (its events), never mid-playback. The line and the outlines follow.
   */
  function stepTutorial(preview: Preview | null) {
    if (!scene.tutorial) return;
    const events = scene.settledEvents;
    scene.settledEvents = [];
    if (scene.queue.busy) return;
    const s = scene.state();
    const next = scene.tutorial.step(s, events, {
      selection: { unit: scene.sel.unit, ability: scene.sel.ability },
      preview,
      // guide17: a cue names a hero only when that hero has a move that helps.
      helps: (u) => scene.canHelpNow(s, u),
      helpsHere: (u) => helpsFromHere(scene.rules, s, u),
    });
    showCue(next);
  }

  function showCue(next: TutorialCue | null) {
    if (next === scene.cue) return;
    scene.cue = next;
    if (!next && !scene.queue.busy) {
      const s = scene.state();
      if (s.battle?.phase === 'player') checkIntros(s);
    }
    scene.cueFresh = true;
    scene.hintOn = false;
    scene.showHintMarks(null);
    const h = scene.cue?.highlight;
    scene.render.highlight?.(h?.tiles ?? null, h?.unit ?? null);
    scene.ui.highlight?.(h?.hudPart ?? null);
  }

  /**
   * Intro cards for new Drowned, bosses and weather (words5, refine3 #7). The battle the tutorial
   * teaches holds them through its hands-on cues (refine2: a card over the first cues buried the
   * lesson), then shows them there, so a kind is introduced the first time it is on the board
   * (critic2, harden5 #2: the beetle card came one battle late). Turn 3 also counts, for a cue
   * whose moment never comes. At most two cards a player turn, back to back, the most urgent
   * first (intros.check; final5, critic5 #1).
   */
  function checkIntros(s: GameState) {
    if (!scene.intros) return;
    const phase = s.battle?.phase;
    // uxa11y #1 (P0): won or lost, no card is due; one up or queued goes, never over the result.
    if (phase === 'won' || phase === 'lost') {
      scene.intros.flush();
      return;
    }
    // teach5 (critic4 #2): the taught battle holds its Drowned cards only through the hands-on
    // lessons (pick, move, act), never a battle late. polish9: the weather is never held. Its card
    // opens at the turn's start, before the first tap (input waits for it), so the lesson starts
    // after it, never under it, and the player knows the weather before it strikes. (Held with
    // the rest, it slipped to after the first cast.)
    const handsOn =
      scene.taught &&
      scene.tutorial &&
      !scene.tutorial.taught &&
      scene.cue &&
      HANDS_ON.has(scene.cue.id) &&
      (s.battle?.turn ?? 0) < 3;
    // onboard13 (audit #9, research "start gameplay at launch"): the first battle opens with no
    // card at all. Its Drowned are taught by the red-badge line (taughtHere at the start) and its
    // weather by the board's own "Now: Rain" ribbon; the weather's card waits for a later battle,
    // when the heroes it names have been met. fix25b (panel23c: "show the Rain card in B1"): the
    // first battle's weather card waits only through the calm turn and the hands-on lesson, then
    // opens at the next turn's start, so the rain is taught in the battle it falls in.
    const lessonTurn = (s.battle?.turn ?? 0) < 3;
    scene.intros.hold(
      scene.taught
        ? (kind) => !!handsOn || (kind.startsWith('weather:') && lessonTurn)
        : handsOn
          ? (kind) => !kind.startsWith('weather:')
          : null,
    );
    // intro10 (critic9 P1): a new turn's card opens the moment the Drowned turn settles, before
    // the hero bar takes a tap. It used to wait 0.6 s for the "Your turn" sweep, which the beat9
    // stage can queue behind a callout, so the card came ~1.9 s after the ribbon with the bar
    // live. An open card hides the ribbon (floaters' CSS), so the card stands in place of it.
    // hud8 (critic8): never between a player's picks. A card opens at the turn's start (input
    // waits for it) or after an action settles with nobody picked; with a wright picked or an
    // ability aimed it waits for the next settle, or the next turn.
    if (scene.sel.unit !== null && !scene.intros.open()) return;
    scene.intros.check(s);
    // The weather's own card names it: the "Now: <weather>" ribbon would only cover the card.
    if (
      scene.weatherRibbonKind &&
      scene.intros.kinds().includes(`weather:${scene.weatherRibbonKind}`)
    ) {
      scene.weatherRibbonKind = null;
      scene.weatherRibbonIn = 0;
    }
  }
}
