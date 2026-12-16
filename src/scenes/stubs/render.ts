/**
 * STUB (Phase A): a flat 2D-canvas stand-in for C11 `createRender`, until the board lane lands.
 * An isometric board in the overlay's hud layer (pointer-events none, so taps reach the WebGPU
 * canvas underneath), with real picking and `toScreen` in CSS px relative to the canvas, the
 * selection, hover, preview and see-through drawn plainly, and the §4 default timings so the
 * event queue has something to wait for. It is not the diorama. Delete once `src/render/` is in.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Frame } from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE } from '../../game/palette';
import type { Pick, RenderLayer } from '../../game/view';
import type {
  BattleState,
  Coord,
  GameEvent,
  GameState,
  Preview,
  TileKind,
  UnitId,
} from '../../rules/types';
import type { BoardCamera } from '../battle-model';

const SEA = linearRgb(PALETTE.deepSea);

/** §4 default timings, in seconds. */
export function stubDuration(events: readonly GameEvent[]): number {
  let d = 0;
  for (const e of events) {
    let t = 0;
    switch (e.type) {
      case 'step':
        t = 0.4;
        break;
      case 'move':
      case 'enemyMove':
        t = 0.12 * Math.max(1, e.path.length - 1);
        break;
      case 'push':
        t = 0.15;
        break;
      case 'bump':
        t = 0.2;
        break;
      case 'strike':
        t = 0.25;
        break;
      case 'chain':
        t = 0.06;
        break;
      case 'damage':
        t = 0.15; // 0.3 overlapping the next
        break;
      case 'death':
      case 'fall':
      case 'eaten':
        t = 0.4;
        break;
      case 'houseHit':
        t = 0.5;
        break;
      case 'weather':
        t = 0.6;
        break;
      case 'freeze':
      case 'thaw':
      case 'tile':
        t = 0.25;
        break;
      case 'intent':
      case 'spawnMarked':
        t = 0.2;
        break;
      default:
        t = 0;
    }
    d = Math.max(d, t);
  }
  return d;
}

const TILE_FILL: Record<TileKind, string> = {
  ground: PALETTE.moss,
  water: PALETTE.tide,
  ice: PALETTE.rime,
  chasm: PALETTE.outline,
  rock: PALETTE.slate,
  mountain: PALETTE.slate,
  house: PALETTE.bone,
};

interface Shown {
  id: UnitId;
  side: 'wright' | 'drowned';
  def: string;
  x: number;
  y: number;
  fx: number;
  fy: number;
  t: number;
  dur: number;
  hp: number;
  maxHp: number;
  frozen: boolean;
  intent: BattleState['units'][number]['intent'];
}

export function createStubRender(ctx: SwCtx): RenderLayer & { camera: BoardCamera } {
  const doc = ctx.ui.layers.hud.ownerDocument;
  const surface = ctx.surface.canvas as HTMLCanvasElement;
  const canvas = doc.createElement('canvas');
  canvas.className = 'sw-stub-board';
  canvas.dataset.testid = 'stub-board';
  canvas.style.cssText = 'position:absolute;pointer-events:none;';
  ctx.ui.layers.hud.prepend(canvas);
  const g = canvas.getContext('2d');

  let battle: BattleState | null = null;
  let tiles: TileKind[] = [];
  let wet: number[] = [];
  const units = new Map<UnitId, Shown>();
  let sel: { unit: UnitId; reach: readonly Coord[]; targets: readonly Coord[] } | null = null;
  let hovered: Coord | null = null;
  let preview: Preview | null = null;
  let seeThrough = false;
  let flash: { at: Coord; t: number } | null = null;

  // Layout, recomputed when the surface changes size.
  let cw = 0;
  let ch = 0;
  let tw = 48;
  let ox = 0;
  let oy = 0;
  // Camera: zoom about the canvas centre, then pan (CSS px). `goal` eases; gestures snap.
  const cam = { zoom: 1, panX: 0, panY: 0 };
  const goal = { zoom: 1, panX: 0, panY: 0 };
  let base = { tw: 48, ox: 0, oy: 0 };
  const clampCam = (c: typeof cam) => {
    c.zoom = Math.min(2.5, Math.max(1, c.zoom));
    const lim = (c.zoom - 1) * 0.5 + 0.25;
    c.panX = Math.min(cw * lim, Math.max(-cw * lim, c.panX));
    c.panY = Math.min(ch * lim, Math.max(-ch * lim, c.panY));
  };

  function layout() {
    const w = surface.clientWidth || 1;
    const h = surface.clientHeight || 1;
    const host = canvas.parentElement?.getBoundingClientRect();
    const r = surface.getBoundingClientRect();
    canvas.style.left = `${r.left - (host?.left ?? 0)}px`;
    canvas.style.top = `${r.top - (host?.top ?? 0)}px`;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    cw = w;
    ch = h;
    const W = battle?.width ?? 8;
    const H = battle?.height ?? 8;
    const span = (W + H) / 2;
    // The board sits between the HUD bands: 12% top, 20% bottom.
    const btw = Math.min((w * 0.92) / span, (h * 0.68) / (span / 2 + 0.6));
    base = { tw: btw, ox: w / 2 + ((H - W) * btw) / 4, oy: h * 0.14 + btw * 0.4 };
    tw = base.tw * cam.zoom;
    ox = w / 2 + (base.ox - w / 2) * cam.zoom + cam.panX;
    oy = h / 2 + (base.oy - h / 2) * cam.zoom + cam.panY;
    g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const toScreen = (x: number, y: number, height = 0) => ({
    px: ox + ((x - y) * tw) / 2,
    py: oy + ((x + y) * tw) / 4 + tw / 4 - height * tw * 0.35,
  });

  function tileAt(px: number, py: number): Coord | null {
    if (!battle) return null;
    const a = (px - ox) / (tw / 2);
    const b = (py - oy) / (tw / 4) - 1;
    const x = Math.round((a + b) / 2);
    const y = Math.round((b - a) / 2);
    if (x < 0 || y < 0 || x >= battle.width || y >= battle.height) return null;
    return { x, y };
  }

  function shownPos(u: Shown) {
    const k = u.dur > 0 ? Math.min(1, u.t / u.dur) : 1;
    return { x: u.fx + (u.x - u.fx) * k, y: u.fy + (u.y - u.fy) * k };
  }

  function sync(state: GameState) {
    battle = state.battle;
    units.clear();
    if (!battle) return;
    tiles = battle.tiles.map((t) => t.kind);
    wet = battle.tiles.map((t) => t.wet);
    for (const u of battle.units) {
      units.set(u.id, {
        id: u.id,
        side: u.side,
        def: u.def,
        x: u.x,
        y: u.y,
        fx: u.x,
        fy: u.y,
        t: 0,
        dur: 0,
        hp: u.hp,
        maxHp: u.maxHp,
        frozen: u.frozen,
        intent: u.intent,
      });
    }
  }

  function slide(id: UnitId, to: Coord, dur: number) {
    const u = units.get(id);
    if (!u) return;
    const p = shownPos(u);
    u.fx = p.x;
    u.fy = p.y;
    u.x = to.x;
    u.y = to.y;
    u.t = 0;
    u.dur = dur;
  }

  function play(events: readonly GameEvent[], state: GameState): number {
    const b = state.battle;
    for (const e of events) {
      switch (e.type) {
        case 'move':
        case 'enemyMove':
          slide(e.unit, e.path[e.path.length - 1]!, 0.12 * Math.max(1, e.path.length - 1));
          break;
        case 'undoMove':
          slide(e.unit, e.to, 0);
          break;
        case 'deploy':
          slide(e.unit, e.at, 0);
          break;
        case 'push':
          slide(e.unit, e.to, 0.15);
          break;
        case 'damage': {
          const u = e.unit ? units.get(e.unit) : undefined;
          if (u) u.hp = e.hpAfter;
          break;
        }
        case 'death':
          units.delete(e.unit);
          break;
        case 'freeze':
        case 'thaw': {
          const u = units.get(e.unit);
          if (u) u.frozen = e.type === 'freeze';
          break;
        }
        case 'tile':
          if (battle) tiles[e.at.y * battle.width + e.at.x] = e.to;
          break;
        case 'wet':
          if (battle) for (const c of e.tiles) wet[c.y * battle.width + c.x] = e.turns;
          break;
        case 'dry':
          if (battle) for (const c of e.tiles) wet[c.y * battle.width + c.x] = 0;
          break;
        case 'intent': {
          const u = units.get(e.unit);
          if (u) u.intent = e.intent;
          break;
        }
        case 'surface': {
          const du = b?.units.find((v) => v.id === e.unit);
          if (du)
            sync({
              ...state,
              battle: battle ? { ...battle, units: [...(battle.units ?? []), du] } : b,
            });
          units.set(e.unit, {
            id: e.unit,
            side: 'drowned',
            def: e.def,
            x: e.at.x,
            y: e.at.y,
            fx: e.at.x,
            fy: e.at.y,
            t: 0,
            dur: 0,
            hp: du?.hp ?? 1,
            maxHp: du?.maxHp ?? 1,
            frozen: false,
            intent: null,
          });
          break;
        }
        case 'strike':
        case 'houseHit':
          flash = { at: e.at, t: 0.3 };
          break;
        case 'rewind':
          sync(state);
          break;
        default:
          break;
      }
    }
    return stubDuration(events);
  }

  function draw() {
    if (!g) return;
    layout();
    g.clearRect(0, 0, cw, ch);
    if (!battle) return;
    const b = battle;
    const half = tw / 2;
    const q = tw / 4;
    const reach = new Set((sel?.reach ?? []).map((c) => `${c.x},${c.y}`));
    const targets = new Set((sel?.targets ?? []).map((c) => `${c.x},${c.y}`));
    const marks = new Set(b.spawns.map((m) => `${m.x},${m.y}`));
    const pv = new Map<string, string>();
    if (preview) {
      for (const e of preview.events) {
        if (e.type === 'chain') pv.set(`${e.to.x},${e.to.y}`, PALETTE.charge);
        else if (e.type === 'strike') pv.set(`${e.at.x},${e.at.y}`, PALETTE.charge);
        else if (e.type === 'houseHit') pv.set(`${e.at.x},${e.at.y}`, PALETTE.signal);
      }
    }
    for (let y = 0; y < b.height; y++)
      for (let x = 0; x < b.width; x++) {
        const k = `${x},${y}`;
        const kind = tiles[y * b.width + x] ?? 'ground';
        const { px, py } = toScreen(x, y);
        g.beginPath();
        g.moveTo(px, py - q);
        g.lineTo(px + half, py);
        g.lineTo(px, py + q);
        g.lineTo(px - half, py);
        g.closePath();
        g.fillStyle = TILE_FILL[kind];
        g.globalAlpha = kind === 'house' && seeThrough ? 0.35 : 1;
        g.fill();
        g.globalAlpha = 1;
        if ((wet[y * b.width + x] ?? 0) > 0 && kind === 'ground') {
          g.fillStyle = 'rgba(28,78,81,0.55)';
          g.fill();
        }
        g.strokeStyle = PALETTE.outline;
        g.lineWidth = 1;
        g.stroke();
        if (reach.has(k) || targets.has(k)) {
          g.fillStyle = targets.has(k) ? 'rgba(255,241,194,0.35)' : 'rgba(255,197,107,0.28)';
          g.fill();
        }
        if (pv.has(k)) {
          g.strokeStyle = pv.get(k)!;
          g.lineWidth = 3;
          g.stroke();
        }
        if (marks.has(k)) {
          g.strokeStyle = PALETTE.signal;
          g.lineWidth = 2;
          g.setLineDash([4, 3]);
          g.stroke();
          g.setLineDash([]);
        }
        if (hovered && hovered.x === x && hovered.y === y) {
          g.strokeStyle = PALETTE.lamp;
          g.lineWidth = 2;
          g.stroke();
        }
        if (flash && flash.at.x === x && flash.at.y === y) {
          g.fillStyle = `rgba(255,241,194,${Math.min(1, flash.t * 3)})`;
          g.fill();
        }
      }
    const order = [...units.values()].sort((a, c) => {
      const pa = shownPos(a);
      const pc = shownPos(c);
      return pa.x + pa.y - (pc.x + pc.y);
    });
    for (const u of order) {
      const p = shownPos(u);
      const { px, py } = toScreen(p.x, p.y, 0.6);
      const r = tw * 0.22;
      g.globalAlpha = seeThrough ? 0.4 : 1;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fillStyle = u.side === 'wright' ? PALETTE.whitewash : PALETTE.slate;
      g.fill();
      g.lineWidth = sel?.unit === u.id ? 3 : 1.5;
      g.strokeStyle = sel?.unit === u.id ? PALETTE.lamp : u.frozen ? PALETTE.rime : PALETTE.outline;
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = u.side === 'wright' ? PALETTE.outline : PALETTE.bone;
      g.font = `600 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(u.def.slice(0, 1).toUpperCase(), px, py);
      g.fillStyle = PALETTE.bone;
      g.font = `600 ${Math.round(r * 0.6)}px system-ui, sans-serif`;
      g.fillText(`${u.hp}/${u.maxHp}`, px, py + r + r * 0.5);
      if (u.side === 'drowned' && u.intent) {
        const i = u.intent;
        const t =
          i.kind === 'melee'
            ? { x: u.x + i.dx, y: u.y + i.dy }
            : 'x' in i
              ? { x: i.x, y: i.y }
              : null;
        if (t) {
          const a = toScreen(t.x, t.y);
          g.strokeStyle = PALETTE.signal;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(a.px, a.py);
          g.stroke();
        }
      }
    }
  }

  const core: Scene = { name: 'stub-render-core' };

  return {
    core,
    sync,
    play,
    camera: {
      get zoom() {
        return goal.zoom;
      },
      focus(tile, zoom = 1.5) {
        if (!tile) {
          goal.zoom = 1;
          goal.panX = 0;
          goal.panY = 0;
          return;
        }
        // Where the tile sits at zoom 1 with no pan; pan so it lands mid-board.
        const p0x = base.ox + ((tile.x - tile.y) * base.tw) / 2;
        const p0y = base.oy + ((tile.x + tile.y) * base.tw) / 4;
        goal.zoom = zoom;
        goal.panX = -(p0x - cw / 2) * zoom;
        goal.panY = -(p0y - ch / 2) * zoom;
        clampCam(goal);
      },
      panBy(dx, dy) {
        cam.panX += dx;
        cam.panY += dy;
        clampCam(cam);
        Object.assign(goal, cam);
      },
      zoomAt(px, py, factor) {
        const z = Math.min(2.5, Math.max(1, cam.zoom * factor));
        const wx = (px - cw / 2 - cam.panX) / cam.zoom;
        const wy = (py - ch / 2 - cam.panY) / cam.zoom;
        cam.panX = px - cw / 2 - wx * z;
        cam.panY = py - ch / 2 - wy * z;
        cam.zoom = z;
        clampCam(cam);
        Object.assign(goal, cam);
      },
    },
    update(dt) {
      const k = 1 - Math.exp(-dt * 12);
      cam.zoom += (goal.zoom - cam.zoom) * k;
      cam.panX += (goal.panX - cam.panX) * k;
      cam.panY += (goal.panY - cam.panY) * k;
      for (const u of units.values()) if (u.dur > 0 && u.t < u.dur) u.t += dt;
      if (flash) {
        flash.t -= dt;
        if (flash.t <= 0) flash = null;
      }
    },
    render(frame: Frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
      draw();
    },
    pick(px, py) {
      if (!battle) return null;
      // Units win over their tile (D-010): the disc drawn above the tile.
      for (const u of units.values()) {
        const p = shownPos(u);
        const s = toScreen(p.x, p.y, 0.6);
        if (Math.hypot(px - s.px, py - s.py) <= tw * 0.3)
          return { kind: 'unit', unit: u.id, x: u.x, y: u.y } satisfies Pick;
      }
      const t = tileAt(px, py);
      if (!t) return null;
      const u = [...units.values()].find((v) => v.x === t.x && v.y === t.y);
      return u ? { kind: 'unit', unit: u.id, x: t.x, y: t.y } : { kind: 'tile', x: t.x, y: t.y };
    },
    select(s) {
      sel = s;
    },
    hover(tile) {
      hovered = tile;
    },
    showPreview(p) {
      preview = p;
    },
    setSeeThrough(on) {
      seeThrough = on;
    },
    toScreen,
    dispose() {
      canvas.remove();
    },
  };
}
