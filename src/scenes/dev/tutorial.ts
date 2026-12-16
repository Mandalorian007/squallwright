/**
 * `?scene=tutorial`: Millrace through the controller and the real rules, with the tutorial's
 * cue as one plain DOM line and its highlight printed under it. The board is a flat stand-in
 * grid (the real diorama and HUD take over in the battle scene, where `setHelp` shows the line).
 *
 * Play: Start battle, tap a wright, tap a lit tile to move, pick an ability, tap a target once
 * to preview and again to do it, End turn. Tap the help line to dismiss a note. "Bot" plays one
 * action for you. The tutorial's progress lives in the `tutorial` save slot; it is reset on entry
 * unless the page has `&keep=1`. The battle seed is 'tut' (the one the unit tests script), or
 * `?seed=<n>`.
 *
 * Probe for screenshots: `window.__swTutorial` (cue(), shown, tap(x, y), select(id), ability(id),
 * endTurn(), bot(n), dismiss(), state()).
 *
 * Dev only: main.ts loads `scenes/dev/*` behind `import.meta.env.DEV`.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { createSaveStore } from '@thunderclap-engine/engine/save';
import { FIRST_MAP, loadContent, setupForMap } from '../../content';
import { battleState, chooseBotAction, createController } from '../../game/controller';
import { exposeOverflows } from '../../game/dev';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import {
  createTutorial,
  intentTiles,
  loadProgress,
  resetProgress,
  saveProgress,
  type TutorialCue,
  type TutorialProgress,
  type TutorialUi,
  tutorialStoreOptions,
} from '../../game/tutorial';
import { createRules } from '../../rules';
import { createRng } from '../../rules/rng';
import type {
  AbilityId,
  Action,
  BattleState,
  Coord,
  GameEvent,
  Preview,
  UnitId,
  WrightId,
} from '../../rules/types';

const SEA = linearRgb(PALETTE.deepSea);

const TILE_FILL: Record<string, string> = {
  ground: PALETTE.moss,
  water: PALETTE.tide,
  ice: '#c4e6f3',
  chasm: PALETTE.deepSea,
  rock: PALETTE.slate,
  mountain: PALETTE.slate,
  house: PALETTE.whitewash,
};
const WRIGHT_COLOR: Record<string, string> = {
  wren: '#f2d98c',
  osric: '#cfeee2',
  hesper: '#a8e1ff',
};
const key = (c: Coord) => `${c.x},${c.y}`;
const coords = (cs: readonly Coord[] | undefined) =>
  cs?.length ? cs.map((c) => `(${c.x},${c.y})`).join(' ') : '';

const CSS = `
.sw-tut{position:absolute;inset:0;display:flex;gap:12px;padding:8px;box-sizing:border-box;
  pointer-events:none;color:${PALETTE.bone};font-family:var(--sw-font-body);font-size:14px}
.sw-tut *{box-sizing:border-box}
.sw-tut__board{pointer-events:auto;display:grid;grid-template-columns:repeat(8,1fr);gap:2px;
  align-self:center;width:min(calc(100vh - 16px),58vw);aspect-ratio:1;touch-action:none;
  user-select:none;-webkit-user-select:none}
.sw-tut__tile{position:relative;border:0;padding:0;min-width:0;min-height:0;border-radius:3px;
  font:700 clamp(11px,2.4vmin,18px) var(--sw-font-display);color:${PALETTE.outline};cursor:pointer}
.sw-tut__tile[data-reach]{box-shadow:inset 0 0 0 3px ${PALETTE.bone}}
.sw-tut__tile[data-target]{box-shadow:inset 0 0 0 3px ${PALETTE.charge}}
.sw-tut__tile[data-threat]::after{content:'';position:absolute;inset:3px;border:2px solid ${PALETTE.signal};border-radius:2px}
.sw-tut__tile[data-mark]::before{content:'';position:absolute;inset:30%;border:2px dashed ${PALETTE.signal};border-radius:50%}
.sw-tut__tile[data-hl]{outline:3px dashed ${PALETTE.charge};outline-offset:-2px;z-index:1}
.sw-tut__tile[data-pv]{background-image:repeating-linear-gradient(45deg,transparent 0 5px,rgba(255,241,194,.35) 5px 7px)}
.sw-tut__unit{display:grid;place-items:center;width:78%;height:78%;margin:auto;border-radius:50%}
.sw-tut__unit[data-sel]{outline:3px solid ${PALETTE.charge}}
.sw-tut__side{pointer-events:auto;flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;overflow:auto}
.sw-tut__help{min-height:44px;padding:8px 10px;border-radius:4px;background:${PALETTE.slate};
  border-left:4px solid ${PALETTE.charge};font-size:15px;line-height:1.3;cursor:pointer}
.sw-tut__help[data-empty]{opacity:.5;border-left-color:${PALETTE.slate}}
.sw-tut__meta{font:12px/1.35 ui-monospace,monospace;color:${PALETTE.rime};white-space:pre-wrap}
.sw-tut__row{display:flex;flex-wrap:wrap;gap:6px}
.sw-tut__btn{min-height:44px;min-width:44px;padding:0 10px;border-radius:4px;border:1px solid ${PALETTE.moss};
  background:${PALETTE.slate};color:${PALETTE.bone};font:700 14px var(--sw-font-display);cursor:pointer}
.sw-tut__btn[data-on]{background:${PALETTE.moss};color:${PALETTE.outline}}
.sw-tut__btn[data-hl]{outline:3px dashed ${PALETTE.charge}}
.sw-tut__btn:disabled{opacity:.4}
.sw-tut__status{font:700 15px var(--sw-font-display)}
`;

export default function createTutorialDevScene(
  ctx: SwCtx,
  routes: DevRoutes,
): Scene<unknown, Frame, Camera> {
  const content = loadContent();
  const rules = createRules(content);
  const store = createSaveStore<TutorialProgress>(tutorialStoreOptions());
  const keep = new URLSearchParams(location.search).has('keep');
  if (!keep) resetProgress(store);
  const tutorial = createTutorial(
    { mapId: FIRST_MAP },
    { progress: loadProgress(store), onProgress: (p) => saveProgress(store, p) },
  );
  const controller = createController(rules, {
    initial: battleState(
      rules,
      setupForMap(content, FIRST_MAP, { seed: routes.seed ? String(routes.seed) : 'tut' }),
    ),
  });
  const botRng = createRng('tutorial-dev-bot');

  let selUnit: UnitId | null = null;
  let selAbility: AbilityId | null = null;
  let preview: Preview | null = null;
  let armed: Action | null = null;
  let cue: TutorialCue | null = null;
  const shown: string[] = [];
  let lastNote = '';

  // ---- DOM ----
  const doc = ctx.ui.layers.hud.ownerDocument;
  const style = doc.createElement('style');
  style.textContent = CSS;
  const root = doc.createElement('div');
  root.className = 'sw-tut';
  root.dataset.testid = 'tutorial';
  const board = doc.createElement('div');
  board.className = 'sw-tut__board';
  const side = doc.createElement('div');
  side.className = 'sw-tut__side';
  const status = doc.createElement('div');
  status.className = 'sw-tut__status';
  const help = doc.createElement('div');
  help.className = 'sw-tut__help';
  help.dataset.testid = 'tutorial-help';
  const meta = doc.createElement('div');
  meta.className = 'sw-tut__meta';
  const wrightRow = doc.createElement('div');
  wrightRow.className = 'sw-tut__row';
  const abilityRow = doc.createElement('div');
  abilityRow.className = 'sw-tut__row';
  const flowRow = doc.createElement('div');
  flowRow.className = 'sw-tut__row';
  const logEl = doc.createElement('div');
  logEl.className = 'sw-tut__meta';
  side.append(status, help, meta, wrightRow, abilityRow, flowRow, logEl);
  root.append(board, side);

  const tiles: HTMLButtonElement[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'sw-tut__tile';
      b.addEventListener('click', () => tapTile(x, y));
      tiles.push(b);
      board.append(b);
    }
  }
  const button = (label: string, fn: () => void) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'sw-tut__btn';
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  };
  help.addEventListener('click', () => dismiss());

  // ---- Flow ----
  const battle = (): BattleState => controller.state.battle as BattleState;
  const ui = (): TutorialUi => ({
    selection: { unit: selUnit, ability: selAbility },
    preview,
  });

  const feed = (events: readonly GameEvent[]) => {
    const next = tutorial.step(controller.state, events, ui());
    if (next && next !== cue) shown.push(next.id);
    cue = next;
    draw();
  };

  const dismiss = () => {
    const next = tutorial.tap();
    if (next && next !== cue) shown.push(next.id);
    cue = next;
    draw();
  };

  const dispatch = (action: Action) => {
    let events: GameEvent[];
    try {
      events = controller.dispatch(action);
    } catch (e) {
      lastNote = `illegal: ${String(e)}`;
      draw();
      return;
    }
    lastNote = `${action.type}${'unit' in action ? ` ${action.unit}` : ''}`;
    preview = null;
    armed = null;
    selAbility = null;
    const sel = selUnit ? battle().units.find((u) => u.id === selUnit) : undefined;
    if (!sel || (sel.acted && sel.moved)) selUnit = null;
    feed(events);
  };

  const select = (unit: UnitId | null, ability: AbilityId | null = null) => {
    selUnit = unit;
    selAbility = ability;
    preview = null;
    armed = null;
    feed([]);
  };

  const legal = () => controller.legal();

  const tapTile = (x: number, y: number) => {
    const b = battle();
    if (b.phase === 'deploy') {
      const w = selUnit;
      if (w && legal().some((a) => a.type === 'deploy' && a.unit === w && a.x === x && a.y === y)) {
        dispatch({ type: 'deploy', unit: w as WrightId, x, y });
        return;
      }
      const u = b.units.find((v) => v.side === 'wright' && v.x === x && v.y === y);
      select(u?.id ?? null);
      return;
    }
    if (b.phase !== 'player') return;
    if (selUnit && selAbility) {
      const action: Action = { type: 'ability', unit: selUnit, ability: selAbility, x, y };
      if (!controller.isLegal(action)) {
        select(selUnit);
        return;
      }
      if (armed && JSON.stringify(armed) === JSON.stringify(action)) {
        dispatch(action);
        return;
      }
      armed = action;
      preview = controller.preview(action);
      feed([]);
      return;
    }
    const u = b.units.find((v) => v.x <= x && x < v.x + v.size && v.y <= y && y < v.y + v.size);
    if (u?.side === 'wright') {
      select(u.id === selUnit ? null : u.id);
      return;
    }
    if (selUnit && controller.isLegal({ type: 'move', unit: selUnit, x, y })) {
      dispatch({ type: 'move', unit: selUnit, x, y });
      return;
    }
    select(null);
  };

  const bot = (n = 1) => {
    for (let i = 0; i < n; i++) {
      const a = chooseBotAction(rules, controller.state, botRng);
      if (!a) return;
      if (a.type === 'ability') {
        select(a.unit, a.ability);
        armed = a;
        preview = controller.preview(a);
        feed([]);
      } else if (a.type === 'move') {
        select(a.unit);
      }
      dispatch(a);
    }
  };

  // ---- Drawing ----
  function draw() {
    const b = battle();
    const reach = new Set<string>();
    const targets = new Set<string>();
    if (selUnit && b.phase === 'player') {
      for (const a of legal()) {
        if (a.type === 'move' && a.unit === selUnit && !selAbility) reach.add(key(a));
        if (a.type === 'ability' && a.unit === selUnit && a.ability === selAbility) {
          targets.add(key(a));
        }
      }
    }
    if (selUnit && b.phase === 'deploy') {
      for (const a of legal()) if (a.type === 'deploy' && a.unit === selUnit) reach.add(key(a));
    }
    const threat = new Set<string>();
    for (const u of b.units)
      if (u.side === 'drowned') for (const c of intentTiles(b, u)) threat.add(key(c));
    const marks = new Set(b.spawns.filter((s) => !s.hidden).map(key));
    const hl = new Set((cue?.highlight?.tiles ?? []).map(key));
    const pv = new Set<string>();
    for (const e of preview?.events ?? []) {
      if (e.type === 'chain') pv.add(key(e.to)).add(key(e.from));
      if (e.type === 'push') pv.add(key(e.to));
      if (e.type === 'damage' || e.type === 'houseHit' || e.type === 'strike') pv.add(key(e.at));
    }
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const el = tiles[y * 8 + x] as HTMLButtonElement;
        const t = b.tiles[y * b.width + x];
        const k = `${x},${y}`;
        let fill = t ? (TILE_FILL[t.kind] ?? PALETTE.moss) : PALETTE.deepSea;
        if (t?.kind === 'ground' && t.wet > 0) fill = '#46624f';
        el.style.background = fill;
        el.toggleAttribute('data-reach', reach.has(k));
        el.toggleAttribute('data-target', targets.has(k));
        el.toggleAttribute('data-threat', threat.has(k));
        el.toggleAttribute('data-mark', marks.has(k));
        el.toggleAttribute('data-hl', hl.has(k));
        el.toggleAttribute('data-pv', pv.has(k));
        const u = b.units.find((v) => v.x === x && v.y === y);
        el.replaceChildren();
        if (u) {
          const d = doc.createElement('span');
          d.className = 'sw-tut__unit';
          const isW = u.side === 'wright';
          d.style.background = isW ? (WRIGHT_COLOR[u.id] ?? PALETTE.bone) : PALETTE.bone;
          d.textContent = `${isW ? (u.id[0] ?? '?').toUpperCase() : 'B'}${u.hp}${u.frozen ? '*' : ''}`;
          d.toggleAttribute('data-sel', u.id === selUnit);
          if (cue?.highlight?.unit === u.id) d.style.outline = `3px dashed ${PALETTE.charge}`;
          el.append(d);
        }
      }
    }

    const card = b.almanac.current;
    status.textContent = `Millrace · turn ${b.turn}/${b.turnLimit} · ${b.phase} · glass ${b.glass}/${b.glassMax} · Almanac ${card ? `${card.kind}${card.wide ? ' (wide)' : ''}` : '—'}`;
    help.textContent = cue ? cue.text : tutorial.finished ? 'Tutorial finished: no more help.' : '';
    help.toggleAttribute('data-empty', !cue);
    help.dataset.cue = cue?.id ?? '';
    const h = cue?.highlight;
    meta.textContent = cue
      ? [
          `cue: ${cue.id} · dismiss ${cue.dismiss}`,
          h?.unit ? `unit: ${h.unit}` : '',
          h?.hudPart ? `hud: ${h.hudPart}` : '',
          h?.tiles ? `tiles: ${coords(h.tiles)}` : '',
          preview ? `preview: ${JSON.stringify(preview.summary)}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : preview
        ? `preview: ${JSON.stringify(preview.summary)}`
        : '';

    // Wrights.
    wrightRow.replaceChildren(
      ...b.units
        .filter((u) => u.side === 'wright')
        .map((u) => {
          const btn = button(u.id, () => select(u.id === selUnit ? null : u.id));
          btn.toggleAttribute('data-on', u.id === selUnit);
          btn.disabled = b.phase !== 'player' && b.phase !== 'deploy';
          return btn;
        }),
    );
    // Abilities of the selected wright.
    const sel = b.units.find((u) => u.id === selUnit);
    const abilities = sel ? (content.units[sel.def]?.abilities ?? []) : [];
    abilityRow.replaceChildren(
      ...abilities.map((id) => {
        const btn = button(content.abilities[id]?.name ?? id, () =>
          select(selUnit, selAbility === id ? null : id),
        );
        btn.toggleAttribute('data-on', id === selAbility);
        btn.toggleAttribute('data-hl', h?.hudPart === 'abilities');
        btn.disabled = !!sel?.acted || b.phase !== 'player';
        return btn;
      }),
    );
    // Flow.
    const start = button('Start battle', () => dispatch({ type: 'confirmDeploy' }));
    start.hidden = b.phase !== 'deploy';
    const end = button('End turn', () => dispatch({ type: 'endTurn' }));
    end.hidden = b.phase !== 'player';
    end.toggleAttribute('data-hl', h?.hudPart === 'endTurn' || h?.hudPart === 'forecast');
    const undo = button(
      'Undo move',
      () => selUnit && dispatch({ type: 'undoMove', unit: selUnit }),
    );
    undo.hidden = !(selUnit && controller.canUndoMove(selUnit));
    flowRow.replaceChildren(
      start,
      end,
      undo,
      button('Bot', () => bot(1)),
      button('Reset tutorial', () => {
        tutorial.reset();
        shown.length = 0;
        cue = null;
        feed([]);
      }),
    );
    logEl.textContent = `shown: ${shown.join(' → ') || '—'}\nlast: ${lastNote}`;
  }

  return {
    name: 'dev:tutorial',
    enter() {
      doc.head.append(style);
      ctx.ui.layers.hud.append(root);
      feed([]);
      exposeOverflows(ctx);
      (window as unknown as { __swTutorial: unknown }).__swTutorial = {
        cue: () => cue,
        shown,
        tap: (x: number, y: number) => tapTile(x, y),
        select: (id: UnitId | null) => select(id),
        ability: (id: AbilityId) => select(selUnit, id),
        start: () => dispatch({ type: 'confirmDeploy' }),
        endTurn: () => dispatch({ type: 'endTurn' }),
        bot: (n?: number) => bot(n),
        dismiss: () => dismiss(),
        state: () => controller.state,
      };
    },
    exit() {
      root.remove();
      style.remove();
      store.flush();
      store.dispose();
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}
