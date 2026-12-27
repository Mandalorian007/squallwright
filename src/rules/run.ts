// The run (R-14): regions, maps and seeds by name, rewards, charge cores and upgrades.

import { newBattle } from './battle';
import { difficultyApplies, isDifficulty, runDifficulty } from './difficulty';
import { createRng, shuffle } from './rng';
import { cloneGame, illegal, WRIGHT_IDS } from './state';
import type {
  Action,
  BattleState,
  Content,
  GameEvent,
  GameState,
  MapId,
  RegionDef,
  RegionId,
  RunState,
  UpgradeId,
} from './types';

/** Hearts a run starts with and can hold (D-032). The code says glass; the words say hearts. */
export const GLASS_MAX = 10;

/** Stars for a won battle (D-032): no house hit 3, one house hit 2, otherwise 1. */
export function starsFor(housesHit: number): 1 | 2 | 3 {
  return housesHit <= 0 ? 3 : housesHit === 1 ? 2 : 1;
}

/** The maps of a region (R-14.5): its pool shuffled by name, the first `battles`, then the boss. */
export function regionMaps(seed: string, region: RegionDef): MapId[] {
  const pool = shuffle(createRng(`${seed}/maps/${region.id}`), region.mapPool.slice());
  return [...pool.slice(0, region.battles), region.bossMap];
}

/** `newRun` (C2): stage chooseRegion, a full glass, maps for every region already chosen. */
export function newRun(
  c: Content,
  opts: {
    seed: string;
    mode: 'standard' | 'daily';
    date: string | null;
    difficulty?: RunState['difficulty'];
    extras?: readonly UpgradeId[];
  },
): GameState {
  const maps: Record<RegionId, MapId[]> = {};
  for (const r of Object.values(c.regions)) maps[r.id] = regionMaps(opts.seed, r);
  const run: RunState = {
    seed: opts.seed,
    mode: opts.mode,
    date: opts.date,
    glass: GLASS_MAX,
    glassMax: GLASS_MAX,
    stage: 'chooseRegion',
    regionsDone: [],
    region: null,
    battleIndex: 0,
    regionMaps: maps,
    upgrades: [],
    cores: 0,
    pages: [],
    totals: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0, battlesWon: 0 },
  };
  // difficulty20: Squall is the absent default, so a Squall run's save is what it always was.
  if (opts.mode === 'standard' && isDifficulty(opts.difficulty) && opts.difficulty !== 'squall')
    run.difficulty = opts.difficulty;
  // unlocks21: unlocked extra upgrades join a standard run's pool; absent when there are none,
  // so such a run (and every daily) offers exactly what it did before.
  if (opts.mode === 'standard' && opts.extras) {
    const extras = opts.extras.filter((u) => c.upgrades[u]?.extra === true);
    if (extras.length > 0) run.extras = [...new Set(extras)].sort();
  }
  return { version: 1, run, battle: null };
}

/** Regions open to choose now (content order): the free ones not done, then the last one. */
export function openRegions(c: Content, run: RunState): RegionId[] {
  const all = Object.values(c.regions);
  const free = all.filter((r) => r.order === 'free' && !run.regionsDone.includes(r.id));
  if (free.length > 0) return free.map((r) => r.id);
  return all.filter((r) => r.order === 'last' && !run.regionsDone.includes(r.id)).map((r) => r.id);
}

/**
 * unlocks21: the run's upgrade pool, in id order: every upgrade but the extras, plus the extras
 * this run unlocked (`run.extras`). With none unlocked it is the six it always was, so seeded
 * offers stay as they were.
 */
export function upgradePool(c: Content, run: RunState): UpgradeId[] {
  return (Object.keys(c.upgrades) as UpgradeId[])
    .filter((u) => !c.upgrades[u]?.extra || (run.extras?.includes(u) ?? false))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Upgrades in the pool not yet owned, in id order. */
export function openUpgrades(c: Content, run: RunState): UpgradeId[] {
  return upgradePool(c, run).filter((u) => !run.upgrades.includes(u));
}

/** Upgrades the core screen offers at once (refine3 #9): three cards, plus +2 hearts. */
export const UPGRADE_OFFER = 3;

/**
 * The upgrades offered now (refine3 #9): every upgrade shuffled by the run's seed and the number
 * of bosses beaten, the owned ones dropped, one per hero first (screens5), the first
 * UPGRADE_OFFER kept, in id order. Pure: the
 * same run always gets the same offer. Taking one (with a second core) moves the next in line up.
 */
export function offeredUpgrades(c: Content, run: RunState): UpgradeId[] {
  const all = upgradePool(c, run);
  const order = shuffle(createRng(`${run.seed}/offer/${run.regionsDone.length}`), all).filter(
    (u) => !run.upgrades.includes(u),
  );
  // screens5 (critic4 #6): spread the offer across the heroes. Each hero's first upgrade in the
  // shuffled order comes first; a hero repeats only when fewer heroes have one left.
  const seen = new Set<string>();
  const firsts: UpgradeId[] = [];
  const rest: UpgradeId[] = [];
  for (const u of order) {
    const w = c.upgrades[u]?.wright ?? u;
    if (seen.has(w)) rest.push(u);
    else {
      seen.add(w);
      firsts.push(u);
    }
  }
  return [...firsts, ...rest].slice(0, UPGRADE_OFFER).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function startRunBattle(c: Content, run: RunState): BattleState {
  const region = run.region ? c.regions[run.region] : undefined;
  if (!region) throw new RangeError(`no region ${run.region}`);
  const mapId = run.regionMaps[region.id]?.[run.battleIndex];
  const map = mapId ? c.maps[mapId] : undefined;
  if (!map) throw new RangeError(`region ${region.id}: no map at ${run.battleIndex}`);
  run.stage = 'battle';
  const level = difficultyApplies(run) ? runDifficulty(run) : 'squall';
  return newBattle(c, {
    map,
    seed: `${run.seed}/battle/${region.id}/${run.battleIndex}`,
    glass: run.glass,
    glassMax: run.glassMax,
    upgrades: run.upgrades.slice(),
    deck: map.deck ?? region.deck,
    enemyPool: map.enemyPool ?? region.enemyPool,
    ...(run.party ? { roster: run.party.slice() } : {}),
    ...(level !== 'squall' ? { difficulty: level } : {}),
  });
}

/**
 * roster16 (R-14.1a): the next hero joins a short party (the tutorial run: Wren, then Osric,
 * then Hesper). The full party stays listed for the rest of the region, so the story knows who
 * joined when; leaving the region drops the field (absent means all three).
 */
export function growParty(run: RunState): void {
  if (!Array.isArray(run.party)) return;
  const have = run.party;
  const next = WRIGHT_IDS.find((id) => !have.includes(id));
  run.party = WRIGHT_IDS.filter((id) => id === next || have.includes(id));
}

/** Hearts a won battle heals (R-14.2, D-032). */
export const MEND_WIN = 2;
/** Hearts a clean win (no house hit) heals. */
export const MEND_CLEAN = 3;
/** Marks "Mend the glass" mends when a charge core is spent on it (R-14.3a). */
export const MEND_CORE = 2;

/** Restore up to `marks` glass, never above the max; emits `glassRestored` if anything changed. */
function mend(run: RunState, marks: number, ev: GameEvent[]): void {
  if (run.glass >= run.glassMax || marks <= 0) return;
  const before = run.glass;
  run.glass = Math.min(run.glassMax, run.glass + marks);
  ev.push({ type: 'glassRestored', glassBefore: before, glassAfter: run.glass });
}

/** Is there anything to spend a core on: an open upgrade, or a glass that can be mended? */
function canSpendCore(c: Content, run: RunState): boolean {
  return run.cores > 0 && (openUpgrades(c, run).length > 0 || run.glass < run.glassMax);
}

/** After a battle action: fold a finished battle into the run (R-14.2-R-14.4). */
export function settleBattle(g: GameState, ev: GameEvent[]): void {
  const run = g.run;
  const b = g.battle;
  if (!run || !b || run.stage !== 'battle') return;
  if (b.phase !== 'won' && b.phase !== 'lost') return;
  run.glass = b.glass;
  const t = run.totals;
  t.kills += b.stats.kills;
  t.housesHit += b.stats.housesHit;
  t.wrightDamage += b.stats.wrightDamage;
  t.wrightsDown += b.stats.wrightsDown;
  if (b.phase === 'lost') {
    run.stage = 'lost';
    return;
  }
  t.battlesWon++;
  // Mending (R-14.2, D-020): a win restores 1 mark, a clean win (no house hit) 2.
  // bosses14: a region boss sunk always mends as a clean win does (its dive makes the fight
  // longer, and the region is safe now), so a long boss fight never starves the next region.
  mend(run, b.stats.housesHit === 0 || b.kind === 'boss' ? MEND_CLEAN : MEND_WIN, ev);
  if (b.kind !== 'battle') {
    run.cores++;
    ev.push({ type: 'coreGained', cores: run.cores });
    if (run.region) {
      run.pages.push(run.region);
      run.regionsDone.push(run.region);
    }
  }
  run.stage = b.kind === 'final' ? 'won' : 'reward';
}

function toChooseRegion(g: GameState): void {
  const run = g.run!;
  run.stage = 'chooseRegion';
  run.region = null;
  run.battleIndex = 0;
  g.battle = null;
  // roster16: a region done means the party is whole, whatever a migrated save says.
  delete run.party;
}

/** Apply a run action (chooseRegion, startBattle, continue, pickUpgrade, mendGlass, skipUpgrade). */
export function applyRunAction(
  c: Content,
  input: GameState,
  action: Action,
): { state: GameState; events: GameEvent[] } {
  if (!input.run) throw illegal(action, 'no run');
  const g = cloneGame(input);
  const run = g.run!;
  const ev: GameEvent[] = [];
  switch (action.type) {
    case 'chooseRegion': {
      if (run.stage !== 'chooseRegion') throw illegal(action, 'not choosing a region');
      if (!openRegions(c, run).includes(action.region)) throw illegal(action, 'region not open');
      run.region = action.region;
      run.battleIndex = 0;
      g.battle = startRunBattle(c, run);
      break;
    }
    case 'continue': {
      if (run.stage !== 'reward') throw illegal(action, 'nothing to continue');
      const region = run.region ? c.regions[run.region] : undefined;
      if (!region) throw illegal(action, 'no region');
      if (run.battleIndex < region.battles) {
        run.battleIndex++;
        growParty(run);
        g.battle = startRunBattle(c, run);
      } else if (canSpendCore(c, run)) {
        run.stage = 'upgrade';
        g.battle = null;
      } else {
        toChooseRegion(g);
      }
      break;
    }
    case 'pickUpgrade': {
      if (run.stage !== 'upgrade' || run.cores <= 0) throw illegal(action, 'no core to spend');
      if (!offeredUpgrades(c, run).includes(action.upgrade)) throw illegal(action, 'not on offer');
      run.upgrades.push(action.upgrade);
      run.cores--;
      ev.push({ type: 'upgradePicked', upgrade: action.upgrade });
      if (!canSpendCore(c, run)) toChooseRegion(g);
      break;
    }
    case 'mendGlass': {
      if (run.stage !== 'upgrade' || run.cores <= 0) throw illegal(action, 'no core to spend');
      if (run.glass >= run.glassMax) throw illegal(action, 'the glass is full');
      run.cores--;
      mend(run, MEND_CORE, ev);
      if (!canSpendCore(c, run)) toChooseRegion(g);
      break;
    }
    case 'skipUpgrade': {
      if (run.stage !== 'upgrade') throw illegal(action, 'not choosing an upgrade');
      toChooseRegion(g);
      break;
    }
    default:
      // startBattle is never legal: chooseRegion and continue start battles directly.
      throw illegal(action, 'not a legal run action now');
  }
  return { state: g, events: ev };
}

/** Run actions legal now, canonical order (R-13.4). */
export function legalRunActions(c: Content, run: RunState): Action[] {
  const out: Action[] = [];
  if (run.stage === 'chooseRegion') {
    for (const r of openRegions(c, run)) out.push({ type: 'chooseRegion', region: r });
  } else if (run.stage === 'reward') {
    out.push({ type: 'continue' });
  } else if (run.stage === 'upgrade' && run.cores > 0) {
    for (const u of offeredUpgrades(c, run)) out.push({ type: 'pickUpgrade', upgrade: u });
    if (run.glass < run.glassMax) out.push({ type: 'mendGlass' });
    out.push({ type: 'skipUpgrade' });
  }
  return out;
}
