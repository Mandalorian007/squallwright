// The tutorial's cues: what each one says, when it fires and when it is done. Pure: it reads the
// rules' state and events and the scene's selection and preview, nothing else.
//
// Order matters: when several cues trigger at once they queue in this order, and the tutorial
// shows one at a time (D-014).

import { intentTiles as rulesIntentTiles } from '../../rules/drowned';
import type { Ctx } from '../../rules/state';
import type {
  AlmanacCard,
  BattleState,
  Coord,
  GameEvent,
  GameState,
  Preview,
  Unit,
  UnitId,
} from '../../rules/types';

/**
 * The five cues that teach the casual rules (D-032): pick a hero, move, use an ability, read the
 * Drowned's attacks, end the turn. Hint and Undo are named once each, inside them.
 */
export type LiveCueId = 'select' | 'move' | 'ability' | 'intents' | 'endTurn';

/**
 * Cues cut by D-032 (deploy is automatic, the rest is taught by the board and the how-to). The
 * ids stay so callers that map words onto cue ids keep compiling; none of them ever fires.
 */
export type RetiredCueId =
  | 'deploy'
  | 'glass'
  | 'almanac'
  | 'spawns'
  | 'preview'
  | 'push'
  | 'chain'
  | 'friendlyFire'
  | 'blocked'
  | 'forecast';

export type CueId = LiveCueId | RetiredCueId;

export type HudPart = 'almanac' | 'glass' | 'endTurn' | 'abilities' | 'forecast';

export interface CueHighlight {
  tiles?: Coord[];
  unit?: UnitId;
  hudPart?: HudPart;
}

/** One line of help (D-014: at most one on screen). */
export interface TutorialCue {
  id: CueId;
  /** Plain words, sentence case, short. */
  text: string;
  highlight?: CueHighlight;
  /**
   * `onTap`: a note. It goes when the player taps it, or when they do anything that changes the
   * board (a dispatched action). `onAction`: an instruction. It goes when the player does it.
   */
  dismiss: 'onAction' | 'onTap';
}

/** The selection and preview the scene shows, mirrored into `step`. */
export interface TutorialUi {
  selection: { unit: UnitId | null; ability: string | null };
  /** The preview on screen: an ability target's `previewAction`, or null. */
  preview: Preview | null;
}

export const NO_UI: TutorialUi = { selection: { unit: null, ability: null }, preview: null };

/** Everything a cue may look at on one step. */
export interface Moment {
  state: GameState;
  battle: BattleState;
  events: readonly GameEvent[];
  ui: TutorialUi;
}

export const CUE_TEXT: Record<LiveCueId, string> = {
  select: 'Tap a hero to pick them.',
  move: 'Tap a lit tile to move; Undo takes back anything.',
  ability: 'Tap an ability, then a target, then tap again to do it.',
  intents: 'Red badges show where the Drowned will strike, so guard the houses.',
  endTurn: "Tap End turn when you're done, or Hint if you're stuck.",
};

export interface CueDef {
  id: LiveCueId;
  dismiss: TutorialCue['dismiss'];
  /**
   * `state`: about how the board is now. Re-checked when it reaches the front of the queue and
   * dropped (still unseen) if it no longer holds. `event`: about something that just happened;
   * it keeps its place in the queue and its highlight from the moment it fired.
   */
  kind: 'state' | 'event';
  /** Fires the cue (once ever) when it holds. */
  when(m: Moment): boolean;
  /** onAction cues: the player did what it asked (`cue` is the one on screen). */
  done?(m: Moment, cue: TutorialCue): boolean;
  /** The player already did this without being told: mark it seen and never show it. */
  learned?(m: Moment): boolean;
  highlight?(m: Moment): CueHighlight | undefined;
}

// ---- Helpers ----

const wrights = (b: BattleState): Unit[] => b.units.filter((u) => u.side === 'wright');
const unitById = (b: BattleState, id: UnitId | null): Unit | undefined =>
  id === null ? undefined : b.units.find((u) => u.id === id);
const selectedWright = (m: Moment): Unit | undefined => {
  const u = unitById(m.battle, m.ui.selection.unit);
  return u?.side === 'wright' ? u : undefined;
};
const tileKind = (b: BattleState, x: number, y: number) =>
  x >= 0 && y >= 0 && x < b.width && y < b.height ? b.tiles[y * b.width + x]?.kind : undefined;
/** The player chose another wright (or none) than the one the cue is about. */
const switched = (m: Moment, cue: TutorialCue) =>
  m.ui.selection.unit !== (cue.highlight?.unit ?? null);
const isPlayer = (m: Moment) => m.battle.phase === 'player';
const has = (events: readonly GameEvent[], type: GameEvent['type']) =>
  events.some((e) => e.type === type);
const stepped = (events: readonly GameEvent[], step: string) =>
  events.some((e) => e.type === 'step' && e.step === step);
const uniq = (cs: Coord[]): Coord[] => {
  const seen = new Set<string>();
  return cs.filter((c) => {
    const k = `${c.x},${c.y}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/**
 * The tiles a Drowned's intent will hit (what the board draws in signal orange). The rules work
 * them out (`intentTiles` in rules/drowned.ts), so a two-tile boss's line starts at the right
 * edge of its footprint and a chain thrown both ways marks both, exactly as the attack resolves.
 */
export function intentTiles(b: BattleState, u: Unit): Coord[] {
  if (!u.intent) return [];
  // The rules' tile maths reads the battle only (bounds and footprints), never the content.
  const ctx: Ctx = { c: NO_CONTENT, s: b, ev: [] };
  return rulesIntentTiles(ctx, u.intent, u, u);
}
const NO_CONTENT = Object.freeze({}) as Ctx['c'];

const threats = (b: BattleState) =>
  b.units
    .filter((u) => u.side === 'drowned' && u.intent)
    .map((u) => ({ unit: u, tiles: intentTiles(b, u) }));

/** The tiles a weather card touches. */
export function cardTiles(b: BattleState, card: AlmanacCard): Coord[] {
  if (card.kind === 'squall') return card.marks.map((c) => ({ x: c.x, y: c.y }));
  const out: Coord[] = [];
  for (const band of card.bands) {
    if (card.axis === 'row') for (let x = 0; x < b.width; x++) out.push({ x, y: band });
    else if (card.axis === 'col') for (let y = 0; y < b.height; y++) out.push({ x: band, y });
  }
  return out;
}

// ---- The cues, in teaching order ----

export const CUES: readonly CueDef[] = [
  {
    id: 'select',
    dismiss: 'onAction',
    kind: 'state',
    when: (m) =>
      isPlayer(m) &&
      m.ui.selection.unit === null &&
      wrights(m.battle).some((u) => !u.acted && !u.frozen),
    done: (m) => selectedWright(m) !== undefined,
    learned: (m) => selectedWright(m) !== undefined || has(m.events, 'move'),
    highlight: (m) => {
      const u = wrights(m.battle).find((w) => !w.acted && !w.frozen);
      return u ? { unit: u.id } : undefined;
    },
  },
  {
    id: 'move',
    dismiss: 'onAction',
    kind: 'state',
    when: (m) => {
      const u = selectedWright(m);
      return isPlayer(m) && !!u && !u.moved && m.ui.selection.ability === null;
    },
    done: (m, cue) => has(m.events, 'move') || m.ui.selection.ability !== null || switched(m, cue),
    learned: (m) => has(m.events, 'move'),
    highlight: (m) => {
      const u = selectedWright(m);
      return u ? { unit: u.id } : undefined;
    },
  },
  {
    id: 'ability',
    dismiss: 'onAction',
    kind: 'state',
    // After a move, or once an ability is chosen (the scene picks a lone one itself): aim it,
    // then tap the target again. The line stays up through the preview, until the ability lands.
    when: (m) => {
      const u = selectedWright(m);
      return isPlayer(m) && !!u && !u.acted && (u.moved || m.ui.selection.ability !== null);
    },
    done: (m, cue) => has(m.events, 'cast') || switched(m, cue),
    learned: (m) => has(m.events, 'cast'),
    highlight: (m) => {
      const u = selectedWright(m);
      return { hudPart: 'abilities', ...(u ? { unit: u.id } : {}) };
    },
  },
  {
    id: 'intents',
    dismiss: 'onTap',
    kind: 'state',
    // Once the player has done something (or on turn 2): the attacks are the lesson, but a
    // first-timer learns faster with a hero already in hand.
    when: (m) =>
      isPlayer(m) &&
      threats(m.battle).length > 0 &&
      (m.battle.turn >= 2 || wrights(m.battle).some((u) => u.acted)),
    highlight: (m) => {
      const ts = threats(m.battle);
      const onHouse = ts.find((t) => t.tiles.some((c) => tileKind(m.battle, c.x, c.y) === 'house'));
      return { unit: (onHouse ?? ts[0])?.unit.id, tiles: uniq(ts.flatMap((t) => t.tiles)) };
    },
  },
  {
    id: 'endTurn',
    dismiss: 'onAction',
    kind: 'state',
    when: (m) => {
      if (!isPlayer(m)) return false;
      // Every wright has acted, or each has at least moved and none is selected to act still.
      const ws = wrights(m.battle);
      if (ws.every((u) => u.acted || u.frozen)) return true;
      const sel = selectedWright(m);
      return (
        ws.some((u) => u.acted) &&
        ws.every((u) => u.acted || u.moved || u.frozen) &&
        (!sel || sel.acted)
      );
    },
    done: (m) => stepped(m.events, 'weather') || m.battle.phase !== 'player',
    learned: (m) => stepped(m.events, 'weather'),
    highlight: () => ({ hudPart: 'endTurn' }),
  },
];
