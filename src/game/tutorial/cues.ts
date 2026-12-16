// The tutorial's cues: what each one says, when it fires and when it is done. Pure: it reads the
// rules' state and events and the scene's selection and preview, nothing else.
//
// Order matters: when several cues trigger at once they queue in this order, and the tutorial
// shows one at a time (D-014).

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

export type CueId =
  | 'deploy'
  | 'intents'
  | 'glass'
  | 'almanac'
  | 'spawns'
  | 'select'
  | 'move'
  | 'ability'
  | 'preview'
  | 'push'
  | 'chain'
  | 'friendlyFire'
  | 'endTurn'
  | 'blocked'
  | 'forecast';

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

export const CUE_TEXT: Record<CueId, string> = {
  deploy: 'Your wrights start on the lit tiles. Swap them if you like, then tap Begin.',
  intents: 'Orange shows where each Drowned will strike after your move. Every hit is shown first.',
  glass: 'Each house hit drops the storm-glass by one. The glass is your health for the whole run.',
  almanac: 'The Almanac shows the weather coming. It hits everyone, before the Drowned act.',
  spawns:
    'New Drowned rise on the marked tiles at the end of the turn. A wright on a mark blocks it, for 1 HP.',
  select: 'Tap a wright to choose them.',
  move: 'Tap a lit tile to move there. You can take a move back until that wright acts.',
  ability:
    'Pick an ability, then tap a target to see what it will do. Each wright acts once a turn.',
  preview: 'This is exactly what will happen. Tap the same tile again to do it.',
  push: 'Arrows show each push. A Drowned pushed into a chasm falls into the sea.',
  chain: 'Lightning runs through water and wet ground, and hits everyone on it, your wrights too.',
  friendlyFire: "Careful: this hurts your own wright. The weather doesn't pick sides.",
  endTurn: 'Done? End the turn. The weather strikes first, then the Drowned.',
  blocked: 'A wright stood on the mark, so nothing rose there.',
  forecast: 'The forecast under End turn shows what the Drowned will do if you stop now.',
};

export interface CueDef {
  id: CueId;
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

/** The tiles a Drowned's intent will hit (what the board draws in signal orange). */
export function intentTiles(u: Unit): Coord[] {
  const i = u.intent;
  if (!i) return [];
  switch (i.kind) {
    case 'melee':
      return [{ x: u.x + i.dx, y: u.y + i.dy }];
    case 'lob':
      return [{ x: i.x, y: i.y }];
    case 'flood':
      return [
        { x: i.x, y: i.y },
        { x: i.x + 1, y: i.y },
        { x: i.x, y: i.y + 1 },
        { x: i.x + 1, y: i.y + 1 },
      ];
    case 'line': {
      const d = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[i.dir];
      const out: Coord[] = [];
      for (let k = 1; k <= i.length; k++) {
        out.push({ x: u.x + (d[0] ?? 0) * k, y: u.y + (d[1] ?? 0) * k });
      }
      return out;
    }
    case 'strikes':
      return i.tiles.map((t) => ({ x: t.x, y: t.y }));
    case 'pull':
      return [];
  }
}

const threats = (b: BattleState) =>
  b.units
    .filter((u) => u.side === 'drowned' && u.intent)
    .map((u) => ({ unit: u, tiles: intentTiles(u) }));

const housesThreatened = (b: BattleState): Coord[] =>
  uniq(threats(b).flatMap((t) => t.tiles.filter((c) => tileKind(b, c.x, c.y) === 'house')));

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

/** The events a cue may read: what just happened, plus what the preview on screen shows. */
const seenEvents = (m: Moment): readonly GameEvent[] =>
  m.ui.preview ? [...m.events, ...m.ui.preview.events] : m.events;

const pushTiles = (events: readonly GameEvent[]): Coord[] =>
  uniq(events.flatMap((e) => (e.type === 'push' ? [e.from, e.to] : [])));
const chainTiles = (events: readonly GameEvent[]): Coord[] =>
  uniq(events.flatMap((e) => (e.type === 'chain' ? [e.from, e.to] : [])));
const isForcedPush = (e: GameEvent) =>
  e.type === 'push' && (e.cause === 'gust' || e.cause === 'draft' || e.cause === 'crosswind');

/** An action preview (an ability aimed), as opposed to a move hover. */
const abilityPreview = (m: Moment): Preview | null =>
  m.ui.preview && m.ui.selection.ability ? m.ui.preview : null;

// ---- The cues, in teaching order ----

export const CUES: readonly CueDef[] = [
  {
    id: 'deploy',
    dismiss: 'onAction',
    kind: 'state',
    when: (m) => m.battle.phase === 'deploy',
    done: (m) => m.battle.phase !== 'deploy',
    highlight: (m) => ({ tiles: m.battle.deploy.map((c) => ({ x: c.x, y: c.y })) }),
  },
  {
    id: 'intents',
    dismiss: 'onTap',
    kind: 'state',
    when: (m) => isPlayer(m) && threats(m.battle).length > 0,
    highlight: (m) => {
      const ts = threats(m.battle);
      const onHouse = ts.find((t) => t.tiles.some((c) => tileKind(m.battle, c.x, c.y) === 'house'));
      return { unit: (onHouse ?? ts[0])?.unit.id, tiles: uniq(ts.flatMap((t) => t.tiles)) };
    },
  },
  {
    id: 'glass',
    dismiss: 'onTap',
    kind: 'state',
    when: (m) =>
      has(m.events, 'houseHit') ||
      (isPlayer(m) &&
        (housesThreatened(m.battle).length > 0 || (m.ui.preview?.summary.housesHit ?? 0) > 0)),
    highlight: (m) => {
      const hit = m.events.flatMap((e) => (e.type === 'houseHit' ? [e.at] : []));
      const tiles = hit.length ? uniq(hit) : housesThreatened(m.battle);
      return { hudPart: 'glass', ...(tiles.length ? { tiles } : {}) };
    },
  },
  {
    id: 'almanac',
    dismiss: 'onTap',
    kind: 'state',
    when: (m) => isPlayer(m) && m.battle.almanac.current !== null,
    highlight: (m) => {
      const card = m.battle.almanac.current;
      const tiles = card ? cardTiles(m.battle, card) : [];
      return { hudPart: 'almanac', ...(tiles.length ? { tiles } : {}) };
    },
  },
  {
    id: 'spawns',
    dismiss: 'onTap',
    kind: 'state',
    when: (m) => isPlayer(m) && m.battle.spawns.some((s) => !s.hidden),
    highlight: (m) => ({
      tiles: m.battle.spawns.filter((s) => !s.hidden).map((s) => ({ x: s.x, y: s.y })),
    }),
  },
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
      return isPlayer(m) && !!u && !u.moved && !u.acted && m.ui.selection.ability === null;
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
    when: (m) => {
      const u = selectedWright(m);
      // After a move, or once an ability is chosen (the scene picks a lone one itself): aim it.
      return (
        isPlayer(m) &&
        !!u &&
        !u.acted &&
        (u.moved || m.ui.selection.ability !== null) &&
        m.ui.preview === null
      );
    },
    done: (m, cue) => m.ui.preview !== null || has(m.events, 'cast') || switched(m, cue),
    learned: (m) => abilityPreview(m) !== null || has(m.events, 'cast'),
    highlight: (m) => {
      const u = selectedWright(m);
      return { hudPart: 'abilities', ...(u ? { unit: u.id } : {}) };
    },
  },
  {
    id: 'preview',
    dismiss: 'onAction',
    kind: 'state',
    when: (m) => isPlayer(m) && abilityPreview(m) !== null,
    done: (m) => m.events.length > 0 || abilityPreview(m) === null,
  },
  {
    id: 'push',
    dismiss: 'onTap',
    kind: 'event',
    when: (m) => seenEvents(m).some(isForcedPush),
    highlight: (m) => {
      const tiles = pushTiles(seenEvents(m).filter(isForcedPush));
      return tiles.length ? { tiles } : undefined;
    },
  },
  {
    id: 'chain',
    dismiss: 'onTap',
    kind: 'event',
    when: (m) => has(seenEvents(m), 'chain'),
    highlight: (m) => {
      const tiles = chainTiles(seenEvents(m));
      return tiles.length ? { tiles } : undefined;
    },
  },
  {
    id: 'friendlyFire',
    dismiss: 'onTap',
    kind: 'event',
    when: (m) => (abilityPreview(m)?.summary.wrightDamage ?? 0) > 0,
    highlight: (m) => {
      const p = abilityPreview(m);
      const side = new Map(m.battle.units.map((u) => [u.id, u.side]));
      const hurt = (p?.events ?? []).find(
        (e) => e.type === 'damage' && side.get(e.unit) === 'wright',
      );
      return hurt?.type === 'damage' ? { unit: hurt.unit, tiles: [hurt.at] } : undefined;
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
  {
    id: 'blocked',
    dismiss: 'onTap',
    kind: 'event',
    when: (m) => has(m.events, 'spawnBlocked'),
    highlight: (m) => {
      const e = m.events.find((x) => x.type === 'spawnBlocked');
      return e?.type === 'spawnBlocked' ? { unit: e.by, tiles: [e.at] } : undefined;
    },
  },
  {
    id: 'forecast',
    dismiss: 'onTap',
    kind: 'state',
    when: (m) => isPlayer(m) && m.battle.turn >= 2,
    highlight: () => ({ hudPart: 'forecast' }),
  },
];
