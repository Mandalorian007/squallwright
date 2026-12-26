// A tiny reference event applier: replays events onto a copy of the state before an action, the
// way a renderer would, knowing nothing of the rules. If its result differs from the state the
// rules returned, the events lied (architecture §4, a P0).

import { applyBattleAction } from '../battle';
import type { BattleState, Content, GameEvent, Intent, Unit } from '../types';

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function unit(s: BattleState, id: string): Unit {
  const u = s.units.find((v) => v.id === id);
  if (!u) throw new Error(`applier: no unit ${id}`);
  return u;
}

/** Replay `events` onto a copy of `before`. */
export function replay(c: Content, before: BattleState, events: GameEvent[]): BattleState {
  let s = copy(before);
  const tile = (x: number, y: number) => s.tiles[y * s.width + x]!;
  for (const e of events) {
    switch (e.type) {
      case 'step':
        s.turn = e.turn;
        if (e.step === 'player') s.phase = 'player';
        if (e.step === 'roundEnd') s.spawns = [];
        break;
      case 'battleWon':
        s.phase = 'won';
        // A cleared shore cancels every pending mark, hidden ones included (R-12.3).
        if (e.reason === 'shoreCleared') s.spawns = [];
        break;
      case 'battleLost':
        s.phase = 'lost';
        break;
      case 'rewind': {
        const snap = before.turnStart;
        if (!snap) throw new Error('applier: rewind without a snapshot');
        s = { ...copy(snap), turnStart: copy(snap) };
        // A step undo (D-032) carries `undone`: the board is the turn start plus every recorded
        // action but the last. A renderer resyncs from the returned state here; this applier
        // replays the recorded actions, the one place it leans on the rules.
        if (e.undone) {
          const kept = (before.turnActions ?? []).slice(0, -1);
          for (const a of kept) s = applyBattleAction(c, s, a).state;
          s.seq = before.seq + 1;
        }
        break;
      }
      case 'deploy': {
        const u = unit(s, e.unit);
        u.x = e.at.x;
        u.y = e.at.y;
        break;
      }
      case 'move':
      case 'enemyMove': {
        const u = unit(s, e.unit);
        const end = e.path[e.path.length - 1]!;
        u.x = end.x;
        u.y = end.y;
        break;
      }
      case 'undoMove':
      case 'push': {
        const u = unit(s, e.unit);
        u.x = e.to.x;
        u.y = e.to.y;
        break;
      }
      case 'damage':
        unit(s, e.unit).hp = e.hpAfter;
        break;
      case 'death':
        s.units = s.units.filter((u) => u.id !== e.unit);
        break;
      case 'mired':
        unit(s, e.unit).mired = true;
        break;
      case 'unmired':
        unit(s, e.unit).mired = false;
        break;
      case 'freeze':
        unit(s, e.unit).frozen = true;
        break;
      case 'thaw':
        unit(s, e.unit).frozen = false;
        break;
      case 'siphonFed': {
        const u = unit(s, e.unit);
        u.charge = e.chargeAfter;
        if (u.intent?.kind === 'melee') {
          const a = c.units[u.def]!.attack;
          if (a.kind === 'melee') u.intent.damage = a.damage + u.charge;
        }
        break;
      }
      case 'tile': {
        const t = tile(e.at.x, e.at.y);
        t.kind = e.to;
        t.wet = 0;
        break;
      }
      case 'wet':
        for (const p of e.tiles) tile(p.x, p.y).wet = e.turns;
        break;
      case 'dry':
        for (const p of e.tiles) tile(p.x, p.y).wet = 0;
        break;
      case 'houseHit':
        tile(e.at.x, e.at.y).hits++;
        s.glass = e.glassAfter;
        break;
      case 'almanacDraw':
        s.almanac.current = copy(e.card);
        break;
      case 'calm':
        s.almanac.wideNext = true;
        break;
      case 'intent':
        unit(s, e.unit).intent = e.intent ? (copy(e.intent) as Intent) : null;
        break;
      case 'attack': {
        const u = unit(s, e.unit);
        u.intent = null;
        if (c.units[u.def]!.drinksLightning) u.charge = 0;
        break;
      }
      case 'attackSkipped':
        unit(s, e.unit).intent = null;
        break;
      case 'spawnMarked':
        s.spawns = copy(e.marks);
        break;
      case 'surface': {
        const d = c.units[e.def]!;
        s.units.push({
          id: e.unit,
          def: e.def,
          side: 'drowned',
          x: e.at.x,
          y: e.at.y,
          size: d.size,
          hp: e.hp ?? d.hp,
          maxHp: e.hp ?? d.hp,
          frozen: false,
          mired: false,
          charge: 0,
          order: 0,
          moved: false,
          acted: false,
          moveFrom: null,
          moveSeq: -1,
          intent: null,
          phase: 1,
        });
        break;
      }
      case 'bossPhase': {
        const u = unit(s, e.unit);
        u.def = e.def;
        u.hp = e.hp;
        u.maxHp = e.hp;
        u.phase = e.phase;
        u.intent = null;
        u.frozen = false;
        break;
      }
      // Pure presentation: nothing to apply.
      case 'battleStart':
      case 'cast':
      case 'strike':
      case 'chain':
      case 'pushResisted':
      case 'pushEdge':
      case 'bump':
      case 'fall':
      case 'eaten':
      case 'wrightDown':
      case 'weather':
      case 'spawnBlocked':
      case 'glassRestored':
      case 'coreGained':
      case 'upgradePicked':
        break;
    }
  }
  return s;
}

/** What the board shows, for comparing a replay with the real state. */
export function visible(s: BattleState) {
  return {
    phase: s.phase,
    turn: s.turn,
    glass: s.glass,
    card: s.almanac.current,
    tiles: s.tiles.map((t) => `${t.kind}${t.wet > 0 ? '*' : ''}${t.hits}`),
    units: s.units
      .map((u) => ({
        id: u.id,
        def: u.def,
        x: u.x,
        y: u.y,
        hp: u.hp,
        maxHp: u.maxHp,
        phase: u.phase,
        frozen: u.frozen,
        mired: u.mired,
        charge: u.charge,
        intent: u.intent,
      }))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    spawns: s.spawns.filter((m) => !m.hidden).map((m) => ({ x: m.x, y: m.y, hidden: false })),
  };
}
