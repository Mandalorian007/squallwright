/**
 * `?scene=board` (dev only): the render layer on a hand-built board with every tile kind, the
 * three wrights, each Drowned telegraph, spawn marks and an Almanac band, under engine rain.
 *
 * The Events button opens one button per event type (each plays a short group through
 * `render.play`), plus selection, preview, see-through, zoom and reset. Touch: tap a wright to
 * select it (the board zooms in), tap the empty sea to zoom out, drag to pan, hold to see through.
 * Mouse wheel zooms. `&clean` hides the button.
 *
 * `window.__board` (the screenshot and measure scripts): layer, presets, perf start/stop and
 * tile/unit client points. This file only exists in dev builds.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import { Weather } from '@thunderclap-engine/engine/fx';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { FIRST_MAP, loadContent } from '../../content';
import type { SwCtx } from '../../game/engine';
import { PALETTE } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import { type BoardView, createRender, groupEvents } from '../../render';
import { lin3 } from '../../render/colors';
import { createRules } from '../../rules';
import type {
  Action,
  AlmanacCard,
  BattleState,
  Coord,
  GameEvent,
  GameState,
  Intent,
  Preview,
  SpawnMark,
  Tile,
  TileKind,
  Unit,
  WeatherKind,
} from '../../rules/types';

// ── The sample board ─────────────────────────────────────────────────────────────────────────
// G ground, g wet ground, W water, I ice, C chasm, R rock, M mountain, H house.
const MAP = [
  'GGWWGGMM',
  'GHGWGGRG',
  'GGGGIIGH',
  'CCGgggGG',
  'GGGGGGRG',
  'GHWGGGGG',
  'GGWIGGHG',
  'GRGGGCGG',
];
const KIND: Record<string, TileKind> = {
  G: 'ground',
  g: 'ground',
  W: 'water',
  I: 'ice',
  C: 'chasm',
  R: 'rock',
  M: 'mountain',
  H: 'house',
};

function unit(
  id: string,
  def: string,
  x: number,
  y: number,
  hp: number,
  intent: Intent | null = null,
  extra: Partial<Unit> = {},
): Unit {
  const wright = def === 'wren' || def === 'osric' || def === 'hesper';
  return {
    id,
    def,
    side: wright ? 'wright' : 'drowned',
    x,
    y,
    size: 1,
    hp,
    maxHp: hp,
    frozen: false,
    mired: false,
    charge: 0,
    order: 0,
    moved: false,
    acted: false,
    moveFrom: null,
    moveSeq: -1,
    intent,
    phase: 1,
    ...extra,
  };
}

function card(kind: WeatherKind): AlmanacCard {
  const c: AlmanacCard = {
    kind,
    wide: false,
    axis: null,
    bands: [],
    dir: null,
    marks: [],
    hide: 0,
  };
  if (kind === 'rain') {
    c.axis = 'row';
    c.bands = [2];
  } else if (kind === 'gust') {
    c.axis = 'row';
    c.bands = [4];
    c.dir = 'E';
  } else if (kind === 'frost') {
    c.axis = 'col';
    c.bands = [2];
  } else if (kind === 'squall') {
    c.marks = [
      { x: 2, y: 2 },
      { x: 5, y: 3 },
      { x: 4, y: 6 },
    ];
  } else if (kind === 'fog') c.hide = 1;
  return c;
}

const RNG = { a: 1, b: 2, c: 3, d: 4 };

function baseBattle(weather: WeatherKind = 'rain'): BattleState {
  const tiles: Tile[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const ch = MAP[y]![x]!;
      const kind = KIND[ch]!;
      tiles.push({ kind, wet: ch === 'g' ? 2 : 0, hits: kind === 'house' && x === 7 ? 1 : 0 });
    }
  }
  const units: Unit[] = [
    unit('wren', 'wren', 3, 4, 3),
    unit('osric', 'osric', 2, 4, 4),
    unit('hesper', 'hesper', 4, 5, 3),
    unit('d1', 'beetle', 3, 3, 2, { kind: 'melee', dx: 0, dy: 1, damage: 1 }),
    unit('d2', 'spitter', 6, 2, 2, { kind: 'lob', x: 3, y: 4, damage: 1 }),
    unit('d3', 'shellback', 0, 5, 3, { kind: 'melee', dx: 1, dy: 0, damage: 1 }),
    unit('d4', 'siphon', 5, 4, 2, null, { charge: 1, mired: true }),
    unit('d5', 'tidecaller', 7, 5, 2, { kind: 'flood', x: 6, y: 6 }),
    unit('d6', 'maelstrom', 4, 0, 6, { kind: 'pull' }, { size: 2 }),
    unit('d7', 'beetle', 3, 6, 2, { kind: 'melee', dx: 1, dy: 0, damage: 1 }, { frozen: true }),
  ];
  const spawns: SpawnMark[] = [
    { x: 0, y: 7, def: 'beetle', hidden: false },
    { x: 4, y: 7, def: 'spitter', hidden: false },
    { x: 7, y: 3, def: 'beetle', hidden: true },
  ];
  return {
    mapId: 'dev-board',
    regionId: 'reedwater',
    kind: 'battle',
    width: 8,
    height: 8,
    tiles,
    units,
    deploy: [],
    spawnZone: [],
    spawns,
    spawnSchedule: [2],
    enemyPool: [],
    turn: 2,
    turnLimit: 5,
    phase: 'player',
    glass: 6,
    glassMax: 8,
    almanac: { deck: [], discard: [], current: card(weather), wideNext: false },
    upgrades: [],
    rewindsLeft: 1,
    turnStart: null,
    seq: 0,
    lastAbilitySeq: -1,
    nextOrder: 8,
    nextUnitNum: 8,
    rng: { ai: { ...RNG }, weather: { ...RNG }, deck: { ...RNG }, spawn: { ...RNG } },
    stats: { kills: 0, housesHit: 1, wrightDamage: 0, wrightsDown: 0 },
    result: null,
  };
}

const at = (x: number, y: number): Coord => ({ x, y });

/** Osric's gust and Wren's bolt, as one preview (static marks only). */
function samplePreview(state: GameState): Preview {
  const events: GameEvent[] = [
    { type: 'strike', at: at(3, 3), source: 'bolt', from: at(3, 4) },
    { type: 'chain', from: at(3, 3), to: at(4, 3), depth: 1, jump: false },
    { type: 'chain', from: at(4, 3), to: at(5, 3), depth: 2, jump: false },
    { type: 'chain', from: at(5, 3), to: at(5, 4), depth: 3, jump: false },
    { type: 'siphonFed', unit: 'd4', at: at(5, 4), chargeBefore: 1, chargeAfter: 2 },
    dmg('d1', 3, 3, 2, 0),
    { type: 'death', unit: 'd1', at: at(3, 3), side: 'drowned', def: 'beetle' },
    { type: 'push', unit: 'd2', from: at(6, 2), to: at(5, 2), dir: 'W', cause: 'gust' },
    { type: 'push', unit: 'd2', from: at(5, 2), to: at(4, 2), dir: 'W', cause: 'gust' },
    { type: 'push', unit: 'd2', from: at(4, 2), to: at(3, 2), dir: 'W', cause: 'gust' },
    {
      type: 'bump',
      unit: 'd3',
      at: at(0, 5),
      dir: 'E',
      into: { kind: 'tile', tile: 'house', at: at(1, 5) },
    },
    dmg('d3', 0, 5, 3, 2),
    { type: 'houseHit', at: at(1, 5), cause: 'bump', glassBefore: 6, glassAfter: 5 },
    { type: 'tile', at: at(2, 5), from: 'water', to: 'ice', cause: 'rime' },
  ];
  return {
    state,
    events,
    summary: { housesHit: 1, kills: 1, wrightDamage: 0, wrightsDown: 0 },
  };
}

function dmg(unit: string, x: number, y: number, before: number, after: number): GameEvent {
  return {
    type: 'damage',
    unit,
    at: at(x, y),
    source: 'bolt',
    base: before - after,
    amount: before - after,
    hpBefore: before,
    hpAfter: after,
    mods: [],
  } as GameEvent;
}

/** One button per event type: groups played in turn. */
const EVENTS: Record<string, GameEvent[][]> = {
  move: [
    [
      {
        type: 'move',
        unit: 'wren',
        path: [at(3, 4), at(4, 4), at(4, 3)],
      },
    ],
  ],
  enemyMove: [[{ type: 'enemyMove', unit: 'd1', path: [at(3, 3), at(2, 3), at(2, 2)] }]],
  slide: [
    [{ type: 'push', unit: 'd2', from: at(6, 2), to: at(5, 2), dir: 'W', cause: 'gust' }],
    [{ type: 'push', unit: 'd2', from: at(5, 2), to: at(4, 2), dir: 'W', cause: 'gust' }],
    [{ type: 'push', unit: 'd2', from: at(4, 2), to: at(3, 2), dir: 'W', cause: 'gust' }],
  ],
  bump: [
    [
      {
        type: 'bump',
        unit: 'd3',
        at: at(0, 5),
        dir: 'E',
        into: { kind: 'tile', tile: 'house', at: at(1, 5) },
      },
    ],
    [dmg('d3', 0, 5, 3, 2)],
    [{ type: 'houseHit', at: at(1, 5), cause: 'bump', glassBefore: 6, glassAfter: 5 }],
  ],
  strike: [
    [{ type: 'strike', at: at(3, 3), source: 'bolt', from: at(3, 4) }],
    [{ type: 'chain', from: at(3, 3), to: at(4, 3), depth: 1, jump: false }],
  ],
  damage: [[dmg('osric', 2, 4, 4, 3)]],
  death: [
    [dmg('d1', 3, 3, 2, 0)],
    [{ type: 'death', unit: 'd1', at: at(3, 3), side: 'drowned', def: 'beetle' }],
  ],
  fall: [
    [{ type: 'push', unit: 'd1', from: at(3, 3), to: at(2, 3), dir: 'W', cause: 'gust' }],
    [{ type: 'push', unit: 'd1', from: at(2, 3), to: at(1, 3), dir: 'W', cause: 'gust' }],
    [{ type: 'fall', unit: 'd1', at: at(1, 3) }],
  ],
  eaten: [[{ type: 'eaten', unit: 'd2', by: 'd6', from: at(6, 2) }]],
  houseHit: [[{ type: 'houseHit', at: at(7, 2), cause: 'attack', glassBefore: 6, glassAfter: 5 }]],
  freeze: [[{ type: 'freeze', unit: 'd1', at: at(3, 3), cause: 'rime' }]],
  thaw: [[{ type: 'thaw', unit: 'd7', at: at(3, 6), cause: 'roundEnd' }]],
  tile: [
    [{ type: 'tile', at: at(2, 5), from: 'water', to: 'ice', cause: 'rime' }],
    [{ type: 'tile', at: at(5, 6), from: 'ground', to: 'water', cause: 'flood' }],
  ],
  wet: [[{ type: 'wet', tiles: [0, 1, 4, 5, 6, 7].map((x) => at(x, 6)), turns: 2 }]],
  dry: [[{ type: 'dry', tiles: [3, 4, 5].map((x) => at(x, 3)) }]],
  weather: [[{ type: 'weather', card: card('gust') }]],
  intent: [[{ type: 'intent', unit: 'd1', intent: { kind: 'melee', dx: -1, dy: 0, damage: 1 } }]],
  spawnMarked: [
    [
      {
        type: 'spawnMarked',
        marks: [
          { x: 0, y: 0, def: 'beetle', hidden: false },
          { x: 7, y: 7, def: 'spitter', hidden: false },
        ],
      },
    ],
  ],
  surface: [[{ type: 'surface', unit: 'd9', def: 'beetle', at: at(0, 7) }]],
  // The Maelstrom becomes the Engine (its model swaps; the 2 × 2 footprint stays).
  bossPhase: [[{ type: 'bossPhase', unit: 'd6', phase: 2, def: 'engine', hp: 6 }]],
};

/** The deploy phase on the sample board: the lit tiles, two wrights placed, one not yet. */
function deployBattle(): BattleState {
  const b = baseBattle();
  b.phase = 'deploy';
  b.deploy = [at(0, 2), at(1, 2), at(2, 2), at(0, 4), at(1, 4), at(2, 4)];
  b.units = b.units.filter((u) => u.side === 'drowned' || u.id === 'wren' || u.id === 'osric');
  for (const u of b.units) {
    if (u.id === 'wren') Object.assign(u, { x: 1, y: 2 });
    if (u.id === 'osric') Object.assign(u, { x: 2, y: 4 });
  }
  for (const u of b.units) u.intent = null;
  b.almanac.current = null;
  return b;
}

/** The tutorial cue (D-023): Wren and the tiles her bolt chains along. */
const CUE = { tiles: [at(3, 3), at(4, 3), at(5, 3)], unit: 'wren' };

/** Wren's reach (3 steps over open ground) and her bolt's targets. */
function wrenSelection(b: BattleState) {
  const reach: Coord[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const d = Math.abs(x - 3) + Math.abs(y - 4);
      const t = b.tiles[y * 8 + x]!;
      if (d === 0 || d > 3) continue;
      if (t.kind !== 'ground' && t.kind !== 'ice') continue;
      if (b.units.some((u) => u.x === x && u.y === y)) continue;
      reach.push({ x, y });
    }
  }
  return { unit: 'wren', reach, targets: [at(3, 3), at(5, 4), at(3, 2)] };
}

// ── Perf probe (rAF gaps plus the renderer's GPU/CPU timing) ──────────────────────────────────
function perfProbe(ctx: SwCtx) {
  const CAP = 1 << 15;
  const gaps = new Float64Array(CAP);
  const gpu = new Float64Array(CAP);
  const cpu = new Float64Array(CAP);
  let n = 0;
  let g = 0;
  let c = 0;
  let last = 0;
  let rec = false;
  let t0 = 0;
  let live = true;
  const r = ctx.renderer;
  const tick = (now: number) => {
    if (!live) return;
    if (rec) {
      if (last > 0 && n < CAP) gaps[n++] = now - last;
      if (c < CAP) cpu[c++] = r.timing.cpuMs;
    }
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const off = r.onGpuTime((ms) => {
    if (rec && g < CAP) gpu[g++] = ms;
  });
  const pct = (a: Float64Array, k: number, p: number) => {
    if (k === 0) return 0;
    const s = Array.from(a.subarray(0, k)).sort((x, y) => x - y);
    return Math.round(s[Math.min(k - 1, Math.floor(p * k))]! * 100) / 100;
  };
  return {
    start(gpuOn = true) {
      n = 0;
      g = 0;
      c = 0;
      last = 0;
      t0 = performance.now();
      rec = true;
      r.timingEvery = gpuOn ? 1 : 0;
    },
    stop() {
      rec = false;
      r.timingEvery = 0;
      const secs = (performance.now() - t0) / 1000;
      let over = 0;
      let worst = 0;
      for (let i = 0; i < n; i++) {
        if (gaps[i]! > 20) over++;
        if (gaps[i]! > worst) worst = gaps[i]!;
      }
      return {
        frames: n,
        fps: Math.round((n / secs) * 10) / 10,
        p50: pct(gaps, n, 0.5),
        p95: pct(gaps, n, 0.95),
        p99: pct(gaps, n, 0.99),
        worst: Math.round(worst * 100) / 100,
        over20: over,
        gpuSamples: g,
        gpuP50: pct(gpu, g, 0.5),
        gpuP95: pct(gpu, g, 0.95),
        cpuP50: pct(cpu, c, 0.5),
        cpuP95: pct(cpu, c, 0.95),
        gpuSource: r.timing.source,
        drawCalls: r.stats.drawCalls,
        triangles: r.stats.triangles,
      };
    },
    dispose() {
      live = false;
      off?.();
    },
  };
}

// ── The real board: millrace from the content pack, through the real rules ──────────────────
type Sel = { unit: string; reach: Coord[]; targets: Coord[] };

function realGame(seed: string) {
  const content = loadContent();
  const rules = createRules(content);
  const map = content.maps[FIRST_MAP]!;

  /** A fresh battle with the three wrights deployed nearest the middle, in the player phase. */
  const start = (): GameState => {
    let s: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle({ map, seed, glass: 7, glassMax: 7, upgrades: [] }),
    };
    const done = new Set<string>();
    for (let i = 0; i < 6 && s.battle?.phase === 'deploy'; i++) {
      const legal = rules.legalActions(s);
      let best: Action | null = null;
      let bestD = Infinity;
      for (const a of legal) {
        if (a.type !== 'deploy' || done.has(a.unit)) continue;
        const d = Math.abs(a.x - 3.5) + Math.abs(a.y - 3.5);
        if (d < bestD) {
          bestD = d;
          best = a;
        }
      }
      if (best?.type !== 'deploy') {
        const go = legal.find((a) => a.type === 'confirmDeploy');
        if (go) s = rules.applyAction(s, go).state;
        break;
      }
      done.add(best.unit);
      s = rules.applyAction(s, best).state;
    }
    if (s.battle?.phase === 'deploy') {
      const go = rules.legalActions(s).find((a) => a.type === 'confirmDeploy');
      if (go) s = rules.applyAction(s, go).state;
    }
    return s;
  };

  /** The selected wright's legal moves (reach) and ability targets. */
  const selection = (s: GameState, unit: string): Sel => {
    const reach: Coord[] = [];
    const targets: Coord[] = [];
    for (const a of rules.legalActions(s)) {
      if (a.type === 'move' && a.unit === unit) reach.push({ x: a.x, y: a.y });
      if (
        a.type === 'ability' &&
        a.unit === unit &&
        !targets.some((t) => t.x === a.x && t.y === a.y)
      )
        targets.push({ x: a.x, y: a.y });
    }
    return { unit, reach, targets };
  };

  /** The action a tap on (x, y) means for the selected wright: an ability first, else a move. */
  const actionAt = (s: GameState, unit: string, x: number, y: number): Action | null => {
    let move: Action | null = null;
    for (const a of rules.legalActions(s)) {
      if (a.type === 'ability' && a.unit === unit && a.x === x && a.y === y) return a;
      if (a.type === 'move' && a.unit === unit && a.x === x && a.y === y) move = a;
    }
    return move;
  };

  /** The ability of this wright whose preview scores best (for the preview screenshot). */
  const bestAbility = (s: GameState, unit: string): Action | null => {
    let best: Action | null = null;
    let bestV = -Infinity;
    for (const a of rules.legalActions(s)) {
      if (a.type !== 'ability' || a.unit !== unit) continue;
      const p = rules.previewAction(s, a);
      const v = 3 * p.summary.kills + p.events.length * 0.05 - 4 * p.summary.housesHit;
      if (v > bestV) {
        bestV = v;
        best = a;
      }
    }
    return best;
  };

  return { rules, start, selection, actionAt, bestAbility };
}

// ── The scene ────────────────────────────────────────────────────────────────────────────────
export default function boardScene(ctx: SwCtx, routes: DevRoutes): Scene<unknown, Frame, Camera> {
  let layer: BoardView | null = null;
  let weather: Weather | null = null;
  let panel: HTMLElement | null = null;
  let probe: ReturnType<typeof perfProbe> | null = null;
  const unsub: (() => void)[] = [];
  // `&fixture`: the hand-built board (every tile kind and telegraph). Default: real millrace.
  // `&xray`: the fixture plus a beetle hidden behind a house and one standing in water, a
  // standing target for the units lane's see-through silhouettes (e2e screenshot guard).
  const xray = location.search.includes('xray');
  const fixture = xray || location.search.includes('fixture');
  const game = fixture ? null : realGame(String(routes.seed ?? 1));
  let state: GameState = game ? game.start() : { version: 1, run: null, battle: baseBattle() };
  if (xray && state.battle) {
    // The camera looks from +x,+z: (5,5) sits right behind the house at (6,6); (2,6) is water.
    state.battle.units.push(unit('x1', 'beetle', 5, 5, 2), unit('x2', 'beetle', 2, 6, 2));
  }
  /** The selected wright, and the action the last tap previewed (a second tap commits it). */
  let selUnit = 'wren';
  let pending: Action | null = null;
  /** Snap to the state once the queued groups have played. */
  let resync = false;
  /** Event groups waiting to play, and time left on the current one. */
  let queue: GameEvent[][] = [];
  let wait = 0;
  let selected = false;
  let previewOn = false;
  const clean = location.search.includes('clean');
  const busy = () => queue.length > 0 || wait > 0 || resync || (layer?.busy ?? false);

  const selFor = (unit: string): Sel =>
    game ? game.selection(state, unit) : wrenSelection(state.battle!);
  const previewFor = (): Preview | null => {
    if (!game) return samplePreview(state);
    const a = game.bestAbility(state, selUnit);
    return a ? game.rules.previewAction(state, a) : null;
  };
  /** Apply an action through the real rules and queue its events, grouped. */
  const commit = (a: Action) => {
    if (!game) return;
    const r = game.rules.applyAction(state, a);
    state = r.state;
    pending = null;
    layer?.showPreview(null);
    layer?.select(null);
    selected = false;
    queue.push(...groupEvents(r.events));
    resync = true;
  };

  const reset = (kind: WeatherKind = 'rain') => {
    state = game ? game.start() : { version: 1, run: null, battle: baseBattle(kind) };
    pending = null;
    resync = false;
    queue = [];
    wait = 0;
    layer?.sync(state);
    layer?.select(selected ? selFor(selUnit) : null);
    layer?.showPreview(previewOn ? previewFor() : null);
  };

  let cueOn = false;
  const showDeploy = () => {
    if (game) return;
    state = { version: 1, run: null, battle: deployBattle() };
    queue = [];
    layer?.sync(state);
  };

  const playNamed = (name: string) => {
    if (game) return;
    reset(state.battle?.almanac.current?.kind ?? 'rain');
    queue = (EVENTS[name] ?? []).slice();
    wait = 0;
  };

  const buildPanel = () => {
    const doc = ctx.ui.layers.panels.ownerDocument;
    const root = doc.createElement('div');
    root.style.cssText =
      'position:absolute;left:8px;top:8px;display:flex;flex-direction:column;gap:6px;' +
      'pointer-events:auto;max-height:calc(100% - 16px);font:600 13px system-ui,sans-serif;z-index:5';
    const grid = doc.createElement('div');
    grid.style.cssText =
      'display:none;flex-wrap:wrap;gap:4px;max-width:min(560px,calc(100vw - 16px));overflow:auto;' +
      `padding:6px;background:${PALETTE.deepSea}e6;border:1px solid ${PALETTE.slate};border-radius:6px`;
    const btn = (label: string, fn: () => void, parent: HTMLElement = grid) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText =
        `min-width:44px;min-height:44px;padding:0 10px;color:${PALETTE.bone};` +
        `background:${PALETTE.slate};border:1px solid ${PALETTE.outline};border-radius:4px;` +
        'font:inherit;cursor:pointer';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
      parent.append(b);
      return b;
    };
    btn(
      'Events',
      () => {
        grid.style.display = grid.style.display === 'none' ? 'flex' : 'none';
      },
      root,
    ).style.alignSelf = 'flex-start';
    if (game) {
      btn('end turn', () => {
        if (!busy()) commit({ type: 'endTurn' });
      });
    } else for (const name of Object.keys(EVENTS)) btn(name, () => playNamed(name));
    btn('select', () => {
      selected = !selected;
      layer?.select(selected ? selFor(selUnit) : null);
    });
    btn('preview', () => {
      previewOn = !previewOn;
      layer?.showPreview(previewOn ? previewFor() : null);
    });
    btn('see', () => {
      seeOn = !seeOn;
      layer?.setSeeThrough(seeOn);
    });
    btn('zoom', () => layer?.setZoom(1.5, { x: 3, y: 4 }));
    btn('deploy', () => showDeploy());
    btn('cue', () => {
      cueOn = !cueOn;
      layer?.highlight(cueOn ? CUE.tiles : null, cueOn ? CUE.unit : null);
    });
    btn('reset', () => {
      layer?.resetView();
      reset();
    });
    if (!game)
      for (const k of ['rain', 'gust', 'frost', 'squall', 'fog'] as const) btn(k, () => reset(k));
    if (clean) root.style.display = 'none';
    root.append(grid);
    ctx.ui.layers.panels.append(root);
    return root;
  };

  // Touch: tap selects a wright (and zooms to it), tap on the sea zooms out, drag pans, hold sees
  // through. Nothing depends on hover (D-012); the mouse also hovers.
  let seeOn = false;
  const input = () => {
    const canvas = ctx.surface.canvas;
    let down: { x: number; y: number; t: number; id: number } | null = null;
    let dragging = false;
    let holdTimer = 0;
    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      const p = local(e);
      down = { x: p.x, y: p.y, t: performance.now(), id: e.pointerId };
      dragging = false;
      holdTimer = window.setTimeout(() => {
        if (down && !dragging) layer?.setSeeThrough(true);
      }, 380);
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (down && e.pointerId === down.id) {
        const dx = p.x - down.x;
        const dy = p.y - down.y;
        if (!dragging && Math.hypot(dx, dy) > 10) {
          dragging = true;
          window.clearTimeout(holdTimer);
        }
        if (dragging) {
          layer?.panBy(dx, dy);
          down.x = p.x;
          down.y = p.y;
        }
        return;
      }
      if (e.pointerType === 'mouse') {
        const hit = layer?.pick(p.x, p.y);
        layer?.hover(hit ? { x: hit.x, y: hit.y } : null);
      }
    };
    const onUp = (e: PointerEvent) => {
      window.clearTimeout(holdTimer);
      if (!down || e.pointerId !== down.id) return;
      const held = performance.now() - down.t >= 380;
      const wasDrag = dragging;
      down = null;
      dragging = false;
      layer?.setSeeThrough(seeOn);
      if (wasDrag || held || !layer) return;
      const p = local(e);
      const hit = layer.pick(p.x, p.y);
      if (!hit) {
        layer.resetView();
        selected = false;
        layer.select(null);
        return;
      }
      layer.hover({ x: hit.x, y: hit.y });
      if (busy()) return;
      const wright =
        hit.kind === 'unit' &&
        state.battle?.units.some((u) => u.id === hit.unit && u.side === 'wright');
      if (hit.kind === 'unit' && wright && !(selected && hit.unit === selUnit && game)) {
        if (hit.unit !== selUnit || !selected) {
          selUnit = hit.unit;
          selected = true;
          pending = null;
          layer.showPreview(null);
          layer.select(selFor(selUnit));
          layer.setZoom(1.5, { x: hit.x, y: hit.y });
        }
        return;
      }
      if (!game || !selected) return;
      // Two taps: the first previews what this tile means, the second commits it.
      const a = game.actionAt(state, selUnit, hit.x, hit.y);
      const at = { x: hit.x, y: hit.y };
      layer.tapFlash?.(at, !a ? 'refused' : a.type === 'ability' ? 'ability' : 'move');
      if (!a) {
        selected = false;
        pending = null;
        layer.select(null);
        layer.showPreview(null);
        return;
      }
      if (pending && JSON.stringify(pending) === JSON.stringify(a)) commit(a);
      else {
        pending = a;
        layer.showPreview(game.rules.previewAction(state, a));
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!layer) return;
      const z = layer.zoom().target * (e.deltaY < 0 ? 1.15 : 1 / 1.15);
      const p = local(e as unknown as PointerEvent);
      const hit = layer.pick(p.x, p.y);
      layer.setZoom(z, hit ? { x: hit.x, y: hit.y } : undefined);
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    unsub.push(() => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    });
  };

  return {
    name: 'dev:board',
    enter() {
      const l = createRender(ctx);
      layer = l;
      l.sync(state);
      const gale = lin3('#d3efe4');
      weather = location.search.includes('norain')
        ? null
        : new Weather(l.renderCore, {
            layers: [
              {
                shape: 'streak',
                count: 2600,
                radius: 10,
                height: 14,
                speed: 13,
                windFactor: 0.3,
                length: 0.32,
                width: 0.01,
                color: gale,
                alpha: 0.07,
              },
              {
                shape: 'splash',
                count: 220,
                radius: 4.6,
                height: 1,
                speed: 2.5,
                length: 0.16,
                color: gale,
                alpha: 0.35,
              },
            ],
            wind: [2.2, -1.0],
            occlusionHeight: -1.6,
            nearFade: 0,
            light: 0.6,
          });
      if (weather) weather.anchor = [0, 0, 0];
      // Perf A/B (dev): `&noao`, `&nobloom` switch those post passes off.
      if (location.search.includes('noao')) ctx.post.set({ ao: { enabled: false } as never });
      if (location.search.includes('nobloom')) ctx.post.set({ bloom: { enabled: false } as never });
      panel = buildPanel();
      input();
      probe = perfProbe(ctx);
      const canvas = ctx.surface.canvas;
      const client = (p: { px: number; py: number }) => {
        const r = canvas.getBoundingClientRect();
        return { x: r.left + p.px, y: r.top + p.py };
      };
      (window as unknown as { __board: unknown }).__board = {
        ready: true,
        layer: l,
        probe,
        // Perf A/B: post quality and scene resolution, switched live.
        quality: (q: Record<string, unknown>) => ctx.post.setQuality(q),
        resolution: (scale: number) => ctx.renderer.setResolution({ scale }),
        scale: () => ctx.renderer.resolutionScale,
        reset,
        play: playNamed,
        events: Object.keys(EVENTS),
        busy,
        fixture,
        act(a: Action) {
          commit(a);
        },
        legal: () => game?.rules.legalActions(state) ?? [],
        select(on: boolean) {
          selected = on;
          l.select(on ? selFor(selUnit) : null);
        },
        preview(on: boolean) {
          previewOn = on;
          l.showPreview(on ? previewFor() : null);
        },
        see(on: boolean) {
          seeOn = on;
          l.setSeeThrough(on);
        },
        deploy: showDeploy,
        cue(on: boolean) {
          cueOn = on;
          l.highlight(on ? CUE.tiles : null, on ? CUE.unit : null);
        },
        tileClient: (x: number, y: number) => client(l.toScreen(x, y)),
        unitClient(id: string) {
          const u = state.battle!.units.find((v) => v.id === id)!;
          const tall = u.side === 'wright' ? 0.55 : 0.3;
          return client(l.toScreen(u.x + (u.size - 1) / 2, u.y + (u.size - 1) / 2, tall));
        },
        pickClient(cx: number, cy: number) {
          const r = canvas.getBoundingClientRect();
          return l.pick(cx - r.left, cy - r.top);
        },
        state: () => state,
      };
    },
    exit() {
      for (const f of unsub) f();
      unsub.length = 0;
      probe?.dispose();
      weather?.destroy();
      layer?.dispose();
      panel?.remove();
      layer = null;
      weather = null;
      panel = null;
      delete (window as unknown as { __board?: unknown }).__board;
    },
    update(dt) {
      if (!layer) return;
      if (wait > 0) wait -= dt;
      if (wait <= 0 && queue.length > 0) {
        const g = queue.shift()!;
        wait = layer.play(g, state);
      }
      if (resync && wait <= 0 && queue.length === 0 && !layer.busy) {
        resync = false;
        layer.sync(state);
      }
      layer.update(dt);
      weather?.update(dt);
    },
    render(frame, _camera, alpha) {
      layer?.render(frame, alpha);
    },
  };
}
