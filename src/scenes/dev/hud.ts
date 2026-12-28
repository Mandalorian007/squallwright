/**
 * `?scene=hud`: the HUD over a stand-in board, driven by the real rules. By default it starts
 * Millrace (`createRules(loadContent())`, `setupForMap('millrace')`), auto-deploys the wrights and
 * plays the real event stream; `?situation=1-9` loads a rules situation instead (built by hand by
 * src/ui/testing.ts, then played by the same rules).
 *
 * Tap a wright to select it, tap a tile to move there. Pick an ability, tap a target once to see
 * the real `previewAction` readout, and tap it again to do it. End turn shows `forecastTurn`.
 *
 * The Dev button fires the synthetic events the rules can't reach on demand (a win, a loss, a
 * banner). The same levers are on `window.__swHud` for the screenshots: `fire(name)`,
 * `situation(n)`, `millrace()`, `select(id, ability)`, `tap(x, y)`, `inspect(x, y)`.
 *
 * Dev only: main.ts loads `scenes/dev/*` behind `import.meta.env.DEV`.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { h } from '@thunderclap-engine/engine/ui';
import { createAudioLayer, type SwAudio } from '../../audio';
import { loadContent, setupForMap } from '../../content';
import { exposeOverflows } from '../../game/dev';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE, WRIGHT_PALETTE } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import type { HudPart, Pick } from '../../game/view';
import { createRules } from '../../rules';
import { SITUATIONS, type Situation } from '../../rules/situations/fixtures';
import type {
  AbilityId,
  Action,
  BattleState,
  GameEvent,
  GameState,
  Tile,
  TileKind,
  Unit,
  UnitId,
  WrightId,
} from '../../rules/types';
import type { HudLayer } from '../../ui';
import { createHud } from '../../ui';
import { battleOf } from '../../ui/testing';

const SEA = linearRgb(PALETTE.deepSea);
const SVG_NS = 'http://www.w3.org/2000/svg';

export default function createHudDevScene(
  ctx: SwCtx,
  routes: DevRoutes,
): Scene<unknown, Frame, Camera> {
  let hud: HudLayer | null = null;
  let audio: SwAudio | null = null;
  let state: GameState = { version: 1, run: null, battle: null };
  const content = loadContent();
  const rules = createRules(content);
  let source = routes.situation ? `Situation ${routes.situation}` : 'Millrace';
  let selUnit: UnitId | null = null;
  let selAbility: AbilityId | null = null;
  /** The ability target the last tap previewed: a second tap on it commits. */
  let armedAt: string | null = null;
  let targets = new Set<string>();
  let moves = new Set<string>();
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
        const k = `${x},${y}`;
        if (targets.has(k) || moves.has(k)) {
          poly.setAttribute('stroke', PALETTE.whitewash);
          poly.setAttribute('stroke-width', k === armedAt ? '3' : '2');
          poly.setAttribute('stroke-dasharray', k === armedAt ? '' : '5 3');
        }
        poly.addEventListener('click', () => tap(x, y));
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
      const col: Record<string, string> = WRIGHT_PALETTE;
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
        if (selAbility && targets.has(`${u.x},${u.y}`)) tap(u.x, u.y);
        else pickUnit(u);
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
    // fit34: at the head of the free space, just right of its middle. On the left it lay over the
    // help line on a phone on its side; Sound and Pause have the right.
    devBtn.style.left = `${r.x + r.width / 2 + 20}px`;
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
    selAbility = ability as AbilityId | null;
    armedAt = null;
    targets = new Set();
    moves = new Set();
    if (id && state.battle?.phase === 'player') {
      for (const a of rules.legalActions(state)) {
        if (a.type === 'ability' && a.unit === id && a.ability === selAbility)
          targets.add(`${a.x},${a.y}`);
        else if (a.type === 'move' && a.unit === id && !selAbility) moves.add(`${a.x},${a.y}`);
      }
    }
    hud?.setSelection({ unit: id, ability });
    drawBoard();
  }

  function begin(next: GameState, events: GameEvent[]): void {
    queue = [];
    pendingAfter = null;
    state = next;
    select(null);
    hud?.inspect(null, state);
    hud?.showPreview(null);
    hud?.setForecast(null);
    hud?.sync(state);
    drawBoard();
    if (events.length) playEvents(events);
    else refreshForecast();
  }

  function load(s: Situation): void {
    source = `Situation ${s.id}: ${s.name}`;
    begin({ version: 1, run: null, battle: battleOf(s) }, []);
  }

  /** Millrace through the real rules, with the wrights auto-deployed on the first legal tiles. */
  function millrace(seed = 'hud'): void {
    source = 'Millrace';
    let st: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle(setupForMap(content, 'millrace', { seed })),
    };
    const events: GameEvent[] = [];
    const placed = new Set<WrightId>();
    for (const w of ['wren', 'osric', 'hesper'] as WrightId[]) {
      const legal = rules.legalActions(st);
      const a = legal.find((x) => x.type === 'deploy' && x.unit === w && !placed.has(w));
      if (!a) continue;
      const r = rules.applyAction(st, a);
      st = r.state;
      events.push(...r.events);
      placed.add(w);
    }
    if (rules.legalActions(st).some((x) => x.type === 'confirmDeploy')) {
      const r = rules.applyAction(st, { type: 'confirmDeploy' });
      st = r.state;
      events.push(...r.events);
    }
    begin(st, events);
  }

  function legal(a: Action): boolean {
    const key = JSON.stringify(a);
    return rules.legalActions(state).some((x) => JSON.stringify(x) === key);
  }

  function apply(a: Action): void {
    if (!legal(a)) {
      log.push(`illegal ${a.type}`);
      return;
    }
    const r = rules.applyAction(state, a);
    state = r.state;
    const keep = a.type === 'move' ? selUnit : null;
    select(keep);
    hud?.inspect(null, state);
    hud?.showPreview(null);
    hud?.setForecast(null);
    playEvents(r.events);
  }

  function refreshForecast(): void {
    const bs = state.battle;
    hud?.setForecast(bs && bs.phase === 'player' ? rules.forecastTurn(state) : null);
  }

  /** Split at each step, as the battle scene will, and play the groups in order. */
  function playEvents(events: GameEvent[]): void {
    let group: GameEvent[] = [];
    for (const e of events) {
      if (e.type === 'step' && group.length) {
        play(group);
        group = [];
      }
      group.push(e);
    }
    if (group.length) play(group);
    if (!busy) settle();
  }

  function settle(): void {
    hud?.sync(state);
    drawBoard();
    refreshForecast();
  }

  /** A board tap: move, preview an ability, or commit the previewed one. */
  function tap(x: number, y: number): void {
    const key = `${x},${y}`;
    if (busy) return;
    if (selUnit && selAbility && targets.has(key)) {
      const a: Action = { type: 'ability', unit: selUnit, ability: selAbility, x, y };
      if (armedAt === key) {
        apply(a);
        return;
      }
      armedAt = key;
      hud?.showPreview(rules.previewAction(state, a));
      drawBoard();
      return;
    }
    if (selUnit && !selAbility && moves.has(key)) {
      apply({ type: 'move', unit: selUnit, x, y });
      return;
    }
    pickAt(x, y);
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
      settle();
      // fix29a: a win's result card waits for its beat in a battle; the dev scene opens it as
      // its events end.
      hud?.openHeldResult?.();
      return;
    }
    if (!busy) {
      busy = true;
      hud?.setBusy(true);
    }
    g.after();
    pending = hud?.play(g.events, state) ?? 0;
    pendingAfter = () => next();
  }
  let pendingAfter: (() => void) | null = null;

  const firstDrowned = () => b().units.find((u) => u.side === 'drowned' && u.hp > 0) ?? null;

  /** The first legal ability action whose preview kills or hurts, else any legal ability. */
  function bestAbility(): Action | null {
    let fallback: Action | null = null;
    for (const a of rules.legalActions(state)) {
      if (a.type !== 'ability') continue;
      fallback ??= a;
      const p = rules.previewAction(state, a);
      if (p.summary.kills > 0) return a;
      if (!fallback || p.events.some((e) => e.type === 'damage')) fallback = a;
    }
    return fallback;
  }

  const fires: Record<string, () => void> = {
    /** Real: end the turn through the rules and play what comes back. */
    endTurn: () => apply({ type: 'endTurn' }),
    /** Real: select a wright and ability, and preview the best-looking target. */
    preview: () => {
      const a = bestAbility();
      if (a?.type !== 'ability') return;
      select(a.unit, a.ability);
      tap(a.x, a.y);
    },
    /** Real: commit whatever is previewed. */
    commit: () => {
      if (armedAt) {
        const [x, y] = armedAt.split(',').map(Number) as [number, number];
        tap(x, y);
      }
    },
    /** Real: move the first wright that can to its first legal tile. */
    move: () => {
      const a = rules.legalActions(state).find((x) => x.type === 'move');
      if (a?.type === 'move') {
        select(a.unit);
        tap(a.x, a.y);
      }
    },
    millrace: () => millrace(),
    /** Synthetic: the step banner alone. */
    banner: () => play([{ type: 'step', step: 'drowned', turn: b().turn }]),
    /** Synthetic: the result panels (the rules take a full battle to get there). */
    won: () =>
      play([{ type: 'battleWon', reason: 'survived' }], () => {
        b().phase = 'won';
        b().result = { outcome: 'won', reason: 'survived' };
      }),
    lost: () =>
      play([{ type: 'battleLost', reason: 'glassEmpty' }], () => {
        b().glass = 0;
        b().phase = 'lost';
        b().result = { outcome: 'lost', reason: 'glassEmpty' };
      }),
    busy: () => {
      busy = !busy;
      hud?.setBusy(busy);
    },
    help: () => hud?.setHelp('Tap Wren, then tap a beetle to bolt it.'),
    noHelp: () => hud?.setHelp(null),
    inspectDrowned: () => {
      const u = firstDrowned();
      if (u) pickUnit(u);
    },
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
        h('p', { class: 'sw-panel__note' }, source),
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
      audio = createAudioLayer(ctx.audio, 1);
      hud = createHud(ctx, { audio });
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
            case 'hoverEndTurn':
              // The HUD shows what it is handed while armed: the real forecast.
              hud?.showPreview(i.on ? rules.forecastTurn(state) : null);
              break;
            case 'hoverAbility':
              break;
            case 'endTurn':
              apply({ type: 'endTurn' });
              break;
            case 'skip':
              pending = 0;
              break;
            case 'undoMove':
              apply({ type: 'undoMove', unit: i.unit });
              break;
            case 'rewind':
              apply({ type: 'rewind' });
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
      const sit = routes.situation ? SITUATIONS[routes.situation - 1] : undefined;
      if (sit) load(sit);
      else millrace();
      exposeOverflows(ctx);
      (window as unknown as { __swHud: unknown }).__swHud = {
        fire: (name: string) => fires[name]?.(),
        situation: (n: number) => {
          const s = SITUATIONS[n - 1];
          if (s) load(s);
        },
        millrace: (seed?: string) => millrace(seed),
        select: (id: string | null, ability: string | null = null) => select(id, ability),
        tap: (x: number, y: number) => tap(x, y),
        state: () => state,
        busy: () => busy,
        inspect: (x: number, y: number) => pickAt(x, y),
        inspectUnit: (id: string) => {
          const u = state.battle?.units.find((x) => x.id === id);
          if (u) pickUnit(u);
        },
        highlight: (part: HudPart | null) => hud?.highlight(part),
        safeInsets: () => hud?.safeInsets(),
        setHelp: (t: string | null) => hud?.setHelp(t),
        log,
      };
    },
    exit() {
      for (const off of offs) off();
      offs.length = 0;
      hud?.dispose();
      hud = null;
      audio?.dispose();
      audio = null;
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
