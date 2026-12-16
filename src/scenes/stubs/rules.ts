/**
 * STUB (Phase A): a small, honest stand-in for C2 `createRules`, until rules-core lands on main.
 *
 * It follows docs/rules.md closely enough to drive the battle scene end to end (deploy, moves,
 * Bolt with chains, Gust, Draft, Rime, undo, Stillwater, weather, telegraphs, attacks, surfacing,
 * win and loss), and it is pure and seeded like the real thing, so previews equal results. It is
 * NOT the rules: no Arc, Siphons, Tidecallers, bosses or upgrades beyond Grounded/Shatter, and
 * the AI is simplified. Delete this file once `src/rules/index.ts` is in.
 */
import { createRng, fork, nextInt, pick, pickWeighted, shuffle } from '../../rules/rng';
import type {
  Action,
  AlmanacCard,
  ApplyResult,
  BattleSetup,
  BattleState,
  Content,
  Coord,
  DamageSource,
  Dir,
  GameEvent,
  GameState,
  Preview,
  RulesApi,
  TileKind,
  Unit,
  WeatherKind,
} from '../../rules/types';

const DIRS: Dir[] = ['N', 'E', 'S', 'W'];
const DV: Record<Dir, Coord> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};
const WRIGHTS = ['wren', 'osric', 'hesper'] as const;
const KIND: Record<string, TileKind> = {
  g: 'ground',
  d: 'ground',
  w: 'water',
  i: 'ice',
  c: 'chasm',
  r: 'rock',
  M: 'mountain',
  h: 'house',
};

const key = (a: Action) => JSON.stringify(a);
const readingOrder = (a: Coord, b: Coord) => a.y - b.y || a.x - b.x;

export function createStubRules(content: Content): RulesApi {
  // -------------------------------------------------------------------------------------------
  // A working battle: one cloned BattleState plus the events emitted so far.
  // -------------------------------------------------------------------------------------------
  class Work {
    ev: GameEvent[] = [];
    constructor(readonly b: BattleState) {}

    get over() {
      return this.b.phase === 'won' || this.b.phase === 'lost';
    }
    on(x: number, y: number) {
      return x >= 0 && y >= 0 && x < this.b.width && y < this.b.height;
    }
    tile(x: number, y: number) {
      return this.b.tiles[y * this.b.width + x]!;
    }
    unitAt(x: number, y: number): Unit | undefined {
      return this.b.units.find((u) => x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size);
    }
    def(u: Unit) {
      return content.units[u.def]!;
    }
    conducts(x: number, y: number) {
      const t = this.tile(x, y);
      const u = this.unitAt(x, y);
      if (u?.frozen) return false;
      return t.kind === 'water' || (t.kind === 'ground' && t.wet > 0);
    }

    damage(u: Unit, base: number, source: DamageSource) {
      if (!this.b.units.includes(u)) return;
      const mods: ('frozen' | 'armor' | 'grounded' | 'shatter')[] = [];
      let amount = base;
      if (source === 'bolt' && u.side === 'wright' && this.b.upgrades.includes('grounded')) {
        amount = 0;
        mods.push('grounded');
      }
      let shattered = false;
      if (u.frozen) {
        if (u.side === 'drowned' && this.b.upgrades.includes('shatter')) {
          amount = base + 2;
          mods.push('shatter');
          shattered = true;
        } else {
          amount = 0;
          mods.push('frozen');
        }
      }
      const armor = this.def(u).armor;
      if (armor > 0 && amount > 0) {
        amount = Math.max(0, amount - armor);
        mods.push('armor');
      }
      const hpBefore = u.hp;
      u.hp = Math.max(0, u.hp - amount);
      const lost = hpBefore - u.hp;
      if (u.side === 'wright') this.b.stats.wrightDamage += lost;
      this.ev.push({
        type: 'damage',
        unit: u.id,
        at: { x: u.x, y: u.y },
        source,
        base,
        amount: lost,
        hpBefore,
        hpAfter: u.hp,
        mods,
      });
      if (shattered) {
        u.frozen = false;
        this.ev.push({ type: 'thaw', unit: u.id, at: { x: u.x, y: u.y }, cause: 'shatter' });
      }
      if (u.hp <= 0) this.kill(u);
    }

    kill(u: Unit) {
      this.b.units = this.b.units.filter((v) => v !== u);
      this.ev.push({ type: 'death', unit: u.id, at: { x: u.x, y: u.y }, side: u.side, def: u.def });
      if (u.side === 'drowned') {
        this.b.stats.kills++;
        // Boss battles (turnLimit 0): won when no boss is left (R-12.3; the Engine is not stubbed).
        const boss = (v: Unit) => content.units[v.def]?.boss === true;
        if (this.b.turnLimit === 0 && boss(u) && !this.b.units.some(boss) && !this.over) {
          this.b.phase = 'won';
          this.b.result = { outcome: 'won', reason: 'bossDefeated' };
          this.b.turnStart = null;
          this.ev.push({ type: 'battleWon', reason: 'bossDefeated' });
        }
      } else {
        this.b.stats.wrightsDown++;
        this.ev.push({ type: 'wrightDown', unit: u.id });
        if (!this.b.units.some((v) => v.side === 'wright')) this.lose('wrightsDown');
      }
    }

    houseHit(at: Coord, cause: DamageSource | 'flood') {
      const t = this.tile(at.x, at.y);
      t.hits++;
      const glassBefore = this.b.glass;
      this.b.glass = Math.max(0, this.b.glass - 1);
      this.b.stats.housesHit++;
      this.ev.push({ type: 'houseHit', at, cause, glassBefore, glassAfter: this.b.glass });
      if (this.b.glass <= 0) this.lose('glassEmpty');
    }

    lose(reason: 'glassEmpty' | 'wrightsDown') {
      if (this.over) return;
      this.b.phase = 'lost';
      this.b.result = { outcome: 'lost', reason };
      this.b.turnStart = null;
      this.ev.push({ type: 'battleLost', reason });
    }

    /** R-6 forcedMove. */
    forced(u: Unit, d: Dir, steps: number, cause: 'gust' | 'draft' | 'weather') {
      const df = this.def(u);
      const at = { x: u.x, y: u.y };
      if (u.frozen)
        return void this.ev.push({
          type: 'pushResisted',
          unit: u.id,
          at,
          dir: d,
          reason: 'frozen',
        });
      if (df.braced)
        return void this.ev.push({
          type: 'pushResisted',
          unit: u.id,
          at,
          dir: d,
          reason: 'braced',
        });
      let left = steps;
      let sliding = false;
      while (left > 0 && !this.over && this.b.units.includes(u)) {
        const to = { x: u.x + DV[d].x, y: u.y + DV[d].y };
        const here = { x: u.x, y: u.y };
        if (!this.on(to.x, to.y))
          return void this.ev.push({ type: 'pushEdge', unit: u.id, at: here, dir: d });
        const v = this.unitAt(to.x, to.y);
        if (v) {
          this.ev.push({
            type: 'bump',
            unit: u.id,
            at: here,
            dir: d,
            into: { kind: 'unit', unit: v.id, at: to },
          });
          this.damage(u, 1, 'bump');
          this.damage(v, 1, 'bump');
          return;
        }
        const t = this.tile(to.x, to.y);
        if (t.kind === 'rock' || t.kind === 'mountain' || t.kind === 'house') {
          this.ev.push({
            type: 'bump',
            unit: u.id,
            at: here,
            dir: d,
            into: { kind: 'tile', tile: t.kind, at: to },
          });
          this.damage(u, 1, 'bump');
          if (t.kind === 'house') this.houseHit(to, 'bump');
          return;
        }
        u.x = to.x;
        u.y = to.y;
        this.ev.push({
          type: 'push',
          unit: u.id,
          from: here,
          to,
          dir: d,
          cause: sliding ? 'slide' : cause,
        });
        if (t.kind === 'chasm' && !df.flier) {
          this.ev.push({ type: 'fall', unit: u.id, at: to });
          this.kill(u);
          return;
        }
        if (t.kind === 'water' && u.side === 'drowned' && !df.flier && !u.mired) {
          u.mired = true;
          this.ev.push({ type: 'mired', unit: u.id, at: to });
        }
        if (t.kind === 'ice' && !df.flier) {
          sliding = true;
          continue;
        }
        sliding = false;
        left--;
      }
    }

    /** R-7 strike and chain (no Arc, no Siphon). */
    strike(t: Coord, dmg: number, source: 'bolt' | 'squall' | 'engine') {
      this.ev.push({ type: 'strike', at: t, source, from: null });
      if (!this.conducts(t.x, t.y)) {
        const u = this.unitAt(t.x, t.y);
        if (u) this.damage(u, dmg, source);
        return;
      }
      const reached: Coord[] = [t];
      const depth = new Map<string, number>([[`${t.x},${t.y}`, 0]]);
      for (let i = 0; i < reached.length; i++) {
        const c = reached[i]!;
        for (const d of DIRS) {
          const n = { x: c.x + DV[d].x, y: c.y + DV[d].y };
          const k = `${n.x},${n.y}`;
          if (!this.on(n.x, n.y) || depth.has(k) || !this.conducts(n.x, n.y)) continue;
          const dn = (depth.get(`${c.x},${c.y}`) ?? 0) + 1;
          depth.set(k, dn);
          reached.push(n);
          this.ev.push({ type: 'chain', from: c, to: n, depth: dn, jump: false });
        }
      }
      for (const c of reached) {
        const u = this.unitAt(c.x, c.y);
        if (u && !this.over) this.damage(u, dmg, source);
      }
    }

    // ---- the Drowned -------------------------------------------------------------------------

    reach(u: Unit, steps: number, drowned: boolean): Map<string, Coord[]> {
      const out = new Map<string, Coord[]>([[`${u.x},${u.y}`, [{ x: u.x, y: u.y }]]]);
      const q: Coord[] = [{ x: u.x, y: u.y }];
      while (q.length) {
        const c = q.shift()!;
        const path = out.get(`${c.x},${c.y}`)!;
        if (path.length - 1 >= steps) continue;
        for (const d of DIRS) {
          const n = { x: c.x + DV[d].x, y: c.y + DV[d].y };
          const k = `${n.x},${n.y}`;
          if (!this.on(n.x, n.y) || out.has(k)) continue;
          const kind = this.tile(n.x, n.y).kind;
          if (kind !== 'ground' && kind !== 'water' && kind !== 'ice') continue;
          const v = this.unitAt(n.x, n.y);
          if (v && v !== u && (drowned ? v.side === 'wright' : v.side === 'drowned')) continue;
          out.set(k, [...path, n]);
          q.push(n);
        }
      }
      // Destinations must be empty (or the unit's own tile).
      for (const [k, p] of out) {
        const end = p[p.length - 1]!;
        const v = this.unitAt(end.x, end.y);
        if (v && v !== u) out.delete(k);
      }
      return out;
    }

    value(t: Coord, self: Unit): number {
      if (!this.on(t.x, t.y)) return 0;
      if (this.tile(t.x, t.y).kind === 'house') return 10;
      const v = this.unitAt(t.x, t.y);
      if (!v || v === self) return 0;
      return v.side === 'wright' ? 6 : -10;
    }

    nearestHouse(c: Coord): number {
      let best = 0;
      let found = false;
      for (let y = 0; y < this.b.height; y++)
        for (let x = 0; x < this.b.width; x++)
          if (this.tile(x, y).kind === 'house') {
            const d = Math.abs(x - c.x) + Math.abs(y - c.y);
            if (!found || d < best) best = d;
            found = true;
          }
      return best;
    }

    telegraph() {
      this.ev.push({ type: 'step', step: 'telegraph', turn: this.b.turn });
      const drowned = this.b.units
        .filter((u) => u.side === 'drowned')
        .sort((a, b) => a.order - b.order);
      for (const u of drowned) {
        if (!this.b.units.includes(u)) continue;
        const df = this.def(u);
        let dests: Coord[][];
        if (u.mired) {
          u.mired = false;
          this.ev.push({ type: 'unmired', unit: u.id });
          dests = [[{ x: u.x, y: u.y }]];
        } else if (u.frozen) dests = [[{ x: u.x, y: u.y }]];
        else dests = [...this.reach(u, df.move, true).values()];
        dests.sort((a, b) => readingOrder(a[a.length - 1]!, b[b.length - 1]!));
        let best: { path: Coord[]; intent: Unit['intent']; s: number }[] = [];
        for (const path of dests) {
          const d = path[path.length - 1]!;
          const ghost = { ...u, x: d.x, y: d.y };
          const opts: { intent: Unit['intent']; v: number }[] = [];
          if (df.attack.kind === 'melee') {
            for (const dir of DIRS) {
              const t = { x: d.x + DV[dir].x, y: d.y + DV[dir].y };
              if (!this.on(t.x, t.y)) continue;
              opts.push({
                intent: { kind: 'melee', dx: DV[dir].x, dy: DV[dir].y, damage: df.attack.damage },
                v: this.value(t, u),
              });
            }
          } else if (df.attack.kind === 'lob') {
            for (let y = 0; y < this.b.height; y++)
              for (let x = 0; x < this.b.width; x++) {
                const c = Math.max(Math.abs(x - d.x), Math.abs(y - d.y));
                if (c < df.attack.minRange || c > df.attack.maxRange) continue;
                opts.push({
                  intent: { kind: 'lob', x, y, damage: df.attack.damage },
                  v: this.value({ x, y }, ghost),
                });
              }
          }
          const occupied = this.b.spawns.some((m) => m.x === d.x && m.y === d.y) ? 2 : 0;
          for (const o of opts) {
            const s = 100 * o.v - this.nearestHouse(d) - occupied;
            if (best.length === 0 || s > best[0]!.s) best = [{ path, intent: o.intent, s }];
            else if (s === best[0]!.s) best.push({ path, intent: o.intent, s });
          }
        }
        const choice = best.length ? best[nextInt(this.b.rng.ai, 0, best.length - 1)]! : null;
        if (choice && choice.path.length > 1) {
          const end = choice.path[choice.path.length - 1]!;
          u.x = end.x;
          u.y = end.y;
          this.ev.push({ type: 'enemyMove', unit: u.id, path: choice.path });
        }
        u.intent = choice?.intent ?? null;
        this.ev.push({ type: 'intent', unit: u.id, intent: u.intent });
      }
      // Spawn marks (R-11.3).
      const b = this.b;
      b.spawns = [];
      if (b.turnLimit === 0 || b.turn < b.turnLimit) {
        const k = b.spawnSchedule[b.turn - 1] ?? 0;
        const cands = b.spawnZone
          .filter((c) => this.tile(c.x, c.y).kind === 'ground' && !this.unitAt(c.x, c.y))
          .sort(readingOrder);
        shuffle(b.rng.spawn, cands);
        const pool = b.enemyPool.map((e) => ({ item: e.def, weight: e.weight }));
        for (const c of cands.slice(0, k))
          b.spawns.push({ x: c.x, y: c.y, def: '', hidden: false });
        for (const m of b.spawns) m.def = pickWeighted(b.rng.spawn, pool);
        if (b.spawns.length)
          this.ev.push({ type: 'spawnMarked', marks: b.spawns.map((m) => ({ ...m })) });
      }
    }

    almanac() {
      const b = this.b;
      this.ev.push({ type: 'step', step: 'almanac', turn: b.turn });
      let reshuffled = false;
      if (b.almanac.deck.length === 0) {
        b.almanac.deck = shuffle(b.rng.deck, b.almanac.discard.splice(0));
        reshuffled = true;
      }
      const kind = b.almanac.deck.shift() ?? 'calm';
      const wide = b.almanac.wideNext && kind !== 'calm';
      if (wide) b.almanac.wideNext = false;
      const card = rollCard(b, kind, wide);
      b.almanac.current = card;
      this.ev.push({ type: 'almanacDraw', card, reshuffled });
    }

    beginPlayer() {
      const b = this.b;
      this.ev.push({ type: 'step', step: 'player', turn: b.turn });
      for (const u of b.units) {
        u.moved = false;
        u.acted = false;
        u.moveFrom = null;
        u.moveSeq = -1;
      }
      b.lastAbilitySeq = -1;
      const { turnStart: _drop, ...snap } = b;
      b.turnStart = structuredClone(snap);
    }

    beginTurn() {
      this.telegraph();
      this.almanac();
      this.beginPlayer();
    }

    weather() {
      const b = this.b;
      this.ev.push({ type: 'step', step: 'weather', turn: b.turn });
      const dried: Coord[] = [];
      for (let y = 0; y < b.height; y++)
        for (let x = 0; x < b.width; x++) {
          const t = this.tile(x, y);
          if (t.wet > 0 && --t.wet === 0) dried.push({ x, y });
        }
      if (dried.length) this.ev.push({ type: 'dry', tiles: dried });
      const card = b.almanac.current;
      if (!card) return;
      this.ev.push({ type: 'weather', card });
      const inBand = (c: Coord) => card.bands.includes(card.axis === 'row' ? c.y : c.x);
      if (card.kind === 'rain') {
        const tiles: Coord[] = [];
        for (let y = 0; y < b.height; y++)
          for (let x = 0; x < b.width; x++)
            if (inBand({ x, y }) && this.tile(x, y).kind === 'ground') {
              this.tile(x, y).wet = 2;
              tiles.push({ x, y });
            }
        if (tiles.length) this.ev.push({ type: 'wet', tiles, turns: 2 });
      } else if (card.kind === 'gust' && card.dir) {
        const d = card.dir;
        const along = (u: Unit) => u.x * DV[d].x + u.y * DV[d].y;
        const line = b.units
          .filter((u) => inBand(u))
          .sort((p, q) => along(q) - along(p) || readingOrder(p, q));
        for (const u of line)
          if (!this.over && b.units.includes(u)) this.forced(u, d, 1, 'weather');
      } else if (card.kind === 'frost') {
        for (let y = 0; y < b.height; y++)
          for (let x = 0; x < b.width; x++) {
            if (!inBand({ x, y }) || this.tile(x, y).kind !== 'water') continue;
            this.tile(x, y).kind = 'ice';
            this.ev.push({ type: 'tile', at: { x, y }, from: 'water', to: 'ice', cause: 'frost' });
            const u = this.unitAt(x, y);
            if (u && !u.frozen && !this.def(u).flier) {
              u.frozen = true;
              this.ev.push({ type: 'freeze', unit: u.id, at: { x, y }, cause: 'frost' });
            }
          }
      } else if (card.kind === 'squall') {
        for (const m of card.marks) if (!this.over) this.strike(m, 2, 'squall');
      } else if (card.kind === 'calm') {
        b.almanac.wideNext = true;
        this.ev.push({ type: 'calm', wideNext: true });
      }
      b.almanac.discard.push(card.kind);
    }

    drownedAct() {
      const b = this.b;
      this.ev.push({ type: 'step', step: 'drowned', turn: b.turn });
      const drowned = b.units.filter((u) => u.side === 'drowned').sort((p, q) => p.order - q.order);
      for (const u of drowned) {
        if (this.over) return;
        if (!b.units.includes(u) || !u.intent) continue;
        if (u.frozen) {
          this.ev.push({ type: 'attackSkipped', unit: u.id, reason: 'frozen' });
          continue;
        }
        const i = u.intent;
        let t: Coord | null = null;
        let dmg = 0;
        if (i.kind === 'melee') {
          t = { x: u.x + i.dx, y: u.y + i.dy };
          dmg = i.damage;
        } else if (i.kind === 'lob') {
          t = { x: i.x, y: i.y };
          dmg = i.damage;
        }
        if (!t || !this.on(t.x, t.y)) continue;
        this.ev.push({ type: 'attack', unit: u.id, intent: i, tiles: [t] });
        const v = this.unitAt(t.x, t.y);
        if (v) this.damage(v, dmg, 'attack');
        else if (this.tile(t.x, t.y).kind === 'house') this.houseHit(t, 'attack');
      }
    }

    surface() {
      const b = this.b;
      this.ev.push({ type: 'step', step: 'surface', turn: b.turn });
      for (const m of b.spawns) {
        if (this.over) return;
        const v = this.unitAt(m.x, m.y);
        if (v) {
          this.ev.push({ type: 'spawnBlocked', at: { x: m.x, y: m.y }, by: v.id });
          this.damage(v, 1, 'spawnBlock');
          continue;
        }
        const u = makeUnit(`d${b.nextUnitNum++}`, m.def, m.x, m.y, b.nextOrder++);
        b.units.push(u);
        this.ev.push({ type: 'surface', unit: u.id, def: u.def, at: { x: m.x, y: m.y } });
      }
      b.spawns = [];
    }

    roundEnd() {
      this.ev.push({ type: 'step', step: 'roundEnd', turn: this.b.turn });
      for (const u of this.b.units)
        if (u.frozen) {
          u.frozen = false;
          this.ev.push({ type: 'thaw', unit: u.id, at: { x: u.x, y: u.y }, cause: 'roundEnd' });
        }
    }

    endTurn(forecast: boolean) {
      const b = this.b;
      this.weather();
      if (this.over) return;
      this.drownedAct();
      if (this.over) return;
      if (b.turnLimit > 0 && b.turn >= b.turnLimit) {
        b.phase = 'won';
        b.result = { outcome: 'won', reason: 'survived' };
        b.turnStart = null;
        this.ev.push({ type: 'battleWon', reason: 'survived' });
        return;
      }
      this.surface();
      if (this.over || forecast) return;
      this.roundEnd();
      b.turn++;
      this.beginTurn();
    }
  }

  function makeUnit(id: string, defId: string, x: number, y: number, order: number): Unit {
    const d = content.units[defId];
    if (!d) throw new RangeError(`unknown unit def ${defId}`);
    return {
      id,
      def: defId,
      side: d.side,
      x,
      y,
      size: d.size,
      hp: d.hp,
      maxHp: d.hp,
      frozen: false,
      mired: false,
      charge: 0,
      order,
      moved: false,
      acted: false,
      moveFrom: null,
      moveSeq: -1,
      intent: null,
      phase: 1,
    };
  }

  function rollCard(b: BattleState, kind: WeatherKind, wide: boolean): AlmanacCard {
    const r = b.rng.weather;
    const card: AlmanacCard = { kind, wide, axis: null, bands: [], dir: null, marks: [], hide: 0 };
    const size = b.width;
    const bands = (n: number) => (wide ? [n, n + 1 < size ? n + 1 : n - 1] : [n]);
    if (kind === 'rain' || kind === 'frost') {
      card.axis = pick(r, ['row', 'col'] as const);
      card.bands = bands(nextInt(r, 0, size - 1));
    } else if (kind === 'gust') {
      card.dir = pick(r, DIRS);
      card.axis = card.dir === 'E' || card.dir === 'W' ? 'row' : 'col';
      card.bands = bands(nextInt(r, 0, size - 1));
    } else if (kind === 'squall') {
      const cands: Coord[] = [];
      for (let y = 0; y < b.height; y++)
        for (let x = 0; x < b.width; x++) {
          const k = b.tiles[y * b.width + x]!.kind;
          if (k === 'ground' || k === 'water' || k === 'ice') cands.push({ x, y });
        }
      card.marks = shuffle(r, cands).slice(0, wide ? 6 : 3);
    } else if (kind === 'fog') card.hide = wide ? 2 : 1;
    return card;
  }

  function newBattle(setup: BattleSetup): BattleState {
    const m = setup.map;
    const region = content.regions[m.region];
    const deckList = setup.deck ?? region?.deck ?? [{ kind: 'calm', count: 1 }];
    const root = createRng(setup.seed);
    const rng = {
      ai: fork(root, 'ai'),
      weather: fork(root, 'weather'),
      deck: fork(root, 'deck'),
      spawn: fork(root, 'spawn'),
    };
    const deck: WeatherKind[] = [];
    for (const c of deckList) for (let i = 0; i < c.count; i++) deck.push(c.kind);
    shuffle(rng.deck, deck);
    const b: BattleState = {
      mapId: m.id,
      regionId: m.region,
      kind: m.kind,
      width: m.rows[0]?.length ?? 0,
      height: m.rows.length,
      tiles: m.rows.flatMap((row) =>
        [...row].map((ch) => ({ kind: KIND[ch] ?? 'ground', wet: ch === 'd' ? 2 : 0, hits: 0 })),
      ),
      units: [],
      deploy: m.deploy.map((c) => ({ ...c })),
      spawnZone: m.spawnZone.map((c) => ({ ...c })),
      spawns: [],
      spawnSchedule: [...m.spawnSchedule],
      enemyPool: (setup.enemyPool ?? region?.enemyPool ?? [{ def: 'beetle', weight: 1 }]).map(
        (e) => ({ ...e }),
      ),
      turn: 1,
      turnLimit: m.turnLimit,
      phase: 'deploy',
      glass: setup.glass,
      glassMax: setup.glassMax,
      almanac: { deck, discard: [], current: null, wideNext: false },
      upgrades: [...setup.upgrades],
      rewindsLeft: 1,
      turnStart: null,
      seq: 0,
      lastAbilitySeq: -1,
      nextOrder: 1,
      nextUnitNum: 1,
      rng,
      stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
      result: null,
    };
    if (setup.start) {
      const s = setup.start;
      b.turn = s.turn;
      b.phase = 'player';
      for (const su of s.units) {
        const isWright = (WRIGHTS as readonly string[]).includes(su.id);
        const u = makeUnit(su.id, su.def, su.x, su.y, isWright ? 0 : b.nextOrder++);
        if (su.hp !== undefined) u.hp = su.hp;
        if (su.intent !== undefined) u.intent = su.intent;
        if (su.frozen) u.frozen = true;
        b.units.push(u);
      }
      b.spawns = s.spawns.map((sp) => ({ ...sp }));
      b.almanac.current = s.card;
      for (const w of s.wet ?? []) b.tiles[w.y * b.width + w.x]!.wet = w.turns;
      const { turnStart: _drop, ...snap } = b;
      b.turnStart = structuredClone(snap);
      return b;
    }
    for (const mu of m.units)
      b.units.push(makeUnit(`d${b.nextUnitNum++}`, mu.def, mu.x, mu.y, b.nextOrder++));
    WRIGHTS.forEach((w, i) => {
      const at = m.deploy[i];
      if (at) b.units.push(makeUnit(w, w, at.x, at.y, 0));
    });
    return b;
  }

  function legalActions(state: GameState): Action[] {
    const b = state.battle;
    if (!b) return [];
    const w = new Work(b);
    const out: Action[] = [];
    if (b.phase === 'deploy') {
      const deploy = [...b.deploy].sort(readingOrder);
      for (const id of WRIGHTS) {
        const u = b.units.find((v) => v.id === id);
        if (!u) continue;
        for (const c of deploy) {
          const v = w.unitAt(c.x, c.y);
          if (v === u || (v && v.side === 'drowned')) continue;
          if (v) continue;
          out.push({ type: 'deploy', unit: id, x: c.x, y: c.y });
        }
      }
      out.push({ type: 'confirmDeploy' });
      return out;
    }
    if (b.phase !== 'player') return out;
    for (const id of WRIGHTS) {
      const u = b.units.find((v) => v.id === id);
      if (!u || u.frozen) continue;
      if (!u.moved && !u.acted) {
        const dests = [...w.reach(u, w.def(u).move, false).values()]
          .map((p) => p[p.length - 1]!)
          .filter((c) => !(c.x === u.x && c.y === u.y))
          .filter((c) => !w.unitAt(c.x, c.y))
          .sort(readingOrder);
        for (const c of dests) out.push({ type: 'move', unit: id, x: c.x, y: c.y });
      }
      if (!u.acted) {
        for (const ab of w.def(u).abilities) {
          const targets: Coord[] = [];
          if (ab === 'bolt') {
            for (const d of DIRS)
              for (let k = 1; k <= 4; k++) {
                const t = { x: u.x + DV[d].x * k, y: u.y + DV[d].y * k };
                if (!w.on(t.x, t.y)) break;
                const kind = w.tile(t.x, t.y).kind;
                if (kind !== 'house' && kind !== 'rock' && kind !== 'mountain') targets.push(t);
              }
            targets.sort(readingOrder);
          } else if (ab === 'gust') {
            for (const d of DIRS) {
              const t = { x: u.x + DV[d].x, y: u.y + DV[d].y };
              if (w.on(t.x, t.y)) targets.push(t);
            }
          } else if (ab === 'draft') {
            for (const d of DIRS)
              for (let k = 1; k <= 3; k++) {
                const t = { x: u.x + DV[d].x * k, y: u.y + DV[d].y * k };
                if (!w.on(t.x, t.y)) break;
                if (w.unitAt(t.x, t.y)) {
                  if (k >= 2) targets.push(t);
                  break;
                }
              }
          } else if (ab === 'rime') {
            for (const d of DIRS) {
              const t = { x: u.x + DV[d].x, y: u.y + DV[d].y };
              if (!w.on(t.x, t.y)) continue;
              const v = w.unitAt(t.x, t.y);
              if (v ? !v.frozen : w.tile(t.x, t.y).kind === 'water') targets.push(t);
            }
          }
          for (const t of targets)
            out.push({ type: 'ability', unit: id, ability: ab, x: t.x, y: t.y });
        }
      }
      if (
        u.moved &&
        !u.acted &&
        u.moveFrom &&
        u.moveSeq > b.lastAbilitySeq &&
        !w.unitAt(u.moveFrom.x, u.moveFrom.y)
      )
        out.push({ type: 'undoMove', unit: id });
    }
    if (b.rewindsLeft > 0 && b.turnStart && b.seq > b.turnStart.seq) out.push({ type: 'rewind' });
    out.push({ type: 'endTurn' });
    return out;
  }

  function applyAction(state: GameState, action: Action): ApplyResult {
    if (!legalActions(state).some((a) => key(a) === key(action))) {
      throw new RangeError(`illegal action ${key(action)}`);
    }
    const next = structuredClone(state);
    const b = next.battle!;
    const w = new Work(b);
    const unit = (id: string) => b.units.find((u) => u.id === id)!;
    switch (action.type) {
      case 'deploy': {
        const u = unit(action.unit);
        u.x = action.x;
        u.y = action.y;
        w.ev.push({ type: 'deploy', unit: u.id, at: { x: u.x, y: u.y } });
        break;
      }
      case 'confirmDeploy':
        w.ev.push({ type: 'battleStart', mapId: b.mapId, turnLimit: b.turnLimit });
        b.phase = 'player';
        w.beginTurn();
        break;
      case 'move': {
        const u = unit(action.unit);
        const path = w.reach(u, w.def(u).move, false).get(`${action.x},${action.y}`)!;
        b.seq++;
        u.moveFrom = { x: u.x, y: u.y };
        u.moveSeq = b.seq;
        u.moved = true;
        u.x = action.x;
        u.y = action.y;
        w.ev.push({ type: 'move', unit: u.id, path });
        break;
      }
      case 'undoMove': {
        const u = unit(action.unit);
        const from = { x: u.x, y: u.y };
        const to = u.moveFrom!;
        u.x = to.x;
        u.y = to.y;
        u.moved = false;
        u.moveFrom = null;
        u.moveSeq = -1;
        w.ev.push({ type: 'undoMove', unit: u.id, from, to });
        break;
      }
      case 'ability': {
        const u = unit(action.unit);
        b.seq++;
        b.lastAbilitySeq = b.seq;
        u.acted = true;
        u.moved = true;
        const t = { x: action.x, y: action.y };
        const dir = dirTo(u, t);
        w.ev.push({ type: 'cast', unit: u.id, ability: action.ability, target: t, dir });
        if (action.ability === 'bolt') w.strike(t, 2, 'bolt');
        else if (action.ability === 'gust') {
          const steps = b.upgrades.includes('headwind') ? 2 : 1;
          for (let k = 3; k >= 1; k--) {
            const v = w.unitAt(u.x + DV[dir].x * k, u.y + DV[dir].y * k);
            if (v && !w.over) w.forced(v, dir, steps, 'gust');
          }
        } else if (action.ability === 'draft') {
          const v = w.unitAt(t.x, t.y);
          if (v) w.forced(v, opposite(dir), 1, 'draft');
        } else if (action.ability === 'rime') {
          const v = w.unitAt(t.x, t.y);
          if (v) {
            v.frozen = true;
            if (v.side === 'wright') v.acted = v.moved = true;
            w.ev.push({ type: 'freeze', unit: v.id, at: t, cause: 'rime' });
          } else {
            w.tile(t.x, t.y).kind = 'ice';
            w.ev.push({ type: 'tile', at: t, from: 'water', to: 'ice', cause: 'rime' });
          }
        }
        break;
      }
      case 'rewind': {
        const snap = structuredClone(b.turnStart!);
        const left = b.rewindsLeft - 1;
        const restored: BattleState = { ...snap, turnStart: b.turnStart, rewindsLeft: left };
        next.battle = restored;
        return { state: next, events: [{ type: 'rewind', rewindsLeft: left }] };
      }
      case 'endTurn':
        b.seq++;
        w.endTurn(false);
        break;
      default:
        throw new RangeError(`unsupported in the stub: ${key(action)}`);
    }
    return { state: next, events: w.ev };
  }

  const summarize = (r: ApplyResult): Preview => {
    const s = { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 };
    for (const e of r.events) {
      if (e.type === 'houseHit') s.housesHit++;
      else if (e.type === 'death' && e.side === 'drowned') s.kills++;
      else if (e.type === 'damage' && e.unit && ['wren', 'osric', 'hesper'].includes(e.unit))
        s.wrightDamage += e.amount;
      else if (e.type === 'wrightDown') s.wrightsDown++;
    }
    return { ...r, summary: s };
  };

  return {
    newRun() {
      throw new RangeError('the stub rules have no runs');
    },
    newBattle,
    applyAction,
    previewAction: (s, a) => summarize(applyAction(s, a)),
    forecastTurn(state) {
      const b = state.battle;
      if (b?.phase !== 'player')
        return {
          state,
          events: [],
          summary: { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 },
        };
      const next = structuredClone(state);
      const nb = next.battle!;
      nb.spawns = nb.spawns.filter((m) => !m.hidden);
      const w = new Work(nb);
      w.endTurn(true);
      return summarize({ state: next, events: w.ev });
    },
    legalActions,
  };
}

function dirTo(from: Coord, to: Coord): Dir {
  if (to.x > from.x) return 'E';
  if (to.x < from.x) return 'W';
  if (to.y > from.y) return 'S';
  return 'N';
}

function opposite(d: Dir): Dir {
  return d === 'N' ? 'S' : d === 'S' ? 'N' : d === 'E' ? 'W' : 'E';
}
