/**
 * The idle nudge (screens2, from clarity's leftovers): when it is the player's move and nothing
 * has happened for a while, the help line says the next thing to do, once a battle. It is gentle:
 * one plain line in the readout strip and the tutorial's own charge outline on the part it names.
 * No new colour, no sound, and any tap sends it away.
 *
 * This file is the timer and the words; the HUD (hud.ts) shows the line. No DOM here.
 */
import { loadContent } from '../content';
import type { BattleState } from '../rules/types';

/** Seconds of nothing before the nudge. Long enough that a player reading the board is left alone. */
export const IDLE_SECONDS = 20;

export interface IdleNudge {
  /** Something happened (a tap, a key, a move, a new turn): the wait starts again. */
  poke(): void;
  /**
   * Count `dt` seconds while `waiting` (the player's move, nothing playing, no other line up).
   * True exactly once: on the frame the wait runs out. After that it never fires again.
   */
  tick(dt: number, waiting: boolean): boolean;
  /** The nudge has been given. */
  readonly spent: boolean;
}

export function createIdleNudge(after: number = IDLE_SECONDS): IdleNudge {
  let t = 0;
  let spent = false;
  return {
    poke() {
      t = 0;
    },
    tick(dt, waiting) {
      if (spent) return false;
      if (!waiting) {
        t = 0;
        return false;
      }
      t += dt;
      if (t < after) return false;
      spent = true;
      return true;
    },
    get spent() {
      return spent;
    },
  };
}

/**
 * The two lines are content (`text.ui.idle`, 12 words or fewer each: D-025's cue budget); these
 * stand in for a pack without them.
 */
const WORDS: Readonly<{ act: string; end: string }> = loadContent().text.ui?.idle ?? {
  act: 'Tap a wright to move or act. End turn when you’re done.',
  end: 'Your wrights have all acted. Tap End turn.',
};

export interface IdleLine {
  text: string;
  /** What the line points at: the wright cards, or End turn. */
  part: 'wrights' | 'endTurn';
}

/** What to say: a wright can still act, or they are all done and the turn wants ending. */
export function idleLine(b: Pick<BattleState, 'units'>, mouse = false): IdleLine {
  const canAct = b.units.some((u) => u.side === 'wright' && !u.acted && !u.frozen);
  const text = canAct ? WORDS.act : WORDS.end;
  return {
    // A mouse player reads "Click" (as the tutorial lines do).
    text: mouse ? text.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click') : text,
    part: canAct ? 'wrights' : 'endTurn',
  };
}
