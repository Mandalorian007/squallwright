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
  type Moment,
  NO_UI,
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
  /** True when no cue will ever show again (the battle that teaches was won once). */
  readonly finished: boolean;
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
    return {
      id: def.id,
      text: content.text?.[def.id] ?? CUE_TEXT[def.id],
      ...(highlight && Object.keys(highlight).length ? { highlight } : {}),
      dismiss: def.dismiss,
    };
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
      if (progress.finished) return null;
      const battle = state.battle;
      if (!battle || battle.mapId !== content.mapId) return null;
      const m: Moment = { state, battle, events, ui };
      last = m;
      // Won: the lesson is learned, and no cue shows again. Lost (D-030a): the battle that
      // teaches is played again from its start, so the line goes quiet but the cues not yet seen
      // are still to come.
      if (battle.phase === 'won') {
        finish();
        return null;
      }
      if (battle.phase === 'lost') {
        active = null;
        queue = [];
        return null;
      }

      // 1. Is the cue on screen done? Notes go on any dispatched action; instructions when done.
      if (active) {
        const gone =
          active.def.dismiss === 'onTap'
            ? events.length > 0
            : (active.def.done?.(m, active.cue) ?? true);
        if (gone) active = null;
      }

      // 2. Things the player already did need no telling.
      for (const def of CUES) {
        if (!seen.has(def.id) && def.learned?.(m) && active?.def !== def) markSeen(def.id);
      }

      // 3. Queue what this moment triggers, once each, in teaching order.
      for (const def of CUES) {
        if (seen.has(def.id) || active?.def === def) continue;
        if (queue.some((p) => p.def === def)) continue;
        if (!def.when(m)) continue;
        queue.push({ def, cue: def.kind === 'event' ? build(def, m) : null });
      }
      queue.sort((a, b) => CUES.indexOf(a.def) - CUES.indexOf(b.def));

      // 4. Show the next one if the line is free.
      advance(m);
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
    get taught() {
      return progress.finished || (!active && CUES.every((d) => seen.has(d.id)));
    },
    progress() {
      return { version: 1, seen: [...seen], finished: progress.finished };
    },
    reset() {
      seen = new Set();
      active = null;
      queue = [];
      progress = emptyProgress();
      opts.onProgress?.(progress);
    },
  };
}
