/**
 * A `Preview` in plain words: "Kills 2 · houses safe · Wren takes 1", or for the end-turn forecast
 * "If you end now: 1 house hit". Read only from the preview's summary and events, which are the
 * rules' own result (R-13.3): the HUD counts, it never re-derives.
 */
import type { GameEvent, Preview, UnitId } from '../rules/types';
import { isWright, WRIGHT_IDS, WRIGHT_NAME } from './words';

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

export function readPreview(p: Preview, forecast: boolean): Readout {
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
  for (const e of ev) {
    if (e.type === 'damage' && !isWright(e.unit) && e.amount > 0) hurt.add(e.unit);
    else if (e.type === 'death' && e.side === 'drowned') killed.add(e.unit);
    else if (e.type === 'eaten' && !isWright(e.unit)) killed.add(e.unit);
    else if (e.type === 'freeze' && !isWright(e.unit)) frozen.add(e.unit);
    else if (e.type === 'push' && !pushedIds.has(e.unit)) {
      pushedIds.add(e.unit);
      pushed++;
    }
  }
  for (const id of killed) hurt.delete(id);

  const houses = p.summary.housesHit;
  const houseText =
    houses > 0 ? `${plural(houses, 'house')} hit` : forecast ? 'houses safe' : 'houses safe';
  const housePart: ReadoutPart = { text: houseText, tone: houses > 0 ? 'bad' : 'good' };

  if (lost) {
    parts.push({ text: 'the battle is lost', tone: 'bad' });
  }

  if (forecast) {
    parts.push(housePart);
  } else {
    if (p.summary.kills > 0) parts.push({ text: `Kills ${p.summary.kills}`, tone: 'good' });
    if (hurt.size > 0) parts.push({ text: `Hurts ${hurt.size}`, tone: 'good' });
    if (frozen.size > 0) parts.push({ text: `Freezes ${frozen.size}`, tone: 'good' });
    if (parts.length === 0 && pushed > 0) {
      parts.push({ text: `Moves ${pushed}`, tone: 'plain' });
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
  if (won && !lost) parts.push({ text: 'the battle is won', tone: 'good' });

  // First letter up, the rest as written.
  const first = parts[0];
  if (first && !forecast) first.text = first.text.charAt(0).toUpperCase() + first.text.slice(1);

  const lead = forecast ? 'If you end now:' : null;
  const body = parts.map((x) => x.text).join(' · ');
  return {
    lead,
    parts,
    text: lead ? `${lead} ${body}` : body,
    warn: houses > 0 || !!lost,
  };
}
