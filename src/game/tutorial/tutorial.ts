// The in-battle tutorial (D-014): Millrace teaches the game in play, one line at a time, with no
// separate mode and no timers. The scene calls `step` after every dispatch (with its events) and
// after every selection or preview change (with no events); `step` answers with the one cue to
// show, or null. Pure: no DOM, GPU or engine. Progress is plain JSON (progress.ts).

import type { GameEvent, GameState, MapId } from '../../rules/types';
import {
  CUE_TEXT,
  CUES,
  type CueDef,
  type CueHighlight,
  type CueId,
  cueWords,
  type Lesson,
  type Moment,
  NO_UI,
  PRACTICE_AIM_TEXT,
  type TutorialCue,
  type TutorialUi,
} from './cues';
import { emptyProgress, type TutorialProgress } from './progress';

/** What the tutorial teaches with: the map it runs on and the words it says. */
export interface TutorialContent {
  /** The battle that teaches. Every other map gets no cues. */
  mapId: MapId;
  /** Per-cue text overrides (content/text.json, once it has a `tutorial` section). */
  text?: Partial<Record<CueId, string>>;
}

export const DEFAULT_TUTORIAL: TutorialContent = { mapId: 'millrace' };

export interface TutorialOptions {
  /** Progress loaded from the save store (`loadProgress`). Default: a fresh start. */
  progress?: TutorialProgress;
  /** Called whenever the progress changes, to save it (`saveProgress`). */
  onProgress?: (progress: TutorialProgress) => void;
}

export interface Tutorial {
  /**
   * Feed one moment: the state now, the events that led to it (empty for a UI-only change) and
   * the scene's selection and preview. Returns the cue to show (the same object while it stays
   * up), or null. Call it after the events have played, so the line matches the board.
   */
  step(state: GameState, events: readonly GameEvent[], ui?: TutorialUi): TutorialCue | null;
  /** The cue on screen, or null. */
  readonly active: TutorialCue | null;
  /** The player tapped the help line: an `onTap` cue goes and the next one (if any) comes up. */
  tap(): TutorialCue | null;
  /** True once the first battle (lesson 1) was won: its cues never show again. */
  readonly finished: boolean;
  /** onboard13: the lesson this battle teaches (0 until the first step with a battle). */
  readonly lesson: Lesson;
  /**
   * True once the line is free and every cue has been shown (or learned), or the tutorial is
   * finished: the battle can show its own cards now (refine3 #7, intro cards after the last cue).
   */
  readonly taught: boolean;
  /** A copy of the progress, for saving. */
  progress(): TutorialProgress;
  /** Forget every cue and the finished flag (the settings' "replay the tutorial"). */
  reset(): void;
}

interface Pending {
  def: CueDef;
  /** Built when an `event` cue fires, so its highlight is the moment it fired. */
  cue: TutorialCue | null;
}

export function createTutorial(
  content: TutorialContent = DEFAULT_TUTORIAL,
  opts: TutorialOptions = {},
): Tutorial {
  let progress: TutorialProgress = opts.progress
    ? { version: 1, seen: [...opts.progress.seen], finished: opts.progress.finished }
    : emptyProgress();
  let seen = new Set(progress.seen);
  let active: { def: CueDef; cue: TutorialCue } | null = null;
  let queue: Pending[] = [];
  let last: Moment | null = null;
  /** calm16: the last step saw the calm opening turn (R-10.1b). */
  let wasCalm = false;
  /**
   * onboard13: the lesson is fixed on the first step with a battle, from the progress as it was
   * then: lesson 1 on the battle that teaches (until won), then 2 (Osric), then 3 (Hesper), each
   * in the next battle after the last one's line showed. Then none.
   */
  let lesson: Lesson | null = null;
  const lessonFor = (mapId: MapId): Lesson => {
    if (!progress.finished) return mapId === content.mapId ? 1 : 0;
    if (!seen.has('throwPick') && !seen.has('throwAim')) return 2;
    if (!seen.has('lancePick') && !seen.has('lanceAim')) return 3;
    return 0;
  };
  /** pace17: the calm opening turn runs only its practice cues; every other turn, the rest. */
  let calmNow = false;
  const mine = (def: CueDef) => def.lesson === lesson && !!def.calm === calmNow;

  const changed = () => {
    progress = { version: 1, seen: [...seen], finished: progress.finished };
    opts.onProgress?.(progress);
  };
  const markSeen = (id: CueId) => {
    if (seen.has(id)) return;
    seen.add(id);
    changed();
  };

  const build = (def: CueDef, m: Moment): TutorialCue => {
    const highlight: CueHighlight | undefined = def.highlight?.(m);
    const about = m.battle.units.find((u) => u.id === highlight?.unit)?.def;
    return {
      id: def.id,
      text: cueWords(content.text?.[def.id] ?? CUE_TEXT[def.id], about),
      ...(highlight && Object.keys(highlight).length ? { highlight } : {}),
      dismiss: def.dismiss,
    };
  };

  /**
   * tidy18: the active cue's step on this moment (a practice line once its hero is picked). A
   * new cue object only when its step changes, so the scene sees the change and nothing else.
   */
  const restep = (m: Moment) => {
    if (!active?.def.step) return;
    const step = active.def.step(m);
    if (step === active.cue.step) return;
    const base = build(active.def, m);
    const aim = PRACTICE_AIM_TEXT[active.def.id];
    const text = step === 'aim' && aim ? aim : base.text;
    const { step: _old, ...rest } = active.cue;
    active = { def: active.def, cue: { ...rest, text, ...(step ? { step } : {}) } };
  };

  /** Bring the next still-relevant queued cue up, if nothing is showing. */
  const advance = (m: Moment) => {
    while (!active && queue.length) {
      const next = queue.shift() as Pending;
      if (seen.has(next.def.id)) continue;
      if (next.def.kind === 'state') {
        if (next.def.learned?.(m)) {
          markSeen(next.def.id);
          continue;
        }
        if (!next.def.when(m)) continue; // stale: may fire again later
      }
      active = { def: next.def, cue: next.cue ?? build(next.def, m) };
      markSeen(next.def.id);
    }
  };

  const finish = () => {
    active = null;
    queue = [];
    if (!progress.finished) {
      progress = { version: 1, seen: [...seen], finished: true };
      opts.onProgress?.(progress);
    }
  };

  return {
    step(state, events, ui = NO_UI) {
      const battle = state.battle;
      if (!battle) return null;
      if (lesson === null) lesson = lessonFor(battle.mapId);
      if (lesson === 0) return null;
      // calm16: the Ready tap that ends the calm opening teaches nothing yet: its events don't
      // count as having ended a turn, so the End turn line still comes on turn 2.
      const fromCalm = wasCalm && !battle.calm;
      wasCalm = battle.calm === true;
      const m: Moment = { state, battle, events: fromCalm ? [] : events, ui, lesson };
      last = m;
      // Won: the lesson is learned, and no cue shows again. Lost (D-030a): the battle that
      // teaches is played again from its start, so the line goes quiet but the cues not yet seen
      // are still to come.
      if (battle.phase === 'won') {
        if (lesson === 1) finish();
        else {
          active = null;
          queue = [];
        }
        return null;
      }
      if (battle.phase === 'lost') {
        active = null;
        queue = [];
        return null;
      }
      // calm16 (R-10.1b): the calm opening turn has no Drowned to teach with. The lesson waits
      // for turn 2 (nothing is marked learned meanwhile); the battle's own line says "They rise
      // next turn". pace17 (R-10.1c): except a practice target's cues (`CueDef.calm`), the only
      // ones that run on the calm turn. Leaving it drops whatever practice line was up.
      calmNow = battle.calm === true;
      if (fromCalm) {
        active = null;
        queue = [];
      }

      // 1. Is the cue on screen done? Notes go on any dispatched action; instructions when done.
      if (active) {
        // onboard13: a note also goes when the player picks a hero (they read it and moved on;
        // it would otherwise sit over the picked hero's own line).
        const gone =
          active.def.dismiss === 'onTap'
            ? events.length > 0 || ui.selection.unit !== null
            : (active.def.done?.(m, active.cue) ?? true);
        if (gone) active = null;
        // guide17: a cue whose hero no longer has a move that helps goes, unseen (it comes back
        // when it holds again), so "Tap Osric" never outlives Osric's last good throw.
        else if (active.def.holds && !active.def.holds(m, active.cue)) {
          const def = active.def;
          active = null;
          seen.delete(def.id);
          changed();
        }
      }

      // 2. Things the player already did need no telling.
      for (const def of CUES) {
        if (!mine(def)) continue;
        if (!seen.has(def.id) && def.learned?.(m) && active?.def !== def) markSeen(def.id);
      }

      // 3. Queue what this moment triggers, once each, in teaching order.
      for (const def of CUES) {
        if (!mine(def) || seen.has(def.id) || active?.def === def) continue;
        if (queue.some((p) => p.def === def)) continue;
        if (!def.when(m)) continue;
        queue.push({ def, cue: def.kind === 'event' ? build(def, m) : null });
      }
      queue.sort((a, b) => CUES.indexOf(a.def) - CUES.indexOf(b.def));

      // 4. Show the next one if the line is free.
      advance(m);
      restep(m);
      return active?.cue ?? null;
    },
    get active() {
      return active?.cue ?? null;
    },
    tap() {
      if (active?.def.dismiss === 'onTap') {
        active = null;
        if (last) advance(last);
      }
      return active?.cue ?? null;
    },
    get finished() {
      return progress.finished;
    },
    get lesson() {
      return lesson ?? 0;
    },
    get taught() {
      return progress.finished || (!active && CUES.every((d) => d.lesson !== 1 || seen.has(d.id)));
    },
    progress() {
      return { version: 1, seen: [...seen], finished: progress.finished };
    },
    reset() {
      seen = new Set();
      active = null;
      queue = [];
      lesson = null;
      progress = emptyProgress();
      opts.onProgress?.(progress);
    },
  };
}
