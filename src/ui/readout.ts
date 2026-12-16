/**
 * A `Preview` in plain words: "This bolt: kills 2 · no house hit · Wren takes 1", or for the
 * end-turn forecast "If you end now: 1 house hit". Read only from the preview's summary and events, which are the
 * rules' own result (R-13.3): the HUD counts, it never re-derives.
 */
import type { GameEvent, Preview, UnitId } from '../rules/types';
import { isWright, phaseWords, WRIGHT_IDS, WRIGHT_NAME } from './words';

export type Tone = 'good' | 'bad' | 'plain';

export interface ReadoutPart {
  text: string;
  tone: Tone;
}

export interface Readout {
  /** "If you end now:" for a forecast, else null. */
  lead: string | null;
  parts: ReadoutPart[];
  /** The whole line as one string (for tests and aria). */
  text: string;
  /** True when a house would be hit or the battle lost: the end-turn button asks first. */
  warn: boolean;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Per-wright HP lost and who goes down, from the events. */
function wrightHarm(events: readonly GameEvent[]): { id: UnitId; lost: number; down: boolean }[] {
  const out: { id: UnitId; lost: number; down: boolean }[] = [];
  for (const id of WRIGHT_IDS) {
    let lost = 0;
    let down = false;
    for (const e of events) {
      if (e.type === 'damage' && e.unit === id) lost += e.amount;
      else if (e.type === 'wrightDown' && e.unit === id) down = true;
    }
    if (lost > 0 || down) out.push({ id, lost, down });
  }
  return out;
}

/**
 * What an action preview is read against (critic P1-2: a selection readout must never seem to
 * disagree with the end-turn forecast beside it).
 */
export interface ActionContext {
  /** What the action is, lower case: "bolt", "gust", "move". The line leads "This bolt:". */
  what: string;
  /** The end-turn forecast as it stands now (the one under End turn). */
  before?: Preview | null;
  /** The end-turn forecast after this action: `forecastTurn` on the preview's own state. */
  after?: Preview | null;
}

/**
 * An action reads "This bolt: kills 2 · no house hit · end turn: houses hit 2 → 0". The first
 * parts are this action alone; the last is the end-turn forecast before and after it, so it
 * starts from the same number the forecast under End turn shows.
 */
export function readPreview(p: Preview, forecast: boolean, ctx?: ActionContext): Readout {
  const parts: ReadoutPart[] = [];
  const ev = p.events;
  const lost = ev.find((e) => e.type === 'battleLost');
  const won = ev.find((e) => e.type === 'battleWon');

  // Drowned hurt but not killed, and frozen: what an ability did to the enemy.
  const hurt = new Set<UnitId>();
  const killed = new Set<UnitId>();
  const frozen = new Set<UnitId>();
  let pushed = 0;
  const pushedIds = new Set<UnitId>();
  // Units a push reached but could not move (braced, frozen, a boss): the readout says so (C14).
  const held = new Set<UnitId>();
  // Drowned a push ran into something (qa 13): "1 bumps, takes 1". `struck` took other harm too.
  const bumped = new Set<UnitId>();
  const struck = new Set<UnitId>();
  // A push that met the board edge at once: nothing moved.
  let edged = false;
  // The blow that breaks a boss and wakes its next shape (qa 4): the Maelstrom, then the Engine.
  let phase: Extract<GameEvent, { type: 'bossPhase' }> | null = null;
  for (const e of ev) {
    if (e.type === 'damage' && !isWright(e.unit) && e.amount > 0) {
      hurt.add(e.unit);
      if (e.source !== 'bump') struck.add(e.unit);
    } else if (e.type === 'death' && e.side === 'drowned') killed.add(e.unit);
    else if (e.type === 'eaten' && !isWright(e.unit)) killed.add(e.unit);
    else if (e.type === 'freeze' && !isWright(e.unit)) frozen.add(e.unit);
    else if (e.type === 'pushResisted') held.add(e.unit);
    else if (e.type === 'bump' && !isWright(e.unit)) bumped.add(e.unit);
    else if (e.type === 'pushEdge') edged = true;
    else if (e.type === 'bossPhase') phase = e;
    else if (e.type === 'push' && !pushedIds.has(e.unit)) {
      pushedIds.add(e.unit);
      pushed++;
    }
  }
  for (const id of killed) {
    hurt.delete(id);
    bumped.delete(id);
  }
  // A bump is its own part; a Drowned that only bumped is not counted under "hurts" as well.
  for (const id of bumped) if (!struck.has(id)) hurt.delete(id);
  const woke = phase ? phaseWords(phase.def) : null;
  if (phase) hurt.delete(phase.unit);

  const houses = p.summary.housesHit;
  const houseText =
    houses > 0 ? `${plural(houses, 'house')} hit` : forecast ? 'houses safe' : 'no house hit';
  const housePart: ReadoutPart = { text: houseText, tone: houses > 0 ? 'bad' : 'good' };

  if (lost) {
    parts.push({ text: 'the battle is lost', tone: 'bad' });
  }

  if (forecast) {
    parts.push(housePart);
  } else {
    if (woke) {
      parts.push({ text: woke.breaks, tone: 'good' });
      parts.push({ text: woke.wakes, tone: 'bad' });
    }
    if (p.summary.kills > 0) parts.push({ text: `kills ${p.summary.kills}`, tone: 'good' });
    if (hurt.size > 0) parts.push({ text: `hurts ${hurt.size}`, tone: 'good' });
    if (frozen.size > 0) parts.push({ text: `freezes ${frozen.size}`, tone: 'good' });
    if (parts.length === 0 && pushed > 0) {
      parts.push({ text: `moves ${pushed}`, tone: 'plain' });
    }
    if (bumped.size > 0) {
      parts.push({
        text: bumped.size === 1 ? '1 bumps, takes 1' : `${bumped.size} bump, take 1 each`,
        tone: 'good',
      });
    }
    if (held.size > 0) parts.push({ text: `${held.size} won't move`, tone: 'plain' });
    // A push into the board edge (qa 13): say that nothing happens.
    if (parts.length === 0 && pushed === 0 && edged && wrightHarm(ev).length === 0) {
      parts.push({ text: 'nothing moves', tone: 'plain' });
    }
    parts.push(housePart);
  }

  for (const w of wrightHarm(ev)) {
    const name = WRIGHT_NAME[w.id as keyof typeof WRIGHT_NAME];
    parts.push({ text: w.down ? `${name} down` : `${name} takes ${w.lost}`, tone: 'bad' });
  }

  if (forecast && p.summary.kills > 0) {
    parts.push({ text: `${plural(p.summary.kills, 'Drowned', 'Drowned')} sink`, tone: 'good' });
  }
  // Weather and the Drowned's own blows can hurt a Drowned without sinking it (qa 13).
  if (forecast && hurt.size > 0) parts.push({ text: `${hurt.size} Drowned hurt`, tone: 'good' });
  if (forecast && woke) parts.push({ text: woke.wakes, tone: 'bad' });
  if (won && !lost) parts.push({ text: 'the battle is won', tone: 'good' });

  if (!forecast && ctx && !lost && !won) {
    parts.push(...endTurnDelta(ctx.before ?? null, ctx.after ?? null));
  }

  // With no lead, the first letter goes up; the rest as written.
  // A forecast read with a context is the one after a previewed action (qa 15).
  const lead = forecast
    ? ctx
      ? `After this ${ctx.what}:`
      : 'If you end now:'
    : ctx
      ? `This ${ctx.what}:`
      : null;
  const first = parts[0];
  if (first && !lead) first.text = first.text.charAt(0).toUpperCase() + first.text.slice(1);

  const body = parts.map((x) => x.text).join(' · ');
  return {
    lead,
    parts,
    text: lead ? `${lead} ${body}` : body,
    warn: houses > 0 || !!lost,
  };
}

const isLost = (p: Preview) => p.events.some((e) => e.type === 'battleLost');

/**
 * The end-turn forecast before and after an action: "end turn: houses hit 2 → 0 · Wren takes 2".
 * Houses are left out when both forecasts are calm. A wright the turn's end would hurt after the
 * action is always named (qa 3: a move into a marked tile must say so before it is made), and
 * one the action gets out of harm reads "Wren safe". Empty when either forecast is missing.
 */
export function endTurnDelta(before: Preview | null, after: Preview | null): ReadoutPart[] {
  if (!before || !after) return [];
  if (isLost(after)) return [{ text: 'end turn: the battle is lost', tone: 'bad' }];
  const out: ReadoutPart[] = [];
  const b = before.summary.housesHit;
  const a = after.summary.housesHit;
  if (isLost(before)) {
    out.push({
      text: `no longer lost, ${a > 0 ? `${plural(a, 'house')} hit` : 'houses safe'}`,
      tone: 'good',
    });
  } else if (a === b) {
    if (a > 0) out.push({ text: `still ${plural(a, 'house')} hit`, tone: 'bad' });
  } else {
    out.push({ text: `houses hit ${b} → ${a}`, tone: a < b ? 'good' : 'bad' });
  }
  const was = wrightHarm(before.events);
  const will = wrightHarm(after.events);
  for (const id of WRIGHT_IDS) {
    const name = WRIGHT_NAME[id];
    const w = will.find((x) => x.id === id);
    if (w) out.push({ text: w.down ? `${name} down` : `${name} takes ${w.lost}`, tone: 'bad' });
    else if (was.some((x) => x.id === id)) out.push({ text: `${name} safe`, tone: 'good' });
  }
  const first = out[0];
  if (first) first.text = `end turn: ${first.text}`;
  return out;
}
