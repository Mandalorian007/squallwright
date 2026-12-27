// The Almanac (R-9): the deck, drawing and rolling cards, and the weather step.

import { forcedMove } from './force';
import { DX, DY } from './geom';
import { strike } from './lightning';
import { nextInt, pick, shuffle } from './rng';
import { type Ctx, canFreeze, defOf, footprint, tileAt, unitAt } from './state';
import type { AlmanacCard, Coord, Dir, RngState, Unit, WeatherKind } from './types';

/** A Squall card's strike on each marked tile (heroes are grounded, R-7). */
export const SQUALL_DAMAGE = 2;

/** The deck at battle start: the list expanded in order, shuffled with rng.deck (R-9.5). */
export function buildDeck(
  list: { kind: WeatherKind; count: number }[],
  rngDeck: RngState,
): WeatherKind[] {
  const deck: WeatherKind[] = [];
  for (const e of list) for (let i = 0; i < e.count; i++) deck.push(e.kind);
  return shuffle(rngDeck, deck);
}

export function blankCard(kind: WeatherKind): AlmanacCard {
  return { kind, wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0 };
}

/** Band b, plus b+1 (or b−1 if b is the last band) when wide (R-9.3). */
function bandsOf(b: number, size: number, wide: boolean): number[] {
  if (!wide) return [b];
  if (size < 2) return [b];
  return b === size - 1 ? [b, b - 1] : [b, b + 1];
}

function bandHasWater(ctx: Ctx, axis: 'row' | 'col', b: number): boolean {
  const s = ctx.s;
  const n = axis === 'row' ? s.width : s.height;
  for (let i = 0; i < n; i++) {
    const t = axis === 'row' ? tileAt(s, i, b) : tileAt(s, b, i);
    if (t.kind === 'water') return true;
  }
  return false;
}

/** Roll a drawn card (R-9.4). All draws from rng.weather, in exactly the listed order. */
function roll(ctx: Ctx, kind: WeatherKind, wide: boolean): AlmanacCard {
  const s = ctx.s;
  const r = s.rng.weather;
  const card = blankCard(kind);
  card.wide = wide;
  const size = (axis: 'row' | 'col') => (axis === 'row' ? s.height : s.width);
  switch (kind) {
    case 'rain': {
      const axis = pick(r, ['row', 'col'] as const);
      const b = nextInt(r, 0, size(axis) - 1);
      card.axis = axis;
      card.bands = bandsOf(b, size(axis), wide);
      break;
    }
    case 'gust': {
      const d = pick(r, ['N', 'E', 'S', 'W'] as const);
      const axis = d === 'E' || d === 'W' ? 'row' : 'col';
      const b = nextInt(r, 0, size(axis) - 1);
      card.dir = d;
      card.axis = axis;
      card.bands = bandsOf(b, size(axis), wide);
      break;
    }
    case 'frost': {
      let axis: 'row' | 'col' = pick(r, ['row', 'col'] as const);
      const eligible = (ax: 'row' | 'col') => {
        const out: number[] = [];
        for (let b = 0; b < size(ax); b++) if (bandHasWater(ctx, ax, b)) out.push(b);
        return out;
      };
      let el = eligible(axis);
      if (el.length === 0) {
        const other = axis === 'row' ? 'col' : 'row';
        const el2 = eligible(other);
        if (el2.length > 0) {
          axis = other;
          el = el2;
        }
      }
      const b = el.length > 0 ? pick(r, el) : nextInt(r, 0, size(axis) - 1);
      card.axis = axis;
      card.bands = bandsOf(b, size(axis), wide);
      break;
    }
    case 'squall': {
      const cands: Coord[] = [];
      for (let y = 0; y < s.height; y++) {
        for (let x = 0; x < s.width; x++) {
          const k = tileAt(s, x, y).kind;
          if (k !== 'house' && k !== 'rock' && k !== 'mountain' && k !== 'chasm')
            cands.push({ x, y });
        }
      }
      shuffle(r, cands);
      card.marks = cands.slice(0, wide ? 6 : 3);
      break;
    }
    case 'fog': {
      // calm16: Fog never hides an opening mark (R-10.1b): the map's own Drowned are always shown.
      const idx = s.spawns.flatMap((m, i) => (m.opening ? [] : [i]));
      shuffle(r, idx);
      const hidden = idx.slice(0, wide ? 2 : 1);
      for (const i of hidden) s.spawns[i]!.hidden = true;
      card.hide = hidden.length;
      break;
    }
    case 'calm':
      break;
  }
  return card;
}

/**
 * Draw the top card and roll it (R-9.4, R-9.5). Reshuffles the discard into an empty deck.
 * Returns the almanacDraw fields; the caller emits the event.
 */
export function drawCard(ctx: Ctx): { card: AlmanacCard; reshuffled: boolean } {
  const s = ctx.s;
  const al = s.almanac;
  let reshuffled = false;
  if (al.deck.length === 0) {
    al.deck = shuffle(s.rng.deck, al.discard);
    al.discard = [];
    reshuffled = true;
  }
  const kind = al.deck.shift();
  if (kind === undefined) {
    // An empty deck and discard: content error, guarded by the loader. Post a Calm.
    al.current = blankCard('calm');
    return { card: al.current, reshuffled };
  }
  const wide = al.wideNext && kind !== 'calm';
  if (wide) al.wideNext = false;
  al.current = roll(ctx, kind, wide);
  return { card: al.current, reshuffled };
}

/** Every tile of the card's bands, reading order. */
function bandTiles(ctx: Ctx, card: AlmanacCard): Coord[] {
  const s = ctx.s;
  const out: Coord[] = [];
  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < s.width; x++) {
      const i = card.axis === 'row' ? y : x;
      if (card.bands.includes(i)) out.push({ x, y });
    }
  }
  return out;
}

/** How far along d a unit is (larger = leading). */
const progress = (u: Unit, d: Dir): number => u.x * DX[d] + u.y * DY[d];
/** The other axis, for ties. */
const across = (u: Unit, d: Dir): number => (DX[d] !== 0 ? u.y : u.x);

/** R-10.4 step 4: wet ground dries by 1, then the posted card resolves and is discarded. */
export function weatherStep(ctx: Ctx): void {
  const s = ctx.s;
  const dried: Coord[] = [];
  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < s.width; x++) {
      const t = tileAt(s, x, y);
      if (t.kind === 'ground' && t.wet > 0) {
        t.wet--;
        if (t.wet === 0) dried.push({ x, y });
      }
    }
  }
  if (dried.length > 0) ctx.ev.push({ type: 'dry', tiles: dried });

  const card = s.almanac.current;
  if (!card) return;
  ctx.ev.push({ type: 'weather', card });
  switch (card.kind) {
    case 'rain': {
      const wet: Coord[] = [];
      for (const p of bandTiles(ctx, card)) {
        const t = tileAt(s, p.x, p.y);
        if (t.kind === 'ground') {
          t.wet = 2;
          wet.push(p);
        }
      }
      if (wet.length > 0) ctx.ev.push({ type: 'wet', tiles: wet, turns: 2 });
      break;
    }
    case 'gust': {
      const d = card.dir!;
      const tiles = bandTiles(ctx, card);
      const movers: Unit[] = [];
      for (const u of s.units) {
        if (footprint(u).some((p) => tiles.some((q) => q.x === p.x && q.y === p.y))) movers.push(u);
      }
      movers.sort((a, b) => progress(b, d) - progress(a, d) || across(a, d) - across(b, d));
      for (const u of movers) if (s.units.includes(u)) forcedMove(ctx, u, d, 1, 'weather');
      break;
    }
    case 'frost': {
      for (const p of bandTiles(ctx, card)) {
        const t = tileAt(s, p.x, p.y);
        if (t.kind !== 'water') continue;
        t.kind = 'ice';
        ctx.ev.push({ type: 'tile', at: p, from: 'water', to: 'ice', cause: 'frost' });
        const u = unitAt(s, p.x, p.y);
        if (u && !u.frozen && !defOf(ctx.c, u).flier && canFreeze(ctx.c, u)) {
          u.frozen = true;
          ctx.ev.push({ type: 'freeze', unit: u.id, at: { x: u.x, y: u.y }, cause: 'frost' });
        }
      }
      break;
    }
    case 'squall':
      for (const m of card.marks) strike(ctx, m.x, m.y, SQUALL_DAMAGE, 'squall', null);
      break;
    case 'fog':
      break;
    case 'calm':
      s.almanac.wideNext = true;
      ctx.ev.push({ type: 'calm', wideNext: true });
      break;
  }
  s.almanac.discard.push(card.kind);
}
