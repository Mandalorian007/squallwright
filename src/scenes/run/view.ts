/**
 * What each run screen shows, worked out from the state and the content alone: no DOM, so it is
 * tested on the real rules in Node (view.test.ts). The DOM in flow.ts only lays these out.
 *
 * Everything here reads the state as the rules left it. Nothing is re-derived: the glass mended is
 * the run's glass after the win minus the battle's glass at its end, both as the rules wrote them.
 */

import { type ContentPack, recordPage } from '../../content';
import { t } from '../../content/copy';
import { WRIGHT_IDS } from '../../content/registry';
import { MEND_CORE } from '../../rules/run';
import type {
  Action,
  BattleResult,
  BattleStats,
  GameState,
  RegionId,
  RunState,
  UpgradeId,
  WeatherKind,
  WrightId,
} from '../../rules/types';
import { REGION_COPY, regionAt, type StoryPage, storyPage } from './copy';

export const WRIGHTS: readonly WrightId[] = WRIGHT_IDS;

/** A run stage the flow knows how to draw (the rules' RunStage, plus anything new as 'other'). */
export type Screen = 'chooseRegion' | 'reward' | 'page' | 'upgrade' | 'won' | 'lost' | 'battle';

// ---------------------------------------------------------------------------------------------
// The progress strip
// ---------------------------------------------------------------------------------------------

export interface Pip {
  state: 'done' | 'now' | 'todo';
  boss: boolean;
}

export interface Progress {
  /** "The Reedwater", or null between regions. */
  regionName: string | null;
  /** "battle 2 of 3", or null between regions. */
  battleLabel: string | null;
  /** The current battle is the region's boss (or the final). */
  boss: boolean;
  /** One pip per battle in the current region. Empty between regions. */
  pips: Pip[];
  /** Regions finished, and how many a run has. */
  regionsDone: number;
  regionsTotal: number;
  /** "Daily Squall · 2026-12-15", or null for a standard run. */
  mode: string | null;
}

export function regionName(c: ContentPack, id: RegionId): string {
  return c.regions[id]?.name ?? id;
}

/** Battles in a region, boss included. */
export function battlesIn(c: ContentPack, id: RegionId): number {
  return (c.regions[id]?.battles ?? 0) + 1;
}

export function progressOf(c: ContentPack, run: RunState): Progress {
  const total = Object.keys(c.regions).length;
  const mode =
    run.mode === 'daily'
      ? run.date
        ? t('runView.mode', { date: run.date })
        : t('daily.title')
      : null;
  const region = run.region;
  if (!region) {
    return {
      regionName: null,
      battleLabel: null,
      boss: false,
      pips: [],
      regionsDone: run.regionsDone.length,
      regionsTotal: total,
      mode,
    };
  }
  const of = battlesIn(c, region);
  const n = Math.min(run.battleIndex, of - 1);
  // On the reward screen the battle just played is done.
  const doneNow = run.stage === 'reward' || run.stage === 'won';
  const pips: Pip[] = [];
  for (let i = 0; i < of; i++) {
    const state = i < n || (i === n && doneNow) ? 'done' : i === n ? 'now' : 'todo';
    pips.push({ state, boss: i === of - 1 });
  }
  return {
    regionName: regionName(c, region),
    battleLabel: t('runView.battleLabel', { n: n + 1, of }),
    boss: n === of - 1,
    pips,
    regionsDone: run.regionsDone.length,
    regionsTotal: total,
    mode,
  };
}

// ---------------------------------------------------------------------------------------------
// chooseRegion
// ---------------------------------------------------------------------------------------------

export interface DeckCard {
  kind: WeatherKind;
  name: string;
  count: number;
  text: string;
}

export interface RegionView {
  id: RegionId;
  name: string;
  blurb: string | null;
  boss: string | null;
  /** Battles to play there, boss included. */
  battles: number;
  /** Can be chosen now. */
  open: boolean;
  /** Boss beaten this run. */
  done: boolean;
  /** Played after all the others (the Bay). */
  last: boolean;
  at: { x: number; y: number };
  deck: DeckCard[];
}

export function deckOf(c: ContentPack, id: RegionId): DeckCard[] {
  const deck = c.regions[id]?.deck ?? [];
  return deck.map((d) => ({
    kind: d.kind,
    name: c.text.weather[d.kind]?.name ?? d.kind,
    count: d.count,
    text: c.text.weather[d.kind]?.text ?? '',
  }));
}

/** Every region in content order, with which can be chosen now (from the legal actions). */
export function regionsOf(c: ContentPack, run: RunState, legal: readonly Action[]): RegionView[] {
  const open = new Set<RegionId>();
  for (const a of legal) if (a.type === 'chooseRegion') open.add(a.region);
  return Object.values(c.regions).map((r, i) => ({
    id: r.id,
    name: r.name,
    blurb: c.text.regions?.[r.id]?.intro ?? readBlurb(r) ?? null,
    boss: REGION_COPY[r.id]?.boss ?? null,
    battles: r.battles + 1,
    open: open.has(r.id),
    done: run.regionsDone.includes(r.id),
    last: r.order === 'last',
    at: regionAt(r.id, i),
    deck: deckOf(c, r.id),
  }));
}

/** A `blurb` content may add to a region later (see Requests). */
function readBlurb(r: object): string | undefined {
  const b = (r as { blurb?: unknown }).blurb;
  return typeof b === 'string' && b.length > 0 ? b : undefined;
}

// ---------------------------------------------------------------------------------------------
// reward (and the story page after a region boss)
// ---------------------------------------------------------------------------------------------

export interface RewardView {
  /** The map just won ("The Millrace"). */
  mapName: string;
  regionName: string | null;
  kind: 'battle' | 'boss' | 'final';
  /** Why the battle was won, for the eyebrow ("Shore cleared"; ux10, critic9). */
  why: string;
  /** The glass as the battle ended, and after the win's mending. */
  glassBefore: number;
  glassAfter: number;
  glassMax: number;
  mended: number;
  /** No house was hit. */
  clean: boolean;
  housesHit: number;
  /** bossfeel15: the battle's houses, and those that came through without a hit. */
  houses: number;
  housesSaved: number;
  kills: number;
  /** A charge core washed up (region bosses). */
  core: boolean;
  /** Unspent cores now. */
  cores: number;
  /** The guild record page found, if a region boss fell. */
  page: { region: RegionId; number: number; of: number; page: StoryPage } | null;
  /** Where Continue leads, in words. */
  next: string;
  /** The gold button's label: Continue, naming the next screen (refine1, critic #10). */
  go: string;
}

/** The reward eyebrow: why the battle was won, in plain words. */
/**
 * fix23a (panel23 #9): the houses line counts houses with no hit, not houses standing: a hit
 * house still stands, so "2 of 3 houses saved" read as wrong. "1 of 2 houses kept dry".
 */
export function housesLine(r: Pick<RewardView, 'houses' | 'housesSaved'>): string {
  return r.housesSaved === r.houses
    ? t('flow.reward.allSaved', { n: r.houses })
    : t('flow.reward.someSaved', { saved: r.housesSaved, n: r.houses });
}

/** fix23a (panel23 #9): why the town healed after a win ("Town +2" had no reason); '' if not. */
export function mendWhy(r: Pick<RewardView, 'mended' | 'clean'>): string {
  if (r.mended <= 0) return '';
  return t(r.clean ? 'runView.mend.whyClean' : 'runView.mend.why');
}

export function winWhy(result: BattleResult | null, boss: boolean): string {
  const reason = result && result.outcome === 'won' ? result.reason : null;
  if (boss && reason !== 'engineBroken') return t('runView.why.boss');
  switch (reason) {
    case 'shoreCleared':
      return t('runView.why.shoreCleared');
    case 'survived':
      return t('runView.why.survived');
    case 'bossDefeated':
      return t('runView.why.boss');
    case 'engineBroken':
      return t('runView.why.engineBroken');
    default:
      return t(boss ? 'runView.why.boss' : 'runView.why.battle');
  }
}

export function rewardOf(c: ContentPack, g: GameState): RewardView | null {
  const run = g.run;
  const b = g.battle;
  if (!run || !b) return null;
  const map = c.maps[b.mapId] as { name?: string } | undefined;
  const region = run.region;
  const regionDef = region ? c.regions[region] : undefined;
  const boss = b.kind !== 'battle';
  // bossfeel15: the houses that came through unhit. A board whose tiles carry no hits but whose
  // stats do (a dev win) falls back on the hit count, so the line never contradicts the stars.
  const houses = b.tiles.filter((t) => t.kind === 'house').length;
  const unhit = b.tiles.filter((t) => t.kind === 'house' && t.hits === 0).length;
  const housesSaved =
    unhit === houses && b.stats.housesHit > 0 ? Math.max(0, houses - b.stats.housesHit) : unhit;
  const pageRegion = boss && region && run.pages.includes(region) ? region : null;
  const pagesTotal = Object.values(c.regions).filter((r) => r.order !== 'last').length;
  let next = t('runView.next.region');
  let go = t('runView.go.region');
  if (regionDef && run.battleIndex < regionDef.battles) {
    const of = regionDef.battles + 1;
    const n = run.battleIndex + 2;
    next = t(n === of ? 'runView.next.boss' : 'runView.next.battle', { n, of });
    go = t(n === of ? 'runView.go.boss' : 'runView.go.battle', { n });
  } else if (run.cores > 0) {
    next = t('runView.next.upgrade');
    go = t('runView.go.upgrade');
  }
  return {
    mapName: map?.name ?? b.mapId,
    regionName: region ? regionName(c, region) : null,
    kind: b.kind,
    why: winWhy(b.result, boss),
    glassBefore: Math.min(b.glass, run.glass),
    glassAfter: run.glass,
    glassMax: run.glassMax,
    mended: Math.max(0, run.glass - b.glass),
    clean: b.stats.housesHit === 0,
    housesHit: b.stats.housesHit,
    houses,
    housesSaved,
    kills: b.stats.kills,
    core: boss,
    cores: run.cores,
    page: pageRegion
      ? {
          region: pageRegion,
          number: run.pages.indexOf(pageRegion) + 1,
          of: Math.max(pagesTotal, run.pages.length),
          // The guild's records go by how many bosses are down, not by region (content text).
          page:
            (c.text.records?.length
              ? recordPage(c.text, run.pages.indexOf(pageRegion) + 1)
              : null) ?? storyPage(regionName(c, pageRegion)),
        }
      : null,
    next,
    go,
  };
}

/**
 * feel27 (the road ahead): after a won battle, the region as a row of stops, the boss last, so
 * the reward screen shows what the next tap leads to.
 *   stops   one per battle of the region: 'done' (won before, with its stars), 'won' (just now),
 *           'next', 'ahead'; the last stop is the boss
 *   toBoss  battles still to win before the boss (0: the boss is next)
 *   joins   the hero who joins for the next battle (the first run's short party), or null
 * Null off a region, and after the boss (the region is done; the page and the pick follow).
 */
export interface RoadStop {
  state: 'done' | 'won' | 'next' | 'ahead';
  boss: boolean;
  /** Stars the run earned there (done and won stops), else 0. */
  stars: number;
}

export interface RoadView {
  stops: RoadStop[];
  toBoss: number;
  joins: WrightId | null;
}

export function roadOf(
  c: ContentPack,
  g: GameState,
  stars: readonly (number | null | undefined)[] = [],
): RoadView | null {
  const run = g.run;
  if (!run?.region || run.stage !== 'reward') return null;
  const battles = c.regions[run.region]?.battles;
  if (!battles || run.battleIndex >= battles || g.battle?.kind === 'boss') return null;
  const at = run.battleIndex;
  const stops: RoadStop[] = [];
  for (let i = 0; i <= battles; i++) {
    stops.push({
      state: i < at ? 'done' : i === at ? 'won' : i === at + 1 ? 'next' : 'ahead',
      boss: i === battles,
      stars: i <= at ? (stars[i] ?? 0) : 0,
    });
  }
  const have = run.party;
  const joins =
    Array.isArray(have) && have.length < WRIGHT_IDS.length
      ? (WRIGHT_IDS.find((id) => !have.includes(id)) ?? null)
      : null;
  return { stops, toBoss: battles - (at + 1), joins };
}

// ---------------------------------------------------------------------------------------------
// upgrade: spend a charge core
// ---------------------------------------------------------------------------------------------

export interface UpgradeView {
  id: UpgradeId;
  wright: WrightId;
  name: string;
  text: string;
  owned: boolean;
  /** Can be taken now (a legal pickUpgrade). */
  open: boolean;
}

export interface CoreChoices {
  /**
   * The upgrades on offer now (refine3 #9: the rules offer three), in squad order (Wren, Osric,
   * Hesper). Owned and unoffered upgrades are not listed.
   */
  upgrades: UpgradeView[];
  /** "Mend the glass" with a core (D-020), when the rules offer it. */
  mend: { action: Action; marks: number } | null;
  /** The +2 hearts card shows even at full hearts, greyed out (refine3 #9). */
  heartsFull: boolean;
  /** Keep the core for later. */
  skip: Action | null;
  /** Legal actions this screen has no bespoke card for (a newer rules build). */
  other: Action[];
}

/** Marks a core mends (D-020, R-14.3a), as the rules define it. */
export const MEND_MARKS = MEND_CORE;

export function coreChoicesOf(
  c: ContentPack,
  run: RunState,
  legal: readonly Action[],
): CoreChoices {
  const open = new Set<string>();
  let mend: Action | null = null;
  let skip: Action | null = null;
  const other: Action[] = [];
  for (const a of legal) {
    if (a.type === 'mendGlass') mend = a;
    else if (a.type === 'pickUpgrade') open.add(a.upgrade);
    else if (a.type === 'skipUpgrade') skip = a;
    else other.push(a);
  }
  const ids = Object.keys(c.upgrades) as UpgradeId[];
  const upgrades = ids
    .filter((id) => open.has(id))
    .map((id): UpgradeView => {
      const u = c.upgrades[id];
      return {
        id,
        wright: u.wright,
        name: u.name,
        text: u.text,
        owned: run.upgrades.includes(id),
        open: open.has(id),
      };
    })
    .sort((a, b) => WRIGHTS.indexOf(a.wright) - WRIGHTS.indexOf(b.wright));
  return {
    upgrades,
    mend: mend ? { action: mend, marks: MEND_MARKS } : null,
    heartsFull: run.glass >= run.glassMax,
    skip,
    other,
  };
}

// ---------------------------------------------------------------------------------------------
// won / lost
// ---------------------------------------------------------------------------------------------

export interface TotalRow {
  key: keyof BattleStats | 'battlesWon' | 'glass';
  label: string;
  value: string;
}

export function totalsOf(run: RunState): TotalRow[] {
  const tot = run.totals;
  // words5 (refine2): every house hit costs one heart, so the run counts "Hearts lost", the
  // battle result's word; hero damage shows only when there was some.
  const rows: TotalRow[] = [
    { key: 'battlesWon', label: t('runView.totals.battlesWon'), value: String(tot.battlesWon) },
    { key: 'kills', label: t('runView.totals.kills'), value: String(tot.kills) },
    // screens5 (uxa11y #19): over a whole run hearts heal, so "Hearts lost 10" beside "10 / 10"
    // read as a contradiction. The run counts what happened: houses hit.
    { key: 'housesHit', label: t('runView.totals.housesHit'), value: String(tot.housesHit) },
    { key: 'glass', label: t('runView.totals.glass'), value: `${run.glass} / ${run.glassMax}` },
  ];
  if (tot.wrightDamage > 0)
    rows.push({
      key: 'wrightDamage',
      label: t('runView.totals.wrightDamage'),
      value: String(tot.wrightDamage),
    });
  rows.push({
    key: 'wrightsDown',
    label: t('runView.totals.wrightsDown'),
    value: String(tot.wrightsDown),
  });
  return rows;
}

/** Why a run was lost, as the rules recorded it on the last battle. */
export function lostReason(g: GameState): 'glassEmpty' | 'wrightsDown' | null {
  const r = g.battle?.result;
  return r && r.outcome === 'lost' ? r.reason : null;
}

/** Which screen a state shows. Unknown stages from a newer rules build fall back to 'battle'. */
export function screenOf(g: GameState): Screen {
  const stage = g.run?.stage;
  switch (stage) {
    case 'chooseRegion':
    case 'reward':
    case 'upgrade':
    case 'won':
    case 'lost':
      return stage;
    default:
      return 'battle';
  }
}

/** A legal action's words, for one this screen has no bespoke card for. */
export function actionWords(a: Action): string {
  const t = (a as { type: string }).type;
  const words = t.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * fix29b (panel23e-a FRICTION-1: "8/15 to unlock Dusk" over a meter of 2 lit pips in 9): the
 * reward's unlock line counts what its pips count. With a meter, the stars since the last unlock
 * reached out of the stars between it and the next ("★ 2/9 to unlock Dusk"); without one (no
 * pips, or too many to draw), the record's total against the threshold, as before.
 */
export function unlockWords(next: {
  got: number;
  need: number;
  name: string;
  pips?: number;
  lit?: number;
}): string {
  const meter = !!next.pips && next.pips <= UNLOCK_PIPS_MAX;
  return t('flow.reward.unlockNext', {
    got: meter ? (next.lit ?? 0) : next.got,
    need: meter ? next.pips! : next.need,
    name: next.name,
  });
}

/** feel27: the most unlock pips the reward draws; a longer stretch shows the line alone. */
export const UNLOCK_PIPS_MAX = 14;
