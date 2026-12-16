/**
 * `?scene=hud`: the HUD over a stand-in board, for building and screenshotting it without the
 * battle lane. The board is a flat SVG diamond drawn from a rules situation
 * (src/rules/situations/fixtures.ts, `?situation=1-9`, default 5), built by hand since this lane
 * does not run the rules. Tap a tile or unit to inspect it; tap a wright to select it.
 *
 * The Dev button (top-left of the board) fires sample events and previews. The same levers are
 * on `window.__swHud` for the e2e and screenshots: `fire(name)`, `situation(n)`, `select(id)`.
 *
 * Dev only: main.ts loads `scenes/dev/*` behind `import.meta.env.DEV`.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { h } from '@thunderclap-engine/engine/ui';
import { exposeOverflows } from '../../game/dev';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import type { Pick } from '../../game/view';
import { createRng } from '../../rules/rng';
import { SITUATIONS, type Situation } from '../../rules/situations/fixtures';
import type {
  BattleState,
  GameEvent,
  GameState,
  Preview,
  Tile,
  TileKind,
  Unit,
  UnitId,
} from '../../rules/types';
import type { HudLayer } from '../../ui';
import { createHud } from '../../ui';

const SEA = linearRgb(PALETTE.deepSea);
const SVG_NS = 'http://www.w3.org/2000/svg';

const MAX_HP: Record<string, number> = {
  wren: 3,
  osric: 3,
  hesper: 3,
  beetle: 2,
  spitter: 2,
  shellback: 3,
  siphon: 2,
  tidecaller: 2,
  maelstrom: 8,
};

const TILE_OF: Record<string, TileKind> = {
  g: 'ground',
  d: 'ground',
  w: 'water',
  i: 'ice',
  c: 'chasm',
  r: 'rock',
  M: 'mountain',
  h: 'house',
};

/** A BattleState for a situation, by hand (the rules lane's newBattle does this for real). */
export function battleOf(s: Situation): BattleState {
  const rows = s.map.rows;
  const width = rows[0]?.length ?? 0;
  const height = rows.length;
  const tiles: Tile[] = [];
  for (const row of rows) {
    for (const ch of row) {
      tiles.push({ kind: TILE_OF[ch] ?? 'ground', wet: ch === 'd' ? 2 : 0, hits: 0 });
    }
  }
  for (const w of s.wet ?? []) {
    const t = tiles[w.y * width + w.x];
    if (t) t.wet = w.turns;
  }
  let order = 0;
  const units: Unit[] = s.units.map((u) => {
    const wright = u.def === 'wren' || u.def === 'osric' || u.def === 'hesper';
    const max = MAX_HP[u.def] ?? 2;
    return {
      id: u.id,
      def: u.def,
      side: wright ? 'wright' : 'drowned',
      x: u.x,
      y: u.y,
      size: u.def === 'maelstrom' ? 2 : 1,
      hp: u.hp ?? max,
      maxHp: max,
      frozen: false,
      mired: false,
      charge: 0,
      order: wright ? 0 : ++order,
      moved: false,
      acted: false,
      moveFrom: null,
      moveSeq: -1,
      intent: u.intent ?? null,
      phase: 1,
    };
  });
  const rng = createRng(`hud-${s.id}`);
  const b: BattleState = {
    mapId: s.map.id,
    regionId: s.map.region,
    kind: s.map.kind,
    width,
    height,
    tiles,
    units,
    deploy: [],
    spawnZone: [],
    spawns: s.spawns.map((m) => ({ ...m })),
    spawnSchedule: [0],
    enemyPool: [],
    turn: s.turn,
    turnLimit: s.map.turnLimit,
    phase: 'player',
    glass: s.glass,
    glassMax: 7,
    almanac: { deck: [], discard: [], current: { ...s.card }, wideNext: false },
    upgrades: [],
    rewindsLeft: 1,
    turnStart: null,
    seq: 0,
    lastAbilitySeq: -1,
    nextOrder: order + 1,
    nextUnitNum: 1,
    rng: { ai: rng, weather: { ...rng }, deck: { ...rng }, spawn: { ...rng } },
    stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
    result: null,
  };
  const { turnStart: _t, ...snap } = b;
  b.turnStart = structuredClone(snap);
  return b;
}

function preview(state: GameState, events: GameEvent[]): Preview {
  let housesHit = 0;
  let kills = 0;
  let wrightDamage = 0;
  let wrightsDown = 0;
  for (const e of events) {
    if (e.type === 'houseHit') housesHit++;
    else if (e.type === 'death' && e.side === 'drowned') kills++;
    else if (
      e.type === 'damage' &&
      (e.unit === 'wren' || e.unit === 'osric' || e.unit === 'hesper')
    )
      wrightDamage += e.amount;
    else if (e.type === 'wrightDown') wrightsDown++;
  }
  return { state, events, summary: { housesHit, kills, wrightDamage, wrightsDown } };
}

const dmg = (unit: UnitId, amount: number, hp: number): GameEvent => ({
  type: 'damage',
  unit,
  at: { x: 0, y: 0 },
  source: 'bolt',
  base: amount,
  amount,
  hpBefore: hp,
  hpAfter: hp - amount,
  mods: [],
});

export default function createHudDevScene(
  ctx: SwCtx,
  routes: DevRoutes,
): Scene<unknown, Frame, Camera> {
  let hud: HudLayer | null = null;
  let state: GameState = { version: 1, run: null, battle: null };
  let sit = SITUATIONS[(routes.situation ?? 5) - 1] ?? (SITUATIONS[0] as Situation);
  let selUnit: UnitId | null = null;
  let selAbility: string | null = null;
  let pending = 0;
  let queue: { events: GameEvent[]; after: () => void }[] = [];
  let busy = false;
  const offs: (() => void)[] = [];
  const log: string[] = [];

  // ---- Stand-in board ----
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'sw-devboard');
  svg.style.cssText =
    'position:absolute;left:0;top:0;overflow:visible;pointer-events:auto;touch-action:none';
  const devBtn = h(
    'button',
    {
      class: 'sw-hb',
      type: 'button',
      style:
        'position:absolute;pointer-events:auto;min-height:44px;min-width:44px;font:700 14px var(--sw-font-display);background:var(--sw-slate);color:var(--sw-bone);border:1px dashed var(--sw-moss);border-radius:4px',
      on: { click: () => openDev() },
    },
    'Dev',
  );

  const b = (): BattleState => state.battle as BattleState;

  function drawBoard(): void {
    const r = ctx.ui.layout.freeRect;
    const bs = state.battle;
    if (!bs) return;
    const n = bs.width + bs.height;
    const tw = Math.min((r.width * 0.94 * 2) / n, (r.height * 0.9 * 4) / n);
    const th = tw / 2;
    const ox = r.x + r.width / 2 - ((bs.width - bs.height) * tw) / 4;
    const oy = r.y + (r.height - (n * th) / 2) / 2;
    const pos = (x: number, y: number) => ({
      x: ox + ((x - y) * tw) / 2,
      y: oy + ((x + y) * th) / 2,
    });
    svg.replaceChildren();
    const fill: Record<TileKind, string> = {
      ground: PALETTE.moss,
      water: PALETTE.tide,
      ice: PALETTE.rime,
      chasm: PALETTE.outline,
      rock: PALETTE.slate,
      mountain: PALETTE.slate,
      house: PALETTE.slate,
    };
    const c = bs.almanac.current;
    for (let y = 0; y < bs.height; y++) {
      for (let x = 0; x < bs.width; x++) {
        const t = bs.tiles[y * bs.width + x] as Tile;
        const p = pos(x, y);
        const poly = document.createElementNS(SVG_NS, 'polygon');
        poly.setAttribute(
          'points',
          `${p.x},${p.y} ${p.x + tw / 2},${p.y + th / 2} ${p.x},${p.y + th} ${p.x - tw / 2},${p.y + th / 2}`,
        );
        const wet = t.kind === 'ground' && t.wet > 0;
        poly.setAttribute('fill', wet ? '#3c5a4a' : fill[t.kind]);
        poly.setAttribute('stroke', PALETTE.outline);
        poly.setAttribute('stroke-width', '1');
        const band =
          c &&
          ((c.axis === 'row' && c.bands.includes(y)) || (c.axis === 'col' && c.bands.includes(x)));
        if (band) poly.setAttribute('stroke', PALETTE.bone);
        poly.addEventListener('click', () => pickAt(x, y));
        svg.append(poly);
        if (t.kind === 'house') {
          const win = document.createElementNS(SVG_NS, 'rect');
          win.setAttribute('x', String(p.x - tw * 0.08));
          win.setAttribute('y', String(p.y + th * 0.3));
          win.setAttribute('width', String(tw * 0.16));
          win.setAttribute('height', String(th * 0.3));
          win.setAttribute('fill', t.hits > 0 ? PALETTE.outline : PALETTE.lamp);
          win.setAttribute('pointer-events', 'none');
          svg.append(win);
        }
      }
    }
    for (const u of bs.units) {
      const p = pos(u.x, u.y);
      const g = document.createElementNS(SVG_NS, 'g');
      const circ = document.createElementNS(SVG_NS, 'circle');
      circ.setAttribute('cx', String(p.x));
      circ.setAttribute('cy', String(p.y + th / 2 - th * 0.15));
      circ.setAttribute('r', String(th * 0.42));
      const wright = u.side === 'wright';
      const col: Record<string, string> = { wren: '#f2d98c', osric: '#cfeee2', hesper: '#a8e1ff' };
      circ.setAttribute('fill', wright ? (col[u.def] ?? PALETTE.bone) : PALETTE.deepSea);
      circ.setAttribute(
        'stroke',
        u.id === selUnit ? PALETTE.lamp : wright ? PALETTE.outline : PALETTE.signal,
      );
      circ.setAttribute('stroke-width', u.id === selUnit ? '3' : '2');
      const lab = document.createElementNS(SVG_NS, 'text');
      lab.setAttribute('x', String(p.x));
      lab.setAttribute('y', String(p.y + th / 2 - th * 0.15 + th * 0.15));
      lab.setAttribute('text-anchor', 'middle');
      lab.setAttribute('font-size', String(th * 0.42));
      lab.setAttribute('font-family', 'var(--sw-font-display)');
      lab.setAttribute('font-weight', '900');
      lab.setAttribute('fill', wright ? PALETTE.outline : PALETTE.bone);
      lab.setAttribute('pointer-events', 'none');
      lab.textContent = u.def.charAt(0).toUpperCase();
      g.append(circ, lab);
      g.addEventListener('click', (e) => {
        e.stopPropagation();
        pickUnit(u);
      });
      svg.append(g);
      if (u.intent && (u.intent.kind === 'melee' || u.intent.kind === 'lob')) {
        const tx = u.intent.kind === 'melee' ? u.x + u.intent.dx : u.intent.x;
        const ty = u.intent.kind === 'melee' ? u.y + u.intent.dy : u.intent.y;
        const q = pos(tx, ty);
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', String(p.x));
        line.setAttribute('y1', String(p.y + th / 2));
        line.setAttribute('x2', String(q.x));
        line.setAttribute('y2', String(q.y + th / 2));
        line.setAttribute('stroke', PALETTE.signal);
        line.setAttribute('stroke-width', '2');
        line.setAttribute('stroke-dasharray', '4 3');
        line.setAttribute('pointer-events', 'none');
        svg.append(line);
      }
    }
    devBtn.style.left = `${r.x + 6}px`;
    devBtn.style.top = `${r.y + 6}px`;
  }

  function pickUnit(u: Unit): void {
    const pick: Pick = { kind: 'unit', unit: u.id, x: u.x, y: u.y };
    hud?.inspect(pick, state);
    if (u.side === 'wright') select(u.id);
  }

  function pickAt(x: number, y: number): void {
    hud?.inspect({ kind: 'tile', x, y }, state);
  }

  function select(id: UnitId | null, ability: string | null = null): void {
    selUnit = id;
    selAbility = ability;
    hud?.setSelection({ unit: id, ability });
    drawBoard();
  }

  function load(s: Situation): void {
    sit = s;
    state = { version: 1, run: null, battle: battleOf(s) };
    select(null);
    hud?.inspect(null, state);
    hud?.showPreview(null);
    hud?.setForecast(null);
    hud?.sync(state);
    drawBoard();
  }

  /** Play one group the way the battle scene will: wait max(play), then sync. */
  function play(events: GameEvent[], after: () => void = () => {}): void {
    queue.push({ events, after });
    if (!busy) next();
  }
  function next(): void {
    const g = queue.shift();
    if (!g) {
      busy = false;
      hud?.setBusy(false);
      return;
    }
    if (!busy) {
      busy = true;
      hud?.setBusy(true);
    }
    g.after();
    pending = hud?.play(g.events, state) ?? 0;
    pendingAfter = () => {
      hud?.sync(state);
      drawBoard();
      next();
    };
  }
  let pendingAfter: (() => void) | null = null;

  const step = (s: Parameters<typeof stepEv>[0]) => stepEv(s);
  function stepEv(
    s: 'telegraph' | 'almanac' | 'player' | 'weather' | 'drowned' | 'surface',
  ): GameEvent {
    return { type: 'step', step: s, turn: b().turn };
  }

  function houseHit(): void {
    const bs = b();
    const i = bs.tiles.findIndex((t) => t.kind === 'house' && t.hits === 0);
    const before = bs.glass;
    play(
      [
        {
          type: 'houseHit',
          at: { x: i % bs.width, y: Math.floor(i / bs.width) },
          cause: 'melee',
          glassBefore: before,
          glassAfter: Math.max(0, before - 1),
        },
      ],
      () => {
        if (i >= 0) (bs.tiles[i] as Tile).hits++;
        bs.glass = Math.max(0, before - 1);
        bs.stats.housesHit++;
      },
    );
  }

  const fires: Record<string, () => void> = {
    turn: () =>
      play([step('weather')], () => {}) ||
      play([step('drowned')]) ||
      houseHit() ||
      play([step('surface')]) ||
      play([step('telegraph')], () => {
        b().turn = Math.min(b().turn + 1, b().turnLimit || 99);
      }) ||
      play([step('almanac')]) ||
      play([step('player')]),
    houseHit,
    glassRestored: () => {
      const bs = b();
      const before = bs.glass;
      play(
        [
          {
            type: 'glassRestored',
            glassBefore: before,
            glassAfter: Math.min(bs.glassMax, before + 1),
          },
        ],
        () => {
          bs.glass = Math.min(bs.glassMax, before + 1);
        },
      );
    },
    won: () =>
      play([{ type: 'battleWon', reason: 'survived' }], () => {
        b().phase = 'won';
        b().result = { outcome: 'won', reason: 'survived' };
        b().stats.kills = 4;
      }),
    lost: () =>
      play([{ type: 'battleLost', reason: 'glassEmpty' }], () => {
        b().glass = 0;
        b().phase = 'lost';
        b().result = { outcome: 'lost', reason: 'glassEmpty' };
      }),
    preview: () => {
      select('wren', 'bolt');
      hud?.showPreview(
        preview(state, [
          dmg('B2', 2, 2),
          { type: 'death', unit: 'B2', at: { x: 4, y: 3 }, side: 'drowned', def: 'beetle' },
          dmg('hesper', 1, 3),
        ]),
      );
    },
    forecastWarn: () =>
      hud?.setForecast(
        preview(state, [
          { type: 'houseHit', at: { x: 1, y: 4 }, cause: 'lob', glassBefore: 4, glassAfter: 3 },
        ]),
      ),
    forecastSafe: () => hud?.setForecast(preview(state, [])),
    clearPreview: () => {
      hud?.showPreview(null);
      hud?.setForecast(null);
    },
    moved: () => {
      const w = b().units.find((u) => u.id === 'osric');
      if (!w) return;
      w.moveFrom = { x: w.x, y: w.y };
      w.moved = true;
      b().seq++;
      w.moveSeq = b().seq;
      w.y = Math.min(w.y + 1, b().height - 1);
      hud?.sync(state);
      drawBoard();
    },
    busy: () => {
      busy = !busy;
      hud?.setBusy(busy);
    },
    help: () => hud?.setHelp('Tap Wren, then tap a beetle to bolt it.'),
    noHelp: () => hud?.setHelp(null),
    inspectDrowned: () => {
      const u = b().units.find((x) => x.side === 'drowned');
      if (u) pickUnit(u);
    },
    inspectTile: () => pickAt(1, 4),
  };

  function openDev(): void {
    const grid = h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;max-width:420px' });
    for (const k of Object.keys(fires)) {
      grid.append(
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            on: {
              click: () => {
                panel.close();
                fires[k]?.();
              },
            },
          },
          k,
        ),
      );
    }
    for (const s of SITUATIONS) {
      grid.append(
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            on: {
              click: () => {
                panel.close();
                load(s);
              },
            },
          },
          `Sit ${s.id}`,
        ),
      );
    }
    const panel = ctx.ui.stack.push({
      content: h(
        'div',
        { class: 'sw-panel' },
        h('p', { class: 'sw-panel__note' }, `Situation ${sit.id}: ${sit.name}`),
        grid,
        h('p', { class: 'sw-panel__note' }, log.slice(-4).join(' · ')),
      ),
      title: 'HUD dev',
      modal: true,
      dismissible: true,
      closeOnBackdrop: true,
    });
  }

  return {
    name: 'dev:hud',
    enter() {
      hud = createHud(ctx);
      offs.push(
        hud.onIntent((i) => {
          log.push(i.kind);
          switch (i.kind) {
            case 'selectUnit':
              select(i.unit);
              break;
            case 'chooseAbility':
              select(i.unit, i.ability);
              break;
            case 'cancel':
              select(selUnit);
              hud?.showPreview(null);
              break;
            case 'endTurn':
              fires.turn?.();
              break;
            case 'skip':
              pending = 0;
              break;
            case 'undoMove': {
              const w = b().units.find((u) => u.id === i.unit);
              if (w?.moveFrom) {
                w.x = w.moveFrom.x;
                w.y = w.moveFrom.y;
                w.moved = false;
                w.moveFrom = null;
                w.moveSeq = -1;
                hud?.sync(state);
                drawBoard();
              }
              break;
            }
            case 'rewind':
              play([{ type: 'rewind', rewindsLeft: 0 }], () => {
                const t = b().turnStart;
                state = {
                  ...state,
                  battle: {
                    ...structuredClone(t as Omit<BattleState, 'turnStart'>),
                    turnStart: t,
                    rewindsLeft: 0,
                  },
                };
              });
              break;
            default:
              break;
          }
        }),
        hud.onExtra((e) => log.push(e.kind)),
        ctx.ui.layout.onChange(() => drawBoard()),
      );
      ctx.ui.layers.hud.append(svg);
      ctx.ui.layers.layout.append(devBtn);
      load(sit);
      exposeOverflows(ctx);
      (window as unknown as { __swHud: unknown }).__swHud = {
        fire: (name: string) => fires[name]?.(),
        situation: (n: number) => {
          const s = SITUATIONS[n - 1];
          if (s) load(s);
        },
        select: (id: string | null, ability: string | null = null) => select(id, ability),
        inspect: (x: number, y: number) => pickAt(x, y),
        log,
      };
    },
    exit() {
      for (const off of offs) off();
      offs.length = 0;
      hud?.dispose();
      hud = null;
      svg.remove();
      devBtn.remove();
      queue = [];
    },
    update(dt) {
      hud?.update(dt);
      if (pendingAfter) {
        pending -= dt;
        if (pending <= 0) {
          const f = pendingAfter;
          pendingAfter = null;
          f();
        }
      }
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}
