/**
 * Levers for the `?scene=run` gallery and the unit tests (never imported by the game itself).
 *
 * - `runContent()`: the real content pack, plus stand-in regions for any of the run's four that
 *   content doesn't have yet (Gale Cliffs, Rime Fens, the Drowned Bay), built from the Reedwater
 *   maps, so a whole run (3 regions, a boss each, then the Bay) can be walked on the real rules
 *   today. A region content does have is never replaced.
 * - `finishBattle(controller, how)`: end the current battle through the real rules, by clearing
 *   the board and ending the turn (a win) or by emptying the glass on a house (a loss). The
 *   run then settles exactly as it would after a real battle.
 */
import { type ContentPack, loadContent, type MapEntry } from '../../content';
import type { Controller } from '../../game/controller';
import type {
  Action,
  AlmanacCard,
  GameEvent,
  GameState,
  RegionDef,
  WeatherKind,
} from '../../rules/types';

type Deck = { kind: WeatherKind; count: number }[];

const STAND_INS: { id: string; name: string; deck: Deck }[] = [
  {
    id: 'gale-cliffs',
    name: 'The Gale Cliffs',
    deck: [
      { kind: 'gust', count: 5 },
      { kind: 'rain', count: 2 },
      { kind: 'squall', count: 2 },
      { kind: 'calm', count: 2 },
    ],
  },
  {
    id: 'rime-fens',
    name: 'The Rime Fens',
    deck: [
      { kind: 'frost', count: 5 },
      { kind: 'rain', count: 3 },
      { kind: 'fog', count: 2 },
      { kind: 'calm', count: 1 },
    ],
  },
];

/** The content pack with stand-in regions filling the run out to D-013's shape. */
export function runContent(base: ContentPack = loadContent()): ContentPack {
  const regions: Record<string, RegionDef> = { ...base.regions };
  const maps: Record<string, MapEntry> = { ...base.maps };
  const free = Object.values(regions).find((r) => r.order === 'free');
  if (!free) return base;
  const finalMap = Object.values(maps).find((m) => m.kind === 'final');
  /** A boss-kind copy of the final map, for a free region whose boss is the stand-in final. */
  const bossCopy = (region: string): string => {
    const id = `${region}-standin-boss`;
    if (finalMap && !maps[id]) {
      maps[id] = { ...finalMap, id, region, kind: 'boss', name: `${finalMap.name} (stand-in)` };
    }
    return id;
  };
  for (const s of STAND_INS) {
    if (regions[s.id]) continue;
    regions[s.id] = {
      ...free,
      id: s.id,
      name: s.name,
      order: 'free',
      deck: s.deck,
      bossMap: bossCopy(s.id),
    };
  }
  const hasLast = Object.values(regions).some((r) => r.order === 'last');
  if (!hasLast && finalMap) {
    regions['drowned-bay'] = {
      ...free,
      id: 'drowned-bay',
      name: 'The Drowned Bay',
      order: 'last',
      battles: 0,
      mapPool: [],
      bossMap: finalMap.id,
    };
    // A free region whose boss was the final (Reedwater's stand-in, D-015) gets a boss copy.
    for (const r of Object.values(regions)) {
      if (r.order === 'free' && maps[r.bossMap]?.kind === 'final') {
        regions[r.id] = { ...r, bossMap: bossCopy(r.id) };
      }
    }
  }
  // Region order: content's free regions, the stand-ins, then the last.
  const ordered: Record<string, RegionDef> = {};
  for (const r of Object.values(regions)) if (r.order === 'free') ordered[r.id] = r;
  for (const r of Object.values(regions)) if (r.order === 'last') ordered[r.id] = r;
  return { ...base, regions: ordered, maps };
}

const CALM: AlmanacCard = {
  kind: 'calm',
  wide: false,
  axis: null,
  bands: [],
  dir: null,
  marks: [],
  hide: 0,
};

/** Deploy the wrights on the first legal tiles and confirm, if the battle is still deploying. */
export function autoDeploy(ctl: Controller): void {
  for (let guard = 0; guard < 8 && ctl.state.battle?.phase === 'deploy'; guard++) {
    const legal = ctl.legal();
    const confirm = legal.find((a) => a.type === 'confirmDeploy');
    if (confirm) {
      ctl.dispatch(confirm);
      return;
    }
    const placed = new Set(ctl.state.battle.units.map((u) => u.id));
    const next = legal.find(
      (a): a is Extract<Action, { type: 'deploy' }> => a.type === 'deploy' && !placed.has(a.unit),
    );
    if (!next) return;
    ctl.dispatch(next);
  }
}

export type Finish =
  | {
      outcome: 'won';
      housesHit?: number;
      /** hearts18: heroes' health at the end (id → hp), as if the Drowned had hit them. */
      heroHp?: Readonly<Record<string, number>>;
    }
  | { outcome: 'lost'; reason?: 'glassEmpty' };

/**
 * End the current run battle through the real rules. A win clears the Drowned and the spawns,
 * sets the turn to the last (or, for a boss, leaves the board bossless) and ends the turn, so
 * `settleBattle` mends and pays out as it would. `housesHit` first takes that many marks off the
 * battle's glass as if those houses had been hit (never the last mark). A loss leaves one mark
 * and ends turns until a Drowned hits a house.
 */
export function finishBattle(ctl: Controller, how: Finish): GameEvent[] {
  autoDeploy(ctl);
  const g = structuredClone(ctl.state) as GameState;
  const b = g.battle;
  if (!g.run || !b || b.phase !== 'player') return [];
  if (how.outcome === 'won') {
    const hits = Math.max(0, Math.min(how.housesHit ?? 0, b.glass - 1));
    b.glass -= hits;
    b.stats.housesHit += hits;
    b.units = b.units.filter((u) => u.side === 'wright');
    for (const u of b.units) {
      const hp = how.heroHp?.[u.id];
      if (hp !== undefined) {
        b.stats.wrightDamage += Math.max(0, u.hp - hp);
        u.hp = hp;
      }
    }
    b.spawns = [];
    b.spawnSchedule = [0];
    b.almanac.current = CALM;
    if (b.turnLimit > 0) b.turn = b.turnLimit;
    ctl.reset(g);
    return ctl.dispatch({ type: 'endTurn' });
  }
  b.glass = 1;
  ctl.reset(g);
  const out: GameEvent[] = [];
  for (let guard = 0; guard < 40 && ctl.state.battle?.phase === 'player'; guard++) {
    out.push(...ctl.dispatch({ type: 'endTurn' }));
    if (ctl.state.battle?.phase === 'player' && ctl.state.battle.glass > 1) {
      const again = structuredClone(ctl.state) as GameState;
      again.battle!.glass = 1;
      ctl.reset(again);
    }
  }
  return out;
}
