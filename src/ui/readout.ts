/**
 * The board in plain words: the end-turn forecast, "If you end turn now: 1 house hit", and the
 * same forecast after a previewed action, "After this bolt, if you end turn: house hits 2 → 0". Words say "town" for
 * the code's storm-glass (D-032, hearts18). Read only from the
 * previews' summaries and events, which are the rules' own result (R-13.3): the HUD counts, it
 * never re-derives.
 */
import { t } from '../content/copy';
import { settleBattle } from '../rules/run';
import { cloneGame } from '../rules/state';
import type { BattleState, GameEvent, Preview, UnitId } from '../rules/types';
import { doomWords } from './hint';
import { bonusTag } from './outcome';
import {
  isBossDef,
  isWright,
  phaseWords,
  theUnit,
  unitShort,
  WRIGHT_IDS,
  WRIGHT_NAME,
} from './words';

export type Tone = 'good' | 'bad' | 'plain';

export interface ReadoutPart {
  text: string;
  tone: Tone;
}

export interface Readout {
  /** "If you end turn now:" for a forecast, else null. */
  lead: string | null;
  parts: ReadoutPart[];
  /** The whole line as one string (for tests and aria). */
  text: string;
  /** True when a house would be hit or the battle lost: the end-turn button asks first. */
  warn: boolean;
  /** Storm-glass the previewed action cracks on Confirm (0 for a forecast). */
  glassCost: number;
  /**
   * hint9 (critic8 P0): on a forecast, the heroes ending the turn now would lose, in words
   * ("Wren will fall!"), for End turn's subtitle and the help panel; null when every hero stands.
   */
  alert?: string | null;
}

export interface Harm {
  id: UnitId;
  lost: number;
  down: boolean;
  /** hint9: down by a fall into a chasm (wind, a push), not a blow. */
  falls?: boolean;
  /**
   * truth15 (ITB critic: "Frost froze Wren without warning"): the weather freezes this hero (a
   * frozen hero shatters for +2 when hit, and can't move or act while the ice holds).
   */
  freezes?: boolean;
}

/** Per-wright HP lost and who goes down, from the events. */
function wrightHarm(events: readonly GameEvent[]): Harm[] {
  const out: Harm[] = [];
  for (const id of WRIGHT_IDS) {
    let lost = 0;
    let down = false;
    let fell = false;
    let freezes = false;
    for (const e of events) {
      if (e.type === 'damage' && e.unit === id) lost += e.amount;
      else if (e.type === 'fall' && e.unit === id) fell = true;
      else if (e.type === 'wrightDown' && e.unit === id) down = true;
      else if (e.type === 'freeze' && e.unit === id) freezes = true;
    }
    if (lost > 0 || down || freezes) {
      out.push({ id, lost, down, falls: down && fell, ...(freezes ? { freezes } : {}) });
    }
  }
  return out;
}

/** hint9: the heroes a forecast's events take off the board, for `doomWords`. */
export function forecastDooms(events: readonly GameEvent[]): { unit: string; falls: boolean }[] {
  return wrightHarm(events)
    .filter((w) => w.down)
    .map((w) => ({ unit: w.id, falls: !!w.falls }));
}

/**
 * What an action preview is read against (critic P1-2: a selection readout must never seem to
 * disagree with the end-turn forecast beside it).
 */
export interface ActionContext {
  /** What the action is, lower case: "bolt", "gust", "move". The line leads "After this bolt:". */
  what: string;
  /** The end-turn forecast as it stands now (the one under End turn). */
  before?: Preview | null;
  /** The end-turn forecast after this action: `forecastTurn` on the preview's own state. */
  after?: Preview | null;
  /** The storm-glass now, before the action (to read the preview's own glass against). */
  glassNow?: number;
  /** fix25a: the battle before the action, to tag what it does to the bonus goal ("Earns ★"). */
  bonusFrom?: BattleState | null;
}

/**
 * The storm-glass this action costs at once (truth6): a gust that throws a Drowned into a house
 * cracks the glass on Confirm, before the turn ends. Read from the preview's own state (the same
 * `previewAction` run the board shows) against the glass now; with no glass to read against, the
 * preview's own house hits. Never negative.
 */
export function glassCost(p: Preview, glassNow?: number): number {
  const after = p.state?.battle?.glass;
  if (glassNow !== undefined && after !== undefined) return Math.max(0, glassNow - after);
  let lost = 0;
  for (const e of p.events) if (e.type === 'houseHit') lost += e.glassBefore - e.glassAfter;
  return Math.max(0, lost);
}

/**
 * The storm-glass once the turn ends (polish7, critic6 P2-1): the forecast's own glass after the
 * Drowned's turn, then the run's mending if that turn ends the battle. The mending is the rules'
 * own `settleBattle`, the same function `applyAction` runs after an end turn, on a copy of the
 * forecast's state: never a separate estimate. `before` is the glass the turn leaves before any
 * mending; null when the forecast has no battle state to read.
 */
export function forecastGlass(
  p: Preview,
): { before: number; after: number; mended: number; max: number } | null {
  const b = p.state?.battle;
  if (!b) return null;
  const before = b.glass;
  if (!p.state.run || (b.phase !== 'won' && b.phase !== 'lost')) {
    return { before, after: before, mended: 0, max: b.glassMax };
  }
  const g = cloneGame(p.state);
  const ev: GameEvent[] = [];
  settleBattle(g, ev);
  let mended = 0;
  for (const e of ev) if (e.type === 'glassRestored') mended += e.glassAfter - e.glassBefore;
  const run = g.run;
  return {
    before,
    after: run ? run.glass : before,
    mended,
    max: run ? run.glassMax : b.glassMax,
  };
}

/**
 * A forecast reads "If you end turn now: 1 house hit · Wren takes 1".
 *
 * An action reads the board after it, and nothing of the action itself: "After this bolt: houses
 * hit 2 → 0 · Wren safe". Who the action kills, hits and pushes is said once, on the armed
 * ability's panel, except harm to a wright: the action's own harm and the turn's end are summed,
 * so a wright the action downs never reads "safe" (ux10). Drowned outcomes stay on the panel
 * (`outcome.ts`); this line is the end of the turn that would follow, set against the forecast
 * under End turn so the two never disagree. An action that ends the battle says so.
 */
export function readPreview(p: Preview, forecast: boolean, ctx?: ActionContext): Readout {
  const parts: ReadoutPart[] = [];
  const ev = p.events;
  const lost = ev.some((e) => e.type === 'battleLost');
  const won = ev.some((e) => e.type === 'battleWon');
  // The last Drowned sinks with no mark pending: the battle ends at once (squad8).
  const cleared = ev.some((e) => e.type === 'battleWon' && e.reason === 'shoreCleared');
  // One wording for a win (polish11): "Clears the shore: battle won", "Breaks the dredger:
  // battle won", "the battle is won" (holding out to the last turn).
  const winWords = (): string => (cleared ? t('readout.shoreWon') : bossWin(ev));
  const houses = p.summary.housesHit;
  const cost = forecast ? 0 : glassCost(p, ctx?.glassNow);

  if (lost) parts.push({ text: t('readout.lost'), tone: 'bad' });

  if (forecast) {
    // Weather and the Drowned's own blows can hurt a Drowned without sinking it (qa 13).
    const hurt = new Set<UnitId>();
    let wakes: string | null = null;
    for (const e of ev) {
      if (e.type === 'damage' && !isWright(e.unit) && e.amount > 0) hurt.add(e.unit);
      else if (e.type === 'bossPhase') wakes = phaseWords(e.def).wakes;
    }
    for (const e of ev) {
      if ((e.type === 'death' && e.side === 'drowned') || e.type === 'bossPhase') {
        hurt.delete(e.unit);
      } else if (e.type === 'eaten') hurt.delete(e.unit);
    }
    parts.push({
      text: houses > 0 ? houseHits(houses) : t('readout.housesSafe'),
      tone: houses > 0 ? 'bad' : 'good',
    });
    // hint9 (critic8 P0): a hero the turn takes leads the line, in the Hint's own words
    // ("Wren will fall!"), before the houses: it is the worst thing on it.
    const doom = doomWords(forecastDooms(ev));
    if (doom) parts.unshift({ text: doom, tone: 'bad' });
    for (const w of wrightHarm(ev)) if (!w.down) parts.push(harmPart(w));
    if (p.summary.kills > 0) {
      parts.push({ text: t('readout.sink', { n: p.summary.kills }), tone: 'good' });
    }
    if (hurt.size > 0) parts.push({ text: t('readout.hurt', { n: hurt.size }), tone: 'good' });
    if (wakes) parts.push({ text: wakes, tone: 'bad' });
    if (won && !lost) {
      parts.push({ text: winWords(), tone: 'good' });
      // The glass the win mends, so "1 house hit" from 4 reads up to the 4 the glass will show.
      const g = forecastGlass(p);
      if (g && g.mended > 0) {
        parts.push({
          text: t('readout.townMended', { n: g.mended, after: g.after, max: g.max }),
          tone: 'good',
        });
      }
    }
  } else {
    // What it costs now comes first (truth6): the glass the action itself cracks on Confirm.
    if (cost > 0) parts.push({ text: t('readout.costsNow', { n: cost }), tone: 'bad' });
    if (won && !lost) {
      parts.push({ text: winWords(), tone: 'good' });
      // The action's own harm to a wright still reads, even on a win (ux10).
      for (const w of wrightHarm(ev)) parts.push(harmPart(w, true));
    }
    if (!won && !lost) {
      // The action's own harm to a wright counts with the turn's end (ux10, critic9 P1: a bolt
      // that chains through Osric's water read "Osric safe" while it downed him).
      const delta = endTurnDelta(ctx?.before ?? null, ctx?.after ?? null, wrightHarm(ev));
      const a = ctx?.after;
      if (cost > 0 && a && delta.length > 0 && !isLost(a)) {
        // Then the end of the turn, as a count: "house hits 2 → 1" beside a glass lost now
        // would read as if the action saved a house it did not.
        const n = a.summary.housesHit;
        delta[0] =
          n > 0
            ? { text: t('readout.then', { hits: houseHits(n) }), tone: 'bad' }
            : { text: t('readout.thenSafe'), tone: 'good' };
      }
      parts.push(...delta);
    }
  }

  // fix25a (panel23c #4): what it does to the bonus goal, last (the houses and heroes lead).
  const tag = bonusTag(ctx?.bonusFrom, p.state?.battle);
  if (tag) parts.push({ text: tag.text, tone: tag.tone });

  // An action that costs glass now leads with that cost, no "After this gust:" before it.
  // "Clears the shore: battle won" stands alone: it already says what the action does, and so
  // does "Breaks the dredger: battle won".
  const warnLoss = !forecast && !lost && parts.some((x) => x.text === AFTER_LOST);
  // The bar is the end of the turn, never the action's own effect (refine3 #8, critic2: "Touches
  // no one" on the panel beside "After this bolt: Osric takes 1" read as a contradiction), so its
  // lead says so: "If you end turn now:", "After this bolt, if you end turn:".
  const lead = forecast
    ? FORECAST_LEAD
    : ctx && cost === 0 && !warnLoss && !(won && !lost && winWords() !== t('readout.won'))
      ? ctx.what === 'move'
        ? t('readout.afterMove')
        : t('readout.afterLead', { what: ctx.what })
      : null;
  const first = parts[0];
  if (first && !lead) first.text = first.text.charAt(0).toUpperCase() + first.text.slice(1);

  const body = parts.map((x) => x.text).join(' · ');
  // hint9: a forecast that hurts or downs a hero warns too: End turn never reads "Houses safe"
  // over a hero about to fall.
  const harm = forecast && !lost ? wrightHarm(ev) : [];
  return {
    lead: parts.length > 0 ? lead : null,
    glassCost: cost,
    parts,
    text: lead && parts.length > 0 ? `${lead} ${body}` : body,
    warn: houses > 0 || lost || warnLoss || harm.length > 0,
    alert: forecast && !lost ? doomWords(forecastDooms(ev)) : null,
  };
}

/**
 * A boss's fall in the readout's words: "breaks the dredger: battle won". A win with no boss
 * dying in it (the last turn held) is "the battle is won".
 */
function bossWin(ev: readonly GameEvent[]): string {
  const win = ev.find((e) => e.type === 'battleWon');
  if (
    win?.type === 'battleWon' &&
    (win.reason === 'bossDefeated' || win.reason === 'engineBroken')
  ) {
    for (let i = ev.length - 1; i >= 0; i--) {
      const e = ev[i]!;
      if (e.type === 'death' && e.side === 'drowned' && isBossDef(e.def)) {
        const n = unitShort(e.def);
        return t('readout.bossWon', { boss: theUnit(n) });
      }
    }
    return t('readout.anyBossWon');
  }
  return t('readout.won');
}

const isLost = (p: Preview) => p.events.some((e) => e.type === 'battleLost');

/**
 * The words under End turn for a forecast (hint9): a hero lost first ("Wren will fall!"), else the
 * first bad part (houses hit, a hero hurt, the battle lost), else "Houses safe".
 */
export function endSubtitle(r: Readout): string {
  if (r.alert) return r.alert;
  if (!r.warn) return t('readout.housesSafeCap');
  const text = (r.parts.find((p) => p.tone === 'bad') ?? r.parts[0])?.text ?? '';
  // fix25b (panel23c bug 7): the button's own short words for a loss ("battle lost").
  return text === t('readout.lost') ? t('readout.endLost') : text;
}

/**
 * intro10 (critic9 P2: "2 houses hit" under End turn while one house's diamond read 2): the count
 * is hits, as the diamonds count them, so it says hits: "1 house hit", "2 house hits" (the loss
 * line's own words).
 */
export function houseHits(n: number): string {
  return t('readout.houseHits', { n });
}

/** The end-turn forecast's lead (refine3 #8). */
export const FORECAST_LEAD = t('readout.forecastLead');

/** An action after which ending the turn would lose: a warning, never "After this move:" first. */
export const AFTER_LOST = t('readout.afterLost');

/**
 * The end of the turn after an action, against the forecast before it: "house hits 2 → 0 · Wren
 * takes 2". Unchanged houses read "houses safe" or "still 2 house hits". A wright the turn's end
 * would hurt after the action is always named (qa 3: a move into a marked tile must say so before
 * it is made), and one the action gets out of harm reads "Wren safe". Empty when either forecast
 * is missing.
 */
export function endTurnDelta(
  before: Preview | null,
  after: Preview | null,
  now: readonly Harm[] = [],
): ReadoutPart[] {
  if (!before || !after) return [];
  // refine2: the end-turn forecast is right (its house hits reach the hearts left), but the
  // turn is not over: the player can still change it, so the line warns rather than rules.
  if (isLost(after)) return [{ text: AFTER_LOST, tone: 'bad' }];
  const out: ReadoutPart[] = [];
  const b = before.summary.housesHit;
  const a = after.summary.housesHit;
  if (isLost(before)) {
    out.push({
      text: t('readout.noLongerLost', { rest: a > 0 ? houseHits(a) : t('readout.housesSafe') }),
      tone: 'good',
    });
  } else if (a === b) {
    out.push(
      a > 0
        ? { text: t('readout.still', { hits: houseHits(a) }), tone: 'bad' }
        : { text: t('readout.housesSafe'), tone: 'good' },
    );
  } else {
    out.push({ text: t('readout.delta', { b, a }), tone: a < b ? 'good' : 'bad' });
  }
  const was = wrightHarm(before.events);
  const will = wrightHarm(after.events);
  for (const id of WRIGHT_IDS) {
    const name = WRIGHT_NAME[id];
    const w = will.find((x) => x.id === id);
    const n = now.find((x) => x.id === id);
    if (w || n) {
      // Harm from the action itself and from the turn's end, summed: one clause per wright.
      const lost = (w?.lost ?? 0) + (n?.lost ?? 0);
      const freezes = !!(w?.freezes || n?.freezes);
      out.push(
        harmPart(
          { id, lost, down: !!(w?.down || n?.down), ...(freezes ? { freezes } : {}) },
          !!n?.freezes,
        ),
      );
    } else if (was.some((x) => x.id === id))
      out.push({ text: t('readout.hero.safe', { name }), tone: 'good' });
  }
  return out;
}

/**
 * rime17 (kit17, R-4.4): `byAction` says the action itself froze the hero (Hesper's Rime on a
 * friend). That ice shields it (it takes 0 this turn, R-5), so the line reads as protection,
 * "Wren shielded", in plain ink, not a coral threat. Weather that freezes a hero still warns
 * (truth15).
 */
function harmPart(w: Harm, byAction = false): ReadoutPart {
  const name = WRIGHT_NAME[w.id as keyof typeof WRIGHT_NAME];
  if (w.down) return { text: t('readout.hero.down', { name }), tone: 'bad' };
  if (byAction && w.freezes && w.lost === 0)
    return { text: t('readout.hero.shielded', { name }), tone: 'plain' };
  if (w.freezes) {
    return {
      text:
        w.lost > 0
          ? t('readout.hero.freezesTakes', { name, n: w.lost })
          : t('readout.hero.freezes', { name }),
      tone: 'bad',
    };
  }
  return { text: t('readout.hero.takes', { name, n: w.lost }), tone: 'bad' };
}
