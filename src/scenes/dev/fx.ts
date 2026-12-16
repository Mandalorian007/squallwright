/**
 * `?scene=fx` (dev only): every fx effect over a sample Reedwater board, one button each, drawn
 * on the fx lane's stand-in RenderLayer until the board lane merges. A small queue plays each
 * moment's event groups with the durations `play` returns, as the battle scene will.
 *
 * `window.__swFx` (this file only, dev builds only) drives it from the tests: run a moment, force
 * the effect scale, read live counts and frame timing.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import { neutralPostSettings } from '@thunderclap-engine/engine/post';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { loadContent, setupForMap } from '../../content';
import { beats } from '../../fx/beats';
import {
  apply,
  bandGround,
  bandWater,
  card,
  chainGroups,
  cloneState,
  sampleState,
  unitAt,
} from '../../fx/dev/sample';
import { createStandIn } from '../../fx/dev/standin';
import { createFxLayer } from '../../fx/index';
import { chooseBotAction } from '../../game/controller';
import type { SwCtx } from '../../game/engine';
import { PALETTE } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import { createRules } from '../../rules';
import { createRng } from '../../rules/rng';
import { SITUATIONS, setupOf } from '../../rules/situations/fixtures';
import type { Action, BattleState, Coord, GameEvent, GameState } from '../../rules/types';

type Groups = GameEvent[][];
type Moment = { id: string; label: string; build(b: BattleState): Groups };
/** A beat to play, or the rules' state to snap to once an action's beats have played. */
type Item = { beat: GameEvent[] } | { snap: GameState };

/** Real playback: the rules on the situations and on Millrace (D-004: content bound once). */
const rules = createRules(loadContent());
const LINES = SITUATIONS.flatMap((s) =>
  s.lines.map((l, i) => ({ id: `s${s.id}-${i}`, label: `S${s.id} ${l.rating}`, sit: s, line: l })),
);
const millraceStart = (): GameState => {
  const content = loadContent();
  let st: GameState = {
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, 'millrace', { seed: 'fx-millrace' })),
  };
  const rng = createRng('fx-deploy');
  for (let i = 0; i < 8 && st.battle?.phase === 'deploy'; i++) {
    const a = chooseBotAction(rules, st, rng);
    if (!a) break;
    st = rules.applyAction(st, a).state;
  }
  return st;
};

const at = (x: number, y: number): Coord => ({ x, y });

function strikeWithDamage(
  b: BattleState,
  c: Coord,
  source: 'bolt' | 'squall' | 'engine',
  from: Coord | null = null,
): Groups {
  const groups = chainGroups(b, c, source, from);
  for (const g of groups) {
    const hits: GameEvent[] = [];
    for (const e of g) {
      const tile = e.type === 'strike' ? e.at : e.type === 'chain' ? e.to : null;
      if (!tile) continue;
      const u = unitAt(b, tile);
      if (u && u.def !== 'siphon' && u.size === 1)
        hits.push({
          type: 'damage',
          unit: u.id,
          at: tile,
          source,
          base: 2,
          amount: 2,
          hpBefore: u.hp,
          hpAfter: Math.max(0, u.hp - 2),
          mods: [],
        });
      if (e.type === 'strike' && b.tiles[tile.y * b.width + tile.x]?.kind === 'house')
        hits.push({
          type: 'houseHit',
          at: tile,
          cause: source,
          glassBefore: b.glass,
          glassAfter: b.glass - 1,
        });
    }
    g.push(...hits);
  }
  return groups;
}

const has = (b: BattleState, id: string) => b.units.find((u) => u.id === id);

const MOMENTS: Moment[] = [
  { id: 'bolt', label: 'Bolt + chain', build: (b) => strikeWithDamage(b, at(2, 2), 'bolt') },
  { id: 'boltDry', label: 'Bolt, dry', build: (b) => strikeWithDamage(b, at(6, 3), 'bolt') },
  { id: 'siphon', label: 'Siphon', build: (b) => strikeWithDamage(b, at(5, 5), 'bolt') },
  {
    id: 'houseBolt',
    label: 'Bolt a house',
    build: (b) => strikeWithDamage(b, at(5, 3), 'bolt'),
  },
  {
    id: 'push',
    label: 'Push to water',
    build: (b) => {
      const u = has(b, 'd1');
      if (!u) return [];
      return [
        [
          {
            type: 'push',
            unit: u.id,
            from: at(u.x, u.y),
            to: at(u.x - 1, u.y),
            dir: 'W',
            cause: 'gust',
          },
        ],
      ];
    },
  },
  {
    id: 'bump',
    label: 'Bump a rock',
    build: (b) => {
      const u = has(b, 'd3');
      if (!u) return [];
      return [
        [
          {
            type: 'bump',
            unit: u.id,
            at: at(u.x, u.y),
            dir: 'E',
            into: { kind: 'tile', tile: 'rock', at: at(7, 4) },
          },
          {
            type: 'damage',
            unit: u.id,
            at: at(u.x, u.y),
            source: 'bump',
            base: 1,
            amount: 1,
            hpBefore: u.hp,
            hpAfter: u.hp - 1,
            mods: [],
          },
        ],
      ];
    },
  },
  {
    id: 'fall',
    label: 'Fall',
    build: (b) => {
      const u = has(b, 'd4');
      if (!u) return [];
      return [
        [{ type: 'push', unit: u.id, from: at(u.x, u.y), to: at(6, 2), dir: 'S', cause: 'gust' }],
        [{ type: 'fall', unit: u.id, at: at(6, 2) }],
      ];
    },
  },
  {
    id: 'lob',
    label: 'Lob a house',
    build: (b) => {
      const u = has(b, 'd4');
      if (!u) return [];
      return [
        [
          {
            type: 'attack',
            unit: u.id,
            intent: { kind: 'lob', x: 5, y: 0, damage: 1 },
            tiles: [at(5, 0)],
          },
        ],
        [
          {
            type: 'houseHit',
            at: at(5, 0),
            cause: 'attack',
            glassBefore: b.glass,
            glassAfter: b.glass - 1,
          },
        ],
      ];
    },
  },
  {
    id: 'flood',
    label: 'Flood',
    build: (b) => {
      const u = has(b, 'd1') ?? b.units.find((x) => x.side === 'drowned' && x.size === 1);
      if (!u) return [];
      const tiles = [at(4, 1), at(5, 1), at(4, 2), at(5, 2)];
      return [
        [{ type: 'attack', unit: u.id, intent: { kind: 'flood', x: 4, y: 1 }, tiles }],
        tiles
          .filter((c) => b.tiles[c.y * 8 + c.x]?.kind === 'ground')
          .map(
            (c) =>
              ({ type: 'tile', at: c, from: 'ground', to: 'water', cause: 'flood' }) as GameEvent,
          ),
      ];
    },
  },
  {
    id: 'death',
    label: 'Death',
    build: (b) => {
      const u = has(b, 'd3') ?? b.units.find((x) => x.side === 'drowned' && x.size === 1);
      if (!u) return [];
      return [
        [
          {
            type: 'damage',
            unit: u.id,
            at: at(u.x, u.y),
            source: 'bolt',
            base: 3,
            amount: 3,
            hpBefore: u.hp,
            hpAfter: 0,
            mods: [],
          },
        ],
        [{ type: 'death', unit: u.id, at: at(u.x, u.y), side: 'drowned', def: u.def }],
      ];
    },
  },
  {
    id: 'wrightDown',
    label: 'Wright down',
    build: (b) => {
      const u = has(b, 'osric');
      if (!u) return [];
      return [[{ type: 'death', unit: u.id, at: at(u.x, u.y), side: 'wright', def: u.def }]];
    },
  },
  {
    id: 'freeze',
    label: 'Freeze',
    build: (b) => {
      const u = has(b, 'd1');
      const g: GameEvent[] = [
        { type: 'tile', at: at(3, 3), from: 'water', to: 'ice', cause: 'rime' },
      ];
      if (u && !u.frozen) g.push({ type: 'freeze', unit: u.id, at: at(u.x, u.y), cause: 'rime' });
      return [g];
    },
  },
  {
    id: 'thaw',
    label: 'Thaw',
    build: (b) => {
      const g: GameEvent[] = [];
      for (const u of b.units)
        if (u.frozen) g.push({ type: 'thaw', unit: u.id, at: at(u.x, u.y), cause: 'roundEnd' });
      return g.length ? [g] : [];
    },
  },
  {
    id: 'mired',
    label: 'Mired',
    build: (b) => {
      const u = has(b, 'hesper');
      return u ? [[{ type: 'mired', unit: u.id, at: at(u.x, u.y) }]] : [];
    },
  },
  {
    id: 'surface',
    label: 'Surface',
    build: (b) => {
      const n = b.nextUnitNum++;
      return [[{ type: 'surface', unit: `s${n}`, def: 'beetle', at: at(1, 1) }]];
    },
  },
  {
    id: 'eaten',
    label: 'Eaten',
    build: (b) => {
      const boss = has(b, 'boss');
      const u = has(b, 'd2');
      if (!boss || !u) return [];
      return [
        [{ type: 'attack', unit: boss.id, intent: { kind: 'pull' }, tiles: [at(u.x, u.y)] }],
        [{ type: 'eaten', unit: u.id, by: boss.id, from: at(u.x, u.y) }],
      ];
    },
  },
  { id: 'rain', label: 'Rain', build: (b) => weather(b, 'rain') },
  { id: 'gust', label: 'Gust', build: (b) => weather(b, 'gust') },
  { id: 'frost', label: 'Frost', build: (b) => weather(b, 'frost') },
  { id: 'squall', label: 'Squall', build: (b) => weather(b, 'squall') },
  { id: 'fog', label: 'Fog', build: (b) => weather(b, 'fog') },
  { id: 'calm', label: 'Calm', build: (b) => weather(b, 'calm') },
  {
    id: 'phase2',
    label: 'Engine wakes',
    build: (b) => {
      const boss = has(b, 'boss');
      if (!boss || boss.phase === 2) return [];
      return [[{ type: 'bossPhase', unit: boss.id, phase: 2, def: 'engine', hp: 6 }]];
    },
  },
  {
    id: 'engineStrike',
    label: 'Engine strikes',
    build: (b) => {
      const boss = has(b, 'boss');
      if (!boss) return [];
      const tiles = [at(3, 3), at(1, 5)];
      const groups: Groups = [
        [{ type: 'attack', unit: boss.id, intent: { kind: 'strikes', tiles, damage: 2 }, tiles }],
      ];
      for (const t of tiles) groups.push(...strikeWithDamage(b, t, 'engine', at(boss.x, boss.y)));
      return groups;
    },
  },
  {
    id: 'heaviest',
    label: 'Heaviest',
    build: (b) => {
      // Everything at once: the Engine wakes under a squall, while bolts chain the river.
      const boss = has(b, 'boss');
      const marks = [at(2, 1), at(3, 4), at(6, 6)];
      const sq = card('squall', { marks });
      const first: GameEvent[] = [{ type: 'almanacDraw', card: sq, reshuffled: false }];
      if (boss && boss.phase !== 2)
        first.push({ type: 'bossPhase', unit: boss.id, phase: 2, def: 'engine', hp: 6 });
      const groups: Groups = [first, [{ type: 'weather', card: sq }]];
      const chains = [
        strikeWithDamage(b, at(2, 2), 'bolt'),
        ...marks.map((m) => strikeWithDamage(b, m, 'squall')),
      ];
      for (let d = 0; ; d++) {
        const g: GameEvent[] = [];
        for (const c of chains) if (c[d]) g.push(...c[d]!);
        if (!g.length) break;
        groups.push(g);
      }
      groups.push([
        { type: 'weather', card: card('rain', { axis: 'row', bands: [4, 5], wide: true }) },
      ]);
      return groups;
    },
  },
];

function weather(
  b: BattleState,
  kind: 'rain' | 'gust' | 'frost' | 'squall' | 'fog' | 'calm',
): Groups {
  switch (kind) {
    case 'rain': {
      const c = card('rain', { axis: 'row', bands: [3] });
      return [
        [{ type: 'almanacDraw', card: c, reshuffled: false }],
        [
          { type: 'weather', card: c },
          { type: 'wet', tiles: bandGround(b, 'row', 3), turns: 2 },
        ],
      ];
    }
    case 'gust': {
      const c = card('gust', { axis: 'row', bands: [3], dir: 'W' });
      const pushes: GameEvent[] = [];
      for (const u of b.units)
        if (u.y === 3 && u.size === 1 && u.x > 0)
          pushes.push({
            type: 'push',
            unit: u.id,
            from: at(u.x, u.y),
            to: at(u.x - 1, u.y),
            dir: 'W',
            cause: 'weather',
          });
      return [
        [{ type: 'almanacDraw', card: c, reshuffled: false }],
        [{ type: 'weather', card: c }, ...pushes],
      ];
    }
    case 'frost': {
      const c = card('frost', { axis: 'col', bands: [2] });
      const g: GameEvent[] = [{ type: 'weather', card: c }];
      for (const w of bandWater(b, 'col', 2))
        g.push({ type: 'tile', at: w, from: 'water', to: 'ice', cause: 'frost' });
      for (const u of b.units)
        if (u.x === 2 && !u.frozen)
          g.push({ type: 'freeze', unit: u.id, at: at(u.x, u.y), cause: 'frost' });
      return [[{ type: 'almanacDraw', card: c, reshuffled: false }], g];
    }
    case 'squall': {
      const marks = [at(1, 3), at(4, 4), at(6, 7)];
      const c = card('squall', { marks });
      const groups: Groups = [
        [{ type: 'almanacDraw', card: c, reshuffled: false }],
        [{ type: 'weather', card: c }],
      ];
      for (const m of marks) groups.push(...strikeWithDamage(b, m, 'squall'));
      return groups;
    }
    case 'fog': {
      const c = card('fog', { hide: 1 });
      return [
        [{ type: 'almanacDraw', card: c, reshuffled: false }],
        [{ type: 'weather', card: c }],
      ];
    }
    case 'calm': {
      const c = card('calm');
      return [
        [{ type: 'almanacDraw', card: c, reshuffled: false }],
        [
          { type: 'weather', card: c },
          { type: 'calm', wideNext: true },
        ],
      ];
    }
  }
}

const STYLE = `
.fxdev { position: absolute; z-index: 5; display: flex; flex-wrap: wrap; align-content: flex-start;
  gap: 4px; padding: 6px; overflow-y: auto; overscroll-behavior: contain; pointer-events: auto;
  background: ${PALETTE.outline}cc; box-sizing: border-box;
  top: 0; right: 0; bottom: 0; width: min(208px, 30vw); }
.fxdev button { min-height: 44px; min-width: 44px; flex: 1 1 92px; padding: 0 6px;
  font: 600 13px/1.1 system-ui, sans-serif; color: ${PALETTE.outline}; background: ${PALETTE.whitewash};
  border: 1px solid ${PALETTE.outline}; border-radius: 3px; touch-action: manipulation; }
.fxdev button[data-kind='reset'] { background: ${PALETTE.bone}; }
.fxdev button[data-kind='heavy'] { background: ${PALETTE.lamp}; }
.fxdev__h { flex: 1 1 100%; margin: 6px 0 0; font: 700 11px/1.2 system-ui, sans-serif;
  letter-spacing: 0.06em; text-transform: uppercase; color: ${PALETTE.bone}; }
.fxdev button[data-kind='rules'] { background: ${PALETTE.bone}; }
.fxdev__stat { flex: 1 1 100%; margin: 2px 0 0; font: 11px/1.3 ui-monospace, monospace;
  color: ${PALETTE.bone}; white-space: pre; overflow: hidden; }
@media (orientation: portrait) {
  .fxdev { top: auto; left: 0; width: auto; height: 32vh; }
}
`;

/** Frame-time ring for the probe (no per-frame allocation). */
class Ring {
  readonly v: Float64Array;
  n = 0;
  constructor(size: number) {
    this.v = new Float64Array(size);
  }
  push(x: number): void {
    this.v[this.n % this.v.length] = x;
    this.n++;
  }
  reset(): void {
    this.n = 0;
  }
  summary(): { n: number; mean: number; p50: number; p95: number; max: number } {
    const k = Math.min(this.n, this.v.length);
    const a = Array.from(this.v.subarray(0, k)).sort((p, q) => p - q);
    const mean = k ? a.reduce((s, x) => s + x, 0) / k : 0;
    const q = (f: number) => (k ? a[Math.min(k - 1, Math.floor(f * k))]! : 0);
    const r = (x: number) => Math.round(x * 100) / 100;
    return { n: k, mean: r(mean), p50: r(q(0.5)), p95: r(q(0.95)), max: r(k ? a[k - 1]! : 0) };
  }
}

export default function fxScene(ctx: SwCtx, _routes: DevRoutes): Scene<unknown, Frame, Camera> {
  let state: GameState = sampleState();
  let board: ReturnType<typeof createStandIn> | null = null;
  let fx: ReturnType<typeof createFxLayer> | null = null;
  let panel: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;
  let stat: HTMLElement | null = null;
  let queue: Item[] = [];
  let source: 'sample' | 'rules' = 'sample';
  const botRng = createRng('fx-bot');
  let wait = 0;
  let pendingSync = false;
  let raf = 0;
  let offResize: (() => void) | null = null;
  let last = 0;
  const frames = new Ring(2048);
  const fxMs = new Ring(2048);
  const cpu = new Ring(2048);
  const gpu = new Ring(2048);
  let fxT = 0;

  const load = (st: GameState, from: 'sample' | 'rules') => {
    queue = [];
    wait = 0;
    pendingSync = false;
    source = from;
    state = cloneState(st);
    board?.sync(state);
    fx?.sync(state);
  };
  /** Dispatch real actions from `st` and queue their events, beat by beat. */
  const dispatch = (st: GameState, actions: readonly Action[]) => {
    let cur = st;
    for (const a of actions) {
      const r = rules.applyAction(cur, a);
      for (const b of beats(r.events)) queue.push({ beat: b });
      queue.push({ snap: r.state });
      cur = r.state;
    }
  };
  const run = (id: string): boolean => {
    const line = LINES.find((x) => x.id === id);
    if (line) {
      const st: GameState = {
        version: 1,
        run: null,
        battle: rules.newBattle(setupOf(line.sit, line.line)),
      };
      load(st, 'rules');
      dispatch(st, line.line.actions);
      return true;
    }
    if (id === 'millrace') {
      // The next turn starts from where this one ends: wait for it.
      if (queue.length > 0) return false;
      if (source !== 'rules' || state.battle?.mapId !== 'millrace' || state.battle.result)
        load(millraceStart(), 'rules');
      // The bot plays one whole turn: its moves and abilities, then End turn.
      const actions: Action[] = [];
      let st = state;
      for (let i = 0; i < 16; i++) {
        const a = chooseBotAction(rules, st, botRng);
        if (!a || a.type === 'rewind' || a.type === 'undoMove') continue;
        actions.push(a);
        st = rules.applyAction(st, a).state;
        if (a.type === 'endTurn' || st.battle?.result) break;
      }
      dispatch(state, actions);
      return true;
    }
    const m = MOMENTS.find((x) => x.id === id);
    if (!m) return false;
    if (source !== 'sample') load(sampleState(), 'sample');
    const groups = m.build(state.battle!);
    for (const g of groups) if (g.length > 0) queue.push({ beat: g });
    return true;
  };
  const reset = () => load(sampleState(), 'sample');

  const tick = (now: number) => {
    if (last) frames.push(now - last);
    last = now;
    const t = ctx.renderer.timing;
    if (t) {
      cpu.push(t.cpuMs);
      gpu.push(t.gpuMs);
    }
    raf = requestAnimationFrame(tick);
  };

  return {
    name: 'dev:fx',
    enter() {
      const post = neutralPostSettings();
      post.bloom = {
        ...post.bloom,
        enabled: true,
        intensity: 0.7,
        threshold: 1.0,
        knee: 0.35,
        scatter: 0.65,
      };
      post.ao = { ...post.ao, enabled: true, radius: 0.5, intensity: 0.9, bias: 0.03, power: 1.3 };
      post.vignette = {
        ...post.vignette,
        intensity: 0.35,
        radius: 0.6,
        softness: 0.6,
        color: [0, 0.01, 0.012],
      };
      post.grade = {
        ...post.grade,
        tonemap: 'aces',
        exposure: 1.15,
        saturation: 1.05,
        contrast: 1.05,
      };
      ctx.post.set(post);
      ctx.renderer.timingEvery = 1;

      board = createStandIn(ctx);
      fx = createFxLayer(ctx, board);
      board.sync(state);
      fx.sync(state);

      const doc = ctx.ui.layers.panels.ownerDocument;
      style = doc.createElement('style');
      style.textContent = STYLE;
      doc.head.append(style);
      panel = doc.createElement('nav');
      panel.className = 'fxdev';
      panel.dataset.testid = 'fx-panel';
      const add = (label: string, kind: string, fn: () => void, id: string) => {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.dataset.kind = kind;
        btn.dataset.testid = `fx-${id}`;
        btn.addEventListener('click', fn);
        panel!.append(btn);
      };
      const head = (text: string) => {
        const h = doc.createElement('p');
        h.className = 'fxdev__h';
        h.textContent = text;
        panel!.append(h);
      };
      head('Rules: situations');
      for (const l of LINES) add(l.label, 'rules', () => run(l.id), l.id);
      head('Rules: Millrace');
      add('Bot turn', 'rules', () => run('millrace'), 'millrace');
      head('Staged (sample board)');
      add('Reset', 'reset', reset, 'reset');
      for (const m of MOMENTS)
        add(m.label, m.id === 'heaviest' ? 'heavy' : 'fx', () => run(m.id), m.id);
      stat = doc.createElement('p');
      stat.className = 'fxdev__stat';
      panel.append(stat);
      ctx.ui.layers.panels.append(panel);
      const inset = () => {
        if (!panel || !board) return;
        const r = panel.getBoundingClientRect();
        const portrait = innerHeight > innerWidth;
        board.setInset(portrait ? 0 : r.width / innerWidth, portrait ? r.height / innerHeight : 0);
      };
      inset();
      offResize = ctx.surface.onResize(inset);

      raf = requestAnimationFrame(tick);
      if (import.meta.env.DEV) {
        (window as unknown as { __swFx: unknown }).__swFx = {
          moments: MOMENTS.map((m) => m.id),
          lines: LINES.map((l) => l.id),
          state: () => state,
          run,
          reset,
          busy: () => queue.length > 0 || wait > 0,
          forceScale: (k: number | null) => fx?.debug.forceScale(k),
          scale: () => fx?.debug.scale,
          stats: () => fx?.debug.stats(),
          resetTiming: () => {
            frames.reset();
            fxMs.reset();
            cpu.reset();
            gpu.reset();
          },
          timing: () => ({
            frame: frames.summary(),
            fx: fxMs.summary(),
            cpu: cpu.summary(),
            gpu: gpu.summary(),
            source: ctx.renderer.timing?.source ?? null,
            draws: ctx.renderer.stats,
          }),
        };
      }
    },
    exit() {
      cancelAnimationFrame(raf);
      offResize?.();
      panel?.remove();
      style?.remove();
      fx?.dispose();
      board?.dispose();
      fx = null;
      board = null;
      const post = neutralPostSettings();
      post.grade.tonemap = 'none';
      ctx.post.set(post);
      if (import.meta.env.DEV) delete (window as unknown as { __swFx?: unknown }).__swFx;
    },
    update(dt) {
      if (!fx || !board) return;
      const t0 = performance.now();
      wait -= dt;
      while (wait <= 0 && queue.length > 0) {
        const item = queue.shift()!;
        if ('snap' in item) {
          // The action is over: the board takes the rules' own state.
          state = cloneState(item.snap);
          board.sync(state);
          continue;
        }
        wait = fx.play(item.beat, state);
        apply(state, item.beat);
        board.sync(state);
        pendingSync = true;
      }
      if (wait <= -0.4 && queue.length === 0 && pendingSync) {
        // A beat after a moment ends: snap fx to the state, as the battle scene does after a turn.
        pendingSync = false;
        fx.sync(state);
      }
      fx.update(dt);
      fxT = performance.now() - t0;
    },
    render(frame) {
      if (!fx || !board) return;
      board.render(frame, 1);
      const t0 = performance.now();
      fx.render(frame, 1);
      fxMs.push(fxT + performance.now() - t0);
      if (stat && frames.n % 30 === 0) {
        const s = fx.debug.stats();
        stat.textContent = `k ${fx.debug.scale.toFixed(2)}  p ${s.particles}  arcs ${s.arcs}`;
      }
    },
  };
}
