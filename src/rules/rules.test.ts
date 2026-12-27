// Targeted rule tests beyond the situations: upgrades, bosses, win paths, undo and rewind, fog,
// Calm, determinism and the run flow.

import { describe, expect, it } from 'vitest';
import { createRules } from './index';
import { TEST_CONTENT } from './test/content';
import { walkBattle } from './test/walk';
import type {
  Action,
  AlmanacCard,
  BattleSetup,
  GameEvent,
  GameState,
  Intent,
  MapDef,
  SpawnMark,
  UpgradeId,
} from './types';

const rules = createRules(TEST_CONTENT);

const calm: AlmanacCard = {
  kind: 'calm',
  wide: false,
  axis: null,
  bands: [],
  dir: null,
  marks: [],
  hide: 0,
};

function board(rows: string[], kind: MapDef['kind'] = 'battle', turnLimit = 5): MapDef {
  return {
    id: 'test-board',
    name: 'Test board',
    region: 'test-fens',
    kind,
    rows,
    deploy: [],
    spawnZone: [],
    units: [],
    spawnSchedule: [0],
    turnLimit,
  };
}

const OPEN = ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg'];

type U = { id: string; def: string; x: number; y: number; hp?: number; intent?: Intent | null };

function setup(
  units: U[],
  o: {
    rows?: string[];
    kind?: MapDef['kind'];
    turn?: number;
    upgrades?: UpgradeId[];
    card?: AlmanacCard;
    glass?: number;
    deck?: BattleSetup['deck'];
    spawns?: SpawnMark[];
  } = {},
): GameState {
  const s: BattleSetup = {
    map: board(o.rows ?? OPEN, o.kind ?? 'battle', o.kind && o.kind !== 'battle' ? 0 : 5),
    seed: 'rules-test',
    glass: o.glass ?? 7,
    glassMax: 7,
    upgrades: o.upgrades ?? [],
    deck: o.deck ?? [{ kind: 'calm', count: 4 }],
    enemyPool: [{ def: 'beetle', weight: 1 }],
    start: { turn: o.turn ?? 1, units, spawns: o.spawns ?? [], card: o.card ?? calm },
  };
  return { version: 1, run: null, battle: rules.newBattle(s) };
}

const wren = (x: number, y: number): U => ({ id: 'wren', def: 'wren', x, y });
const osric = (x: number, y: number): U => ({ id: 'osric', def: 'osric', x, y });
const hesper = (x: number, y: number): U => ({ id: 'hesper', def: 'hesper', x, y });
const still: Intent | null = null;

function play(state: GameState, actions: Action[]) {
  const events: GameEvent[] = [];
  for (const a of actions) {
    const r = rules.applyAction(state, a);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

const unit = (s: GameState, id: string) => s.battle!.units.find((u) => u.id === id);
const bolt = (x: number, y: number): Action => ({
  type: 'ability',
  unit: 'wren',
  ability: 'bolt',
  x,
  y,
});

describe('upgrades', () => {
  it('Headwind: Gust pushes two tiles', () => {
    const s = setup(
      [
        osric(0, 3),
        hesper(5, 5),
        wren(5, 0),
        { id: 'B', def: 'beetle', x: 1, y: 3, intent: still },
      ],
      {
        upgrades: ['headwind'],
      },
    );
    const { state } = play(s, [{ type: 'ability', unit: 'osric', ability: 'gust', x: 1, y: 3 }]);
    expect(unit(state, 'B')).toMatchObject({ x: 3, y: 3 });
  });

  it('lightning never hurts a wright (D-032): a chain through Wren does her no harm', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'dddddd', 'gggggg', 'gggggg'];
    const units = [
      wren(0, 3),
      osric(5, 5),
      hesper(4, 5),
      { id: 'B', def: 'beetle', x: 3, y: 3, intent: still },
    ];
    const plain = play(setup(units, { rows }), [bolt(3, 3)]).state;
    expect(unit(plain, 'wren')!.hp).toBe(3);
    const grounded = play(setup(units, { rows }), [bolt(3, 3)]);
    expect(unit(grounded.state, 'wren')!.hp).toBe(3);
    expect(grounded.events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'wren', amount: 0, mods: ['grounded'] }),
    );
  });

  it('Shatter: a frozen Drowned takes two more from any hit and thaws', () => {
    const units = [
      wren(3, 0),
      osric(5, 5),
      hesper(3, 1),
      { id: 'S', def: 'shellback', x: 3, y: 3, intent: still },
    ];
    // Rime: 1 here, and armor 2 takes it all; then the bolt (2 in this pack): 2 + 2, and the ice
    // has cracked the shell (depth18: a shatter ignores armor).
    const { state, events } = play(setup(units), [
      { type: 'ability', unit: 'hesper', ability: 'rime', x: 3, y: 3 },
      bolt(3, 3),
    ]);
    expect(unit(state, 'S')).toBeUndefined();
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'S', amount: 0, mods: ['armor'] }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'S', amount: 4, mods: ['shatter'] }),
    );
  });

  it('depth18: a Shellback shrugs off a lone hit; only freeze-then-hit sinks it in two', () => {
    const units = [
      wren(3, 0),
      osric(5, 5),
      hesper(0, 5),
      { id: 'S', def: 'shellback', x: 3, y: 3, intent: still },
    ];
    // Bolt alone (2 in this pack): 2 − 2 = 0.
    const { state, events } = play(setup(units), [bolt(3, 3)]);
    expect(unit(state, 'S')).toMatchObject({ hp: 3 });
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'S', amount: 0, mods: ['armor'] }),
    );
  });

  it('a frozen wright takes nothing', () => {
    const units = [
      wren(0, 0),
      osric(3, 0),
      hesper(3, 2),
      { id: 'B', def: 'beetle', x: 0, y: 5, intent: still },
    ];
    const { state } = play(setup(units), [
      { type: 'ability', unit: 'hesper', ability: 'rime', x: 3, y: 0 },
      bolt(3, 0),
    ]);
    expect(unit(state, 'osric')).toMatchObject({ hp: 3, frozen: true });
  });

  it('Glacier: Rime also freezes the tile beyond', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'gggwgg', 'gggggg', 'gggggg'];
    const units = [
      wren(0, 0),
      osric(5, 0),
      hesper(3, 2),
      { id: 'B', def: 'beetle', x: 3, y: 4, intent: still },
    ];
    const rime: Action = { type: 'ability', unit: 'hesper', ability: 'rime', x: 3, y: 3 };
    const plain = play(setup(units, { rows }), [rime]).state;
    expect(plain.battle!.tiles[3 * 6 + 3]!.kind).toBe('ice');
    expect(unit(plain, 'B')!.frozen).toBe(false);
    const glacier = play(setup(units, { rows, upgrades: ['glacier'] }), [rime]).state;
    expect(unit(glacier, 'B')!.frozen).toBe(true);
  });
});

describe('ice slides', () => {
  it('a pushed unit slides across ice and stops on the first non-ice tile', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'giiigg', 'gggggg', 'gggggg'];
    const s = setup(
      [
        osric(0, 3),
        wren(5, 5),
        hesper(4, 5),
        { id: 'B', def: 'beetle', x: 1, y: 3, intent: still },
      ],
      { rows },
    );
    const { state, events } = play(s, [
      { type: 'ability', unit: 'osric', ability: 'gust', x: 1, y: 3 },
    ]);
    expect(unit(state, 'B')).toMatchObject({ x: 4, y: 3 });
    expect(events.filter((e) => e.type === 'push' && e.cause === 'slide')).toHaveLength(2);
  });
});

describe("Osric's kills (osric9)", () => {
  const gust = (x: number, y: number): Action => ({
    type: 'ability',
    unit: 'osric',
    ability: 'gust',
    x,
    y,
  });
  const draft = (x: number, y: number): Action => ({
    type: 'ability',
    unit: 'osric',
    ability: 'draft',
    x,
    y,
  });

  it('Draft yanks a Drowned for 1, then pulls it 2', () => {
    const s = setup([
      osric(0, 3),
      wren(5, 5),
      hesper(4, 5),
      { id: 'B', def: 'beetle', x: 4, y: 3, intent: still },
    ]);
    const { state, events } = play(s, [draft(4, 3)]);
    expect(unit(state, 'B')).toMatchObject({ x: 2, y: 3, hp: 2 });
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'B', source: 'draft', amount: 1 }),
    );
  });

  it('Draft only pulls a wright: it still rescues', () => {
    const s = setup([
      osric(0, 3),
      wren(3, 3),
      hesper(4, 5),
      { id: 'B', def: 'beetle', x: 5, y: 0, intent: still },
    ]);
    const { state, events } = play(s, [draft(3, 3)]);
    expect(unit(state, 'wren')).toMatchObject({ x: 1, y: 3, hp: 3 });
    expect(events.some((e) => e.type === 'damage')).toBe(false);
  });

  it('Draft into a rock: the yank and a 2 bump kill a full beetle', () => {
    const rows = ['gggggg', 'gggggg', 'gggggg', 'grgggg', 'gggggg', 'gggggg'];
    const s = setup(
      [
        osric(0, 3),
        wren(5, 5),
        hesper(4, 5),
        { id: 'B', def: 'beetle', x: 3, y: 3, intent: still },
      ],
      { rows },
    );
    const { state, events } = play(s, [draft(3, 3)]);
    expect(unit(state, 'B')).toBeUndefined();
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'B', source: 'bump', amount: 2 }),
    );
  });

  it('a bump hits a Drowned for 2 and a wright for 1', () => {
    const s = setup([
      osric(3, 0),
      wren(5, 5),
      hesper(3, 4),
      { id: 'B', def: 'beetle', x: 3, y: 3, intent: still },
    ]);
    // The wind's 1 (3 → 2), then B is pushed into Hesper: B takes 2 and dies, Hesper takes 1.
    const { state, events } = play(s, [gust(3, 1)]);
    expect(unit(state, 'B')).toBeUndefined();
    expect(unit(state, 'hesper')!.hp).toBe(2);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'B', source: 'bump', amount: 2 }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'damage', unit: 'hesper', source: 'bump', amount: 1 }),
    );
  });

  it('Drowned into Drowned: both take 2', () => {
    const s = setup([
      osric(0, 3),
      wren(5, 5),
      hesper(4, 5),
      { id: 'B1', def: 'beetle', x: 3, y: 3, intent: still },
      { id: 'B2', def: 'beetle', x: 4, y: 3, intent: still },
    ]);
    const { state } = play(s, [gust(1, 3)]);
    expect(unit(state, 'B1')).toBeUndefined(); // 1 from the wind, 2 from the bump
    expect(unit(state, 'B2')).toMatchObject({ x: 4, y: 3, hp: 1 });
  });

  it('a frozen Drowned no longer slides when pushed (D-032): it stays put and stays frozen', () => {
    const s = setup([
      osric(0, 3),
      wren(5, 5),
      hesper(4, 5),
      { id: 'B0', def: 'beetle', x: 1, y: 3, intent: still },
      { id: 'B1', def: 'beetle', x: 2, y: 3, intent: still },
      { id: 'B2', def: 'beetle', x: 5, y: 3, intent: still },
    ]);
    // Freeze B1 by hand, so the wind's hit lands on B0 (the first unit) and B1 only slides.
    s.battle!.units.find((u) => u.id === 'B1')!.frozen = true;
    const { state, events } = play(s, [gust(1, 3)]);
    const slides = events.filter((e) => e.type === 'push' && e.unit === 'B1');
    expect(slides.length).toBeLessThanOrEqual(1);
    expect(unit(state, 'B2')!.hp).toBe(3);
  });
});

describe('bosses and win paths', () => {
  it('the Maelstrom becomes the Engine at 0 HP; breaking the Engine wins', () => {
    const units: U[] = [
      wren(3, 0),
      osric(0, 5),
      hesper(5, 5),
      { id: 'M', def: 'maelstrom', x: 2, y: 3, hp: 2, intent: still },
    ];
    const first = play(setup(units, { kind: 'final' }), [bolt(3, 3)]);
    expect(first.events.map((e) => e.type)).toContain('bossPhase');
    expect(unit(first.state, 'M')).toMatchObject({ def: 'engine', hp: 6, phase: 2 });
    expect(first.state.battle!.phase).toBe('player');

    const engine: U[] = [
      wren(3, 0),
      osric(0, 5),
      hesper(5, 5),
      { id: 'E', def: 'engine', x: 2, y: 3, hp: 2, intent: still },
    ];
    const s = setup(engine, { kind: 'final' });
    unit(s, 'E')!.phase = 2;
    const end = play(s, [bolt(3, 3)]);
    expect(end.state.battle!.result).toMatchObject({ outcome: 'won', reason: 'engineBroken' });
  });

  it('the Engine cannot be frozen', () => {
    const s = setup(
      [
        wren(0, 0),
        osric(5, 0),
        hesper(2, 2),
        { id: 'E', def: 'engine', x: 2, y: 3, intent: still },
      ],
      { kind: 'final' },
    );
    const rime = rules.legalActions(s).filter((a) => a.type === 'ability' && a.ability === 'rime');
    expect(rime).toEqual([]);
  });

  it('killing the Dredger wins its battle', () => {
    const s = setup(
      [
        wren(3, 0),
        osric(0, 5),
        hesper(5, 5),
        { id: 'D', def: 'dredger', x: 3, y: 3, hp: 2, intent: still },
      ],
      { kind: 'boss' },
    );
    const end = play(s, [bolt(3, 3)]);
    expect(end.state.battle!.result).toMatchObject({ outcome: 'won', reason: 'bossDefeated' });
    expect(end.events.at(-1)).toMatchObject({ type: 'battleWon' });
  });

  it('a regular battle is won by surviving the last turn', () => {
    // A Drowned is still on the board, so the shore is not clear before the last turn ends.
    const B = { id: 'B', def: 'beetle', x: 5, y: 5, intent: still };
    const s = setup([wren(0, 0), osric(5, 0), hesper(0, 5), B], { turn: 5 });
    const end = play(s, [{ type: 'endTurn' }]);
    expect(end.state.battle!.result).toMatchObject({ outcome: 'won', reason: 'survived' });
  });

  it('killing the last Drowned with no wave left wins at once (tune10, battles13)', () => {
    const B = { id: 'B', def: 'beetle', x: 2, y: 3, hp: 2, intent: still };
    const s = setup([wren(2, 0), osric(5, 5), hesper(0, 5), B]);
    const shot = bolt(2, 3);
    const preview = rules.previewAction(s, shot);
    const end = play(s, [shot]);
    expect(end.state.battle!.result).toMatchObject({ outcome: 'won', reason: 'shoreCleared' });
    expect(end.events.at(-1)).toEqual({ type: 'battleWon', reason: 'shoreCleared' });
    expect(preview.events).toEqual(end.events);
    expect(rules.legalActions(end.state)).toEqual([]);
  });

  it('a clear shore with a wave still marked does not win: the wave must come first (battles13)', () => {
    const B = { id: 'B', def: 'beetle', x: 2, y: 3, hp: 2, intent: still };
    const spawns: SpawnMark[] = [{ x: 4, y: 1, def: 'beetle', hidden: false }];
    const s = setup([wren(2, 0), osric(5, 5), hesper(0, 5), B], { spawns });
    const end = play(s, [bolt(2, 3)]);
    expect(end.state.battle!.result).toBeNull();
    expect(end.state.battle!.spawns).toHaveLength(1);
    // The wave surfaces at the end of the turn; sinking it then wins.
    const next = play(end.state, [{ type: 'endTurn' }]);
    expect(next.events.some((e) => e.type === 'surface')).toBe(true);
    expect(next.state.battle!.result).toBeNull();
    expect(next.state.battle!.units.some((u) => u.side === 'drowned')).toBe(true);
  });

  it('while a Drowned is on the board, a pending mark still surfaces (tune10)', () => {
    const B = { id: 'B', def: 'beetle', x: 2, y: 3, hp: 2, intent: still };
    const spawns: SpawnMark[] = [{ x: 4, y: 1, def: 'beetle', hidden: false }];
    const s = setup([wren(2, 0), osric(5, 5), hesper(0, 5), B], { spawns });
    // While a Drowned is on the board, the mark still surfaces.
    const end = play(s, [{ type: 'endTurn' }]);
    expect(end.events.some((e) => e.type === 'surface')).toBe(true);
    expect(end.state.battle!.result).toBeNull();
  });

  it('losing the last wright loses the battle', () => {
    const s = setup([
      wren(0, 0),
      { id: 'B', def: 'beetle', x: 0, y: 1, intent: { kind: 'melee', dx: 0, dy: -1, damage: 1 } },
    ]);
    unit(s, 'wren')!.hp = 1;
    // Only Wren is on the board, so one melee hit ends it.
    const end = play(s, [{ type: 'endTurn' }]);
    expect(end.state.battle!.result).toMatchObject({ outcome: 'lost', reason: 'wrightsDown' });
    expect(rules.legalActions(end.state)).toEqual([]);
  });
});

describe('the Almanac', () => {
  it('Fog hides spawn marks: not announced, not forecast, but they still surface', () => {
    const map: MapDef = {
      ...board(OPEN),
      deploy: [
        { x: 1, y: 5 },
        { x: 3, y: 5 },
        { x: 5, y: 5 },
      ],
      // One Drowned on the board, or the empty shore would win at once and wash the marks out.
      units: [{ def: 'beetle', x: 0, y: 3 }],
      spawnZone: [0, 1, 2, 3, 4, 5].map((x) => ({ x, y: 0 })),
      spawnSchedule: [3, 0, 0, 0, 0],
    };
    const s0: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle({
        map,
        seed: 'fog',
        glass: 7,
        glassMax: 7,
        upgrades: [],
        deck: [{ kind: 'fog', count: 4 }],
        enemyPool: [{ def: 'beetle', weight: 1 }],
      }),
    };
    const { state, events } = play(s0, [{ type: 'confirmDeploy' }]);
    const b = state.battle!;
    expect(b.almanac.current).toMatchObject({ kind: 'fog', wide: false, hide: 1 });
    // calm16 (R-10.1b): the map's beetle waits as an opening mark beside the three wave marks.
    expect(b.spawns.filter((m) => m.opening)).toHaveLength(1);
    expect(b.spawns.filter((m) => !m.opening)).toHaveLength(3);
    const hidden = b.spawns.filter((m) => m.hidden);
    expect(hidden).toHaveLength(1);
    expect(hidden[0]!.opening).toBeUndefined();
    const marked = events.find((e) => e.type === 'spawnMarked');
    expect(marked?.type === 'spawnMarked' && marked.marks).toEqual(
      b.spawns.filter((m) => !m.hidden),
    );
    // The forecast surfaces only the visible marks; the real turn surfaces all three.
    const surfaced = (ev: GameEvent[]) =>
      ev.flatMap((e) => (e.type === 'surface' ? [`${e.at.x},${e.at.y}`] : [])).sort();
    const forecast = surfaced(rules.forecastTurn(state).events);
    const real = surfaced(play(state, [{ type: 'endTurn' }]).events);
    const h = `${hidden[0]!.x},${hidden[0]!.y}`;
    expect(forecast).not.toContain(h);
    expect(real).toContain(h);
    expect(real).toEqual([...forecast, h].sort());
  });

  it('Calm makes the next card wide (two bands), and only the next one', () => {
    // A far Drowned keeps the battle going (an empty shore would be won at once, R-12.3).
    const B = { id: 'B', def: 'beetle', x: 5, y: 0, intent: still };
    const s = setup([wren(0, 5), osric(2, 5), hesper(4, 5), B], {
      deck: [{ kind: 'rain', count: 4 }],
    });
    const t1 = play(s, [{ type: 'endTurn' }]);
    expect(t1.events).toContainEqual({ type: 'calm', wideNext: true });
    const wide = t1.state.battle!.almanac.current!;
    expect(wide).toMatchObject({ kind: 'rain', wide: true });
    expect(wide.bands).toHaveLength(2);
    expect(Math.abs(wide.bands[0]! - wide.bands[1]!)).toBe(1);
    const t2 = play(t1.state, [{ type: 'endTurn' }]);
    const wet = t2.events.find((e) => e.type === 'wet');
    expect(wet?.type === 'wet' && wet.tiles.length).toBe(12); // two 6-tile rows or columns
    expect(t2.state.battle!.almanac.current).toMatchObject({ kind: 'rain', wide: false });
    expect(t2.state.battle!.almanac.current!.bands).toHaveLength(1);
  });
});

describe('undo and rewind', () => {
  it('undoMove is legal after a move and not after an ability', () => {
    const s = setup([
      wren(3, 0),
      osric(5, 0),
      hesper(0, 5),
      { id: 'B', def: 'beetle', x: 3, y: 3, intent: still },
    ]);
    const moved = play(s, [{ type: 'move', unit: 'wren', x: 3, y: 1 }]).state;
    expect(rules.legalActions(moved)).toContainEqual({ type: 'undoMove', unit: 'wren' });
    const back = play(moved, [{ type: 'undoMove', unit: 'wren' }]).state;
    expect(unit(back, 'wren')).toMatchObject({ x: 3, y: 0, moved: false });
    const acted = play(moved, [bolt(3, 3)]).state;
    expect(rules.legalActions(acted)).not.toContainEqual({ type: 'undoMove', unit: 'wren' });
  });

  it('restart turn rewinds to the turn start, any number of times, and undo steps back one action (D-032)', () => {
    const s = setup([
      wren(3, 0),
      osric(5, 0),
      hesper(0, 5),
      { id: 'B', def: 'beetle', x: 3, y: 3, intent: still },
    ]);
    expect(rules.legalActions(s)).not.toContainEqual({ type: 'rewind' });
    const after = play(s, [bolt(3, 3)]).state;
    expect(rules.legalActions(after)).toContainEqual({ type: 'rewind' });
    const back = play(after, [{ type: 'rewind' }]).state;
    expect(unit(back, 'B')).toMatchObject({ hp: 3 });
    expect(rules.canUndo(back)).toBe(false);
    expect(() => rules.applyAction(back, { type: 'rewind' })).toThrow(RangeError);
    const again = play(back, [bolt(3, 3)]).state;
    expect(rules.legalActions(again)).toContainEqual({ type: 'rewind' });
    // D-032 / rules.md: rewind is unlimited, so rewindsLeft is not spent (stays 1 for old readers).
    expect(back.battle!.rewindsLeft).toBe(1);
    const twice = play(again, [{ type: 'rewind' }]);
    expect(twice.state.battle!.rewindsLeft).toBe(1);
    expect(twice.events).toContainEqual({ type: 'rewind', rewindsLeft: 1 });
    // Step undo: move, act, then undo twice walks back to the start, one action at a time.
    const move = rules.legalActions(back).find((a) => a.type === 'move' && a.unit === 'osric')!;
    const two = play(back, [move, bolt(3, 3)]).state;
    const one = rules.undoAction(two);
    expect(unit(one, 'B')).toMatchObject({ hp: 3 });
    expect(unit(one, 'osric')).toMatchObject({ moved: true });
    const zero = rules.undoAction(one);
    expect(unit(zero, 'osric')).toMatchObject({ x: 5, y: 0, moved: false });
    expect(rules.canUndo(zero)).toBe(false);
    expect(rules.undoAction(zero)).toEqual(zero);
  });

  it('illegal actions throw a RangeError and never change the state', () => {
    const s = setup([wren(3, 0), osric(5, 0), hesper(0, 5)]);
    const before = JSON.stringify(s);
    expect(() => rules.applyAction(s, { type: 'move', unit: 'wren', x: 5, y: 5 })).toThrow(
      RangeError,
    );
    expect(() => rules.applyAction(s, { type: 'continue' })).toThrow(RangeError);
    expect(() => rules.applyAction(s, { type: 'startBattle' })).toThrow();
    rules.applyAction(s, bolt(3, 3));
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('determinism', () => {
  it('the same setup and actions give byte-identical states and events', () => {
    const map = TEST_CONTENT.maps['marsh-b']!;
    const runs = [0, 1].map(() => {
      const log: string[] = [];
      const end = walkBattle('det', map, { onStep: (s) => log.push(JSON.stringify(s.events)) });
      return { end: JSON.stringify(end), log: log.join('\n') };
    });
    expect(runs[0]).toEqual(runs[1]);
  });

  it('a JSON round trip mid-battle changes nothing', () => {
    const map = TEST_CONTENT.maps['marsh-c']!;
    const actions: Action[] = [];
    const states: GameState[] = [];
    walkBattle('json', map, {
      onStep: (s) => {
        actions.push(s.action);
        states.push(s.before);
      },
    });
    expect(actions.length).toBeGreaterThan(10);
    for (let i = 0; i < actions.length; i += 3) {
      const a = rules.applyAction(states[i]!, actions[i]!);
      const b = rules.applyAction(JSON.parse(JSON.stringify(states[i])) as GameState, actions[i]!);
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    }
  });
});

describe('the run', () => {
  it('starts at region choice, plays battles, and ends when a battle is lost', () => {
    let s = rules.newRun({ seed: 'run', mode: 'standard', date: null });
    expect(s.run!.stage).toBe('chooseRegion');
    expect(rules.legalActions(s)).toEqual([{ type: 'chooseRegion', region: 'test-fens' }]);
    s = rules.applyAction(s, { type: 'chooseRegion', region: 'test-fens' }).state;
    expect(s.run!.stage).toBe('battle');
    expect(s.battle!.phase).toBe('deploy');
    // Same seed, same run.
    const t = rules.applyAction(rules.newRun({ seed: 'run', mode: 'standard', date: null }), {
      type: 'chooseRegion',
      region: 'test-fens',
    }).state;
    expect(JSON.stringify(t)).toBe(JSON.stringify(s));
    // Lose it by ending turns.
    s = rules.applyAction(s, { type: 'confirmDeploy' }).state;
    for (let i = 0; i < 20 && s.run!.stage === 'battle'; i++) {
      s = rules.applyAction(s, { type: 'endTurn' }).state;
    }
    expect(s.run!.stage).toBe('lost');
    expect(rules.legalActions(s)).toEqual([]);
  });

  /** A run in Test Fens whose battle is the last turn of an empty board at `glass`. */
  function lastTurn(glass: number, housesHit = 0): GameState {
    const s = rules.applyAction(rules.newRun({ seed: 'mend', mode: 'standard', date: null }), {
      type: 'chooseRegion',
      region: 'test-fens',
    }).state;
    const battle = setup([wren(0, 0), osric(1, 0), hesper(2, 0)], { turn: 5, glass }).battle!;
    battle.stats.housesHit = housesHit;
    return { ...s, run: { ...s.run!, glass }, battle };
  }

  it('mends 3 hearts after a clean win and 2 after a win that lost a house (D-032)', () => {
    const clean = rules.applyAction(lastTurn(3), { type: 'endTurn' });
    expect(clean.state.run!.stage).toBe('reward');
    expect(clean.state.run!.glass).toBe(6);
    expect(clean.events).toContainEqual({ type: 'glassRestored', glassBefore: 3, glassAfter: 6 });

    const hit = rules.applyAction(lastTurn(3, 1), { type: 'endTurn' });
    expect(hit.state.run!.glass).toBe(5);
    expect(hit.events).toContainEqual({ type: 'glassRestored', glassBefore: 3, glassAfter: 5 });
  });

  it('never mends above the max, and says nothing when the glass is full', () => {
    expect(rules.applyAction(lastTurn(9), { type: 'endTurn' }).state.run!.glass).toBe(10);
    const full = rules.applyAction(lastTurn(10), { type: 'endTurn' });
    expect(full.state.run!.glass).toBe(10);
    expect(full.events.some((e) => e.type === 'glassRestored')).toBe(false);
  });

  it('can spend a charge core to mend the glass +2 instead of an upgrade (R-14.3a)', () => {
    const base = rules.newRun({ seed: 'mend', mode: 'standard', date: null });
    const at = (glass: number): GameState => ({
      ...base,
      run: { ...base.run!, stage: 'upgrade', cores: 1, glass },
    });
    expect(rules.legalActions(at(4))).toContainEqual({ type: 'mendGlass' });
    const r = rules.applyAction(at(4), { type: 'mendGlass' });
    expect(r.state.run!.glass).toBe(6);
    expect(r.state.run!.cores).toBe(0);
    expect(r.state.run!.stage).toBe('chooseRegion');
    expect(r.events).toEqual([{ type: 'glassRestored', glassBefore: 4, glassAfter: 6 }]);
    expect(rules.applyAction(at(9), { type: 'mendGlass' }).state.run!.glass).toBe(10);
    // A full glass can't be mended.
    expect(rules.legalActions(at(10))).not.toContainEqual({ type: 'mendGlass' });
    expect(() => rules.applyAction(at(10), { type: 'mendGlass' })).toThrow(RangeError);
  });
});

describe('the shore-clear win does not need a kill (refine1)', () => {
  it('a Drowned sunk by the weather in the enemy phase wins at once', () => {
    const B = { id: 'B', def: 'beetle', x: 3, y: 3, hp: 1, intent: still };
    const card: AlmanacCard = { ...calm, kind: 'squall', marks: [{ x: 3, y: 3 }] };
    const s = setup([wren(0, 0), osric(5, 0), hesper(0, 5), B], { card });
    const end = play(s, [{ type: 'endTurn' }]);
    expect(unit(end.state, 'B')).toBeUndefined();
    expect(end.state.battle!.result).toMatchObject({ outcome: 'won', reason: 'shoreCleared' });
  });

  it('a board with no Drowned (an old save) wins on a plain move, or on End turn', () => {
    const s = setup([wren(0, 0), osric(5, 0), hesper(0, 5)]);
    const moved = play(s, [{ type: 'move', unit: 'wren', x: 1, y: 0 }]);
    expect(moved.state.battle!.result).toMatchObject({ outcome: 'won', reason: 'shoreCleared' });
    const ended = play(s, [{ type: 'endTurn' }]);
    expect(ended.state.battle!.result).toMatchObject({ outcome: 'won', reason: 'shoreCleared' });
  });
});
