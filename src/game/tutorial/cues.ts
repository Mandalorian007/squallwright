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
 * onboard13: three short lessons, one idea each, taught through the board (research report,
 * "Onboarding works by playing, one idea at a time"):
 *   lesson 1 (the run's first battle): read the red badges, then Wren moves and Bolts, end turn;
 *   lesson 2 (the next battle): Osric's Gust throws a Drowned;
 *   lesson 3 (the one after): Hesper's Rime freezes the first in line (kit17).
 * Battle 4 on is unguided.
 */
export type LiveCueId =
  | 'select'
  | 'move'
  | 'ability'
  | 'intents'
  | 'endTurn'
  | 'throwPick'
  | 'throwAim'
  | 'lancePick'
  | 'lanceAim'
  | 'throwPractice'
  | 'boardNote'
  | 'lancePractice';

/** Which lesson a battle teaches: 0 none (unguided), 1-3 as above. */
export type Lesson = 0 | 1 | 2 | 3;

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
  /**
   * tidy18: where a practice line is once its hero is picked. `aim`: a target is in reach from
   * here, and `text` is the aim step ("Osric's Gust: tap the beetle, then Confirm."), which holds
   * the line even with the ability picked. `yield`: nothing in reach yet, so the command line
   * (where to move) speaks instead. Absent: the cue's own words, as before.
   */
  step?: 'aim' | 'yield';
}

/** The selection and preview the scene shows, mirrored into `step`. */
export interface TutorialUi {
  selection: { unit: UnitId | null; ability: string | null };
  /** The preview on screen: an ability target's `previewAction`, or null. */
  preview: Preview | null;
  /**
   * guide17 (casual panel 16: "Tap Hesper to freeze" pointed at a hero with nothing to hit): can
   * this hero do some good this turn, from here or after a move (`canHelp`, scenes/guide-truth)?
   * A cue that names a hero waits until this holds. Absent: every hero counts (tests, dev).
   */
  helps?: (unit: UnitId) => boolean;
  /** guide17: can this hero do some good from where it stands now (`helpsFromHere`)? */
  helpsHere?: (unit: UnitId) => boolean;
}

export const NO_UI: TutorialUi = { selection: { unit: null, ability: null }, preview: null };

/** Everything a cue may look at on one step. */
export interface Moment {
  state: GameState;
  battle: BattleState;
  events: readonly GameEvent[];
  ui: TutorialUi;
  /** The lesson this battle teaches (onboard13). */
  lesson: Lesson;
}

/**
 * The words. `{hero}` and `{ability}` are the hero the cue is about and that hero's ability
 * (onboard13: the line names what the board is lighting, never "a hero" or "an ability").
 */
export const CUE_TEXT: Record<LiveCueId, string> = {
  // guide17 (visual panel: "red arrows" the player never saw): named by what the board shows,
  // marks17's one red threat family (lines and tiles), so "marks", not "arrows".
  intents: 'Red marks show where the Drowned hit next.',
  select: 'Tap Wren, your lightning hero.',
  move: 'Tap a lit tile to move {hero}; Undo reverses it.',
  ability: 'Tap a lit target, then Confirm.',
  endTurn: 'Tap End turn when done, or Hint if stuck.',
  throwPick: 'Tap Osric to throw a Drowned with Gust.',
  // guide17: the hero's name leads, the ability's name second ("Bolt" read as a fourth hero).
  throwAim: "Osric's Gust: tap a marked Drowned, then Confirm.",
  lancePick: 'Tap Hesper to freeze a Drowned with Rime.',
  lanceAim: "Hesper's Rime: tap a marked Drowned, then Confirm.",
  // pace17: the calm turn's practice target (R-10.1c), one per new hero.
  throwPractice: 'Calm turn: practice. Tap Osric, then throw the beetle.',
  // truth18 (casual 22/25: a bolt from ice worked): ice never conducts (R-2.2), so it stops a
  // Bolt chain; a Bolt still strikes a unit on it. "Outlined" names the two orange outlines.
  boardNote: 'Outlined: white ice stops chains, brown rock stops throws.',
  lancePractice: 'Calm turn: practice. Tap Hesper, then freeze a beetle.',
};

/**
 * tidy18: a practice line's aim step, once its hero is picked with the beetle in reach (the
 * integrator saw "Tap Osric, then throw the beetle" still up with Osric picked). Gust and Rime
 * both take the unit itself: the player taps the beetle, then Confirm.
 */
export const PRACTICE_AIM_TEXT: Partial<Record<LiveCueId, string>> = {
  throwPractice: "Osric's Gust: tap the beetle, then Confirm.",
  lancePractice: "Hesper's Rime: tap a marked beetle, then Confirm.",
};

/** Each wright's name and ability, for the `{hero}` / `{ability}` words. */
const HERO_WORDS: Readonly<Record<string, { hero: string; ability: string }>> = {
  wren: { hero: 'Wren', ability: 'Bolt' },
  osric: { hero: 'Osric', ability: 'Gust' },
  hesper: { hero: 'Hesper', ability: 'Rime' },
};

/** Fill a cue's `{hero}` / `{ability}` for the wright it is about (or a plain fallback). */
export function cueWords(text: string, def: string | undefined): string {
  const w = def ? HERO_WORDS[def] : undefined;
  return text
    .replace(/\{hero\}/g, w?.hero ?? 'your hero')
    .replace(/\{ability\}/g, w?.ability ?? 'an ability');
}

export interface CueDef {
  id: LiveCueId;
  /** The lesson it belongs to: it only ever fires in a battle teaching that lesson. */
  lesson: 1 | 2 | 3;
  /**
   * pace17: fires only on the calm opening turn (R-10.1b), the practice turn. Every other cue
   * fires only after it.
   */
  calm?: true;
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
  /**
   * guide17: while it is on screen, does it still point at a move that helps? When this stops
   * holding (the hero it names has nothing good any more), the cue goes, unseen, and can come
   * back on a later turn. Absent: it holds until done.
   */
  holds?(m: Moment, cue: TutorialCue): boolean;
  /** tidy18: the cue's `step` on this moment (practice lines: see `TutorialCue.step`). */
  step?(m: Moment): TutorialCue['step'];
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
/** guide17: the hero can do some good this turn (always, when the scene gives no test). */
const helps = (m: Moment, u: Unit) => m.ui.helps?.(u.id) ?? true;
/** guide17: the hero can do some good from where it stands. */
const helpsHere = (m: Moment, u: Unit) => m.ui.helpsHere?.(u.id) ?? true;
const live = (u: Unit) => u.hp > 0 && !u.acted && !u.frozen;
const wrightOf = (m: Moment, def: string): Unit | undefined =>
  wrights(m.battle).find((u) => u.def === def && u.hp > 0);
const cast = (events: readonly GameEvent[], ability: string) =>
  events.some((e) => e.type === 'cast' && e.ability === ability);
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

/** The hero the select cue names: Wren (lesson 1 is hers) if she can help, else one who can. */
function selectTarget(m: Moment): Unit | undefined {
  const free = wrights(m.battle).filter((x) => !x.acted && !x.frozen && x.hp > 0);
  const w = free.find((x) => x.def === 'wren');
  if (w && helps(m, w)) return w;
  return free.find((x) => helps(m, x));
}

// ---- The cues, in teaching order ----

export const CUES: readonly CueDef[] = [
  {
    // onboard13 (audit #10): the red badges are explained before the first action, pointing at
    // one real badge (the one on a house if any), not after the first hero has already acted.
    id: 'intents',
    lesson: 1,
    dismiss: 'onTap',
    kind: 'state',
    when: (m) => isPlayer(m) && threats(m.battle).length > 0,
    highlight: (m) => {
      const ts = threats(m.battle);
      const onHouse = ts.find((t) => t.tiles.some((c) => tileKind(m.battle, c.x, c.y) === 'house'));
      const t = onHouse ?? ts[0];
      return t ? { unit: t.unit.id, tiles: uniq(t.tiles) } : undefined;
    },
  },
  {
    id: 'select',
    lesson: 1,
    dismiss: 'onAction',
    kind: 'state',
    // guide17: only while the hero it names can do some good this turn.
    when: (m) => isPlayer(m) && m.ui.selection.unit === null && selectTarget(m) !== undefined,
    done: (m) => selectedWright(m) !== undefined,
    learned: (m) => selectedWright(m) !== undefined || has(m.events, 'move'),
    // Lesson 1 is Wren's: the line names her and her figure is the one outlined.
    highlight: (m) => {
      const u = selectTarget(m);
      return u ? { unit: u.id } : undefined;
    },
    holds: (m, cue) => {
      if (m.ui.selection.unit !== null) return true;
      const u = unitById(m.battle, cue.highlight?.unit ?? null);
      return !!u && live(u) && helps(m, u);
    },
  },
  {
    id: 'move',
    lesson: 1,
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
    lesson: 1,
    dismiss: 'onAction',
    kind: 'state',
    // After a move, or once an ability is chosen (the scene picks a lone one itself): aim it,
    // then tap the target again. The line stays up through the preview, until the ability lands.
    when: (m) => {
      const u = selectedWright(m);
      // guide17: after a move only when the hero can still do some good from the new tile; the
      // command line says "can't hit a Drowned there" otherwise.
      return (
        isPlayer(m) &&
        !!u &&
        !u.acted &&
        (m.ui.selection.ability !== null || (u.moved && helpsHere(m, u)))
      );
    },
    done: (m, cue) => has(m.events, 'cast') || switched(m, cue),
    learned: (m) => has(m.events, 'cast'),
    highlight: (m) => {
      const u = selectedWright(m);
      return { hudPart: 'abilities', ...(u ? { unit: u.id } : {}) };
    },
  },
  {
    id: 'endTurn',
    lesson: 1,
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
  {
    // pace17 (casual #9: "I never learned what the white blocks are"): the board's two odd tiles,
    // named once as battle 2 opens, before its practice throw, while nothing can hurt anyone yet.
    // A tap or a pick sends it on, as every note.
    id: 'boardNote',
    lesson: 2,
    calm: true,
    dismiss: 'onTap',
    kind: 'state',
    when: (m) =>
      isPlayer(m) &&
      m.ui.selection.unit === null &&
      practiceTargets(m.battle).length > 0 &&
      m.battle.tiles.some((t) => t.kind === 'ice' || t.kind === 'rock'),
    // One of each, not every ice tile: a few marks, not a dozen (visual discipline).
    highlight: (m) => {
      const tiles: Coord[] = [];
      for (const kind of ['ice', 'rock'] as const) {
        let found: Coord | null = null;
        for (let y = 0; y < m.battle.height && !found; y++)
          for (let x = 0; x < m.battle.width && !found; x++)
            if (
              tileKind(m.battle, x, y) === kind &&
              !m.battle.units.some((u) => u.x === x && u.y === y)
            )
              found = { x, y };
        if (found) tiles.push(found);
      }
      return { tiles };
    },
  },
  ...practice(2, 'osric', 'gust', 'throwPractice'),
  ...practice(3, 'hesper', 'rime', 'lancePractice'),
  ...heroLesson(2, 'osric', 'gust', 'throwPick', 'throwAim'),
  ...heroLesson(3, 'hesper', 'rime', 'lancePick', 'lanceAim'),
];

/**
 * pace17 (casual +2: "a calm practice turn for each hero trick"): the map's practice Drowned
 * still standing on the calm opening turn (R-10.1c). None on any other turn.
 */
export const practiceTargets = (b: BattleState): Unit[] =>
  b.calm === true ? b.units.filter((u) => u.practice === true && u.hp > 0) : [];

/**
 * pace17: one line for the whole practice, the hero and the target outlined. It stays up through
 * the pick and the aim and goes when the trick lands (or another hero acts first and the target
 * is gone: then it no longer holds and is dropped unseen).
 */
function practice(lesson: 2 | 3, def: string, ability: string, id: LiveCueId): CueDef[] {
  return [
    {
      id,
      lesson,
      calm: true,
      dismiss: 'onAction',
      kind: 'state',
      when: (m) => {
        const u = wrightOf(m, def);
        return isPlayer(m) && !!u && live(u) && practiceTargets(m.battle).length > 0;
      },
      done: (m) => cast(m.events, ability) || practiceTargets(m.battle).length === 0,
      learned: (m) => cast(m.events, ability),
      // tidy18: picked, the line moves on: the aim step when the beetle is in reach from here,
      // else the command line's move line ("Tap a lit tile to move Osric.").
      step: (m) => {
        const u = selectedWright(m);
        if (u?.def !== def || !live(u)) return undefined;
        return helpsHere(m, u) ? 'aim' : 'yield';
      },
      highlight: (m) => {
        const u = wrightOf(m, def);
        return {
          ...(u ? { unit: u.id } : {}),
          tiles: practiceTargets(m.battle).map((t) => ({ x: t.x, y: t.y })),
        };
      },
    },
  ];
}

/**
 * onboard13: a later lesson is one hero's ability, in two lines. "Pick" names the hero and
 * outlines them (only while nobody is picked; picking anyone ends it). "Aim" comes whenever that
 * hero is picked and can still act, and goes when the ability lands (or another hero is picked).
 */
function heroLesson(
  lesson: 2 | 3,
  def: string,
  ability: string,
  pick: LiveCueId,
  aim: LiveCueId,
): CueDef[] {
  return [
    {
      id: pick,
      lesson,
      dismiss: 'onAction',
      kind: 'state',
      when: (m) => {
        const u = wrightOf(m, def);
        // guide17 (casual 063/064): only on a turn the hero has a good move to make.
        return isPlayer(m) && !!u && live(u) && m.ui.selection.unit === null && helps(m, u);
      },
      done: (m) => m.ui.selection.unit !== null || cast(m.events, ability),
      learned: (m) => selectedWright(m)?.def === def || cast(m.events, ability),
      highlight: (m) => {
        const u = wrightOf(m, def);
        return u ? { unit: u.id } : undefined;
      },
      holds: (m) => {
        const u = wrightOf(m, def);
        return m.ui.selection.unit !== null || (!!u && live(u) && helps(m, u));
      },
    },
    {
      id: aim,
      lesson,
      dismiss: 'onAction',
      kind: 'state',
      when: (m) => {
        const u = selectedWright(m);
        // guide17 (casual 032): "tap a marked Drowned" only where a good target is marked
        // from here; until then the command line says where to move.
        return isPlayer(m) && u?.def === def && live(u) && helpsHere(m, u);
      },
      done: (m, cue) => cast(m.events, ability) || switched(m, cue),
      learned: (m) => cast(m.events, ability),
      highlight: (m) => {
        const u = selectedWright(m);
        return { hudPart: 'abilities', ...(u ? { unit: u.id } : {}) };
      },
      holds: (m) => {
        const u = selectedWright(m);
        return u?.def !== def || helpsHere(m, u);
      },
    },
  ];
}
