/**
 * The hub's Squallwright reward rules, mirrored in the game (docs/hub.md, Rewards). The hub
 * decides for real; this mirror feeds two things that must agree with it:
 *   - the dev fake hub (./fake.ts), which grants what the hub would;
 *   - records21's local achievement list (game/records.ts), which works with the hub off.
 * Pure: no storage, no network, no flags. Safe in a production bundle (unlike ./fake.ts).
 *
 * A new hub achievement goes in `ACHIEVEMENTS` and `hubRewards` here, with its how-to line in
 * text.json `lifetime.achievements` (records.test.ts checks every id has one).
 */
import { FINAL_REGION, REGIONS, STORY_REGION_IDS } from '../content/registry';
import type { Grant } from './client';
import { REGION_BOSSES } from './payload';

export const OILSKIN: Grant = {
  kind: 'item',
  id: 'back.squallwright.oilskin',
  title: "Wright's Oilskin",
};
export const ALMANAC: Grant = {
  kind: 'item',
  id: 'off.squallwright.almanac',
  title: 'The Last Almanac',
};

export interface Achievement {
  readonly id: string;
  readonly title: string;
}

const regionAchievements = (): Achievement[] =>
  STORY_REGION_IDS.flatMap((id) => {
    const a = REGIONS[id].achievement;
    return a ? [{ id: a.id, title: a.title }] : [];
  });

/** Every hub achievement, in the hub manifest's order (the names are final). */
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first_win', title: 'Weather Written' },
  ...regionAchievements(),
  { id: 'every_lamp', title: 'Every Lamp Lit' },
  { id: 'daily', title: 'Weathered the Squall' },
  { id: 'engine', title: 'The Engine Broken' },
];

const ach = (id: string): Grant => ({
  kind: 'achievement',
  id,
  title: ACHIEVEMENTS.find((a) => a.id === id)?.title ?? id,
});

/** What one event earns under the hub's rules, before "once" is applied. */
export function hubRewards(type: string, p: Record<string, unknown>): Grant[] {
  const out: Grant[] = [];
  const n = (k: string) => (typeof p[k] === 'number' ? (p[k] as number) : -1);
  if (type === 'squallwright.battle_ended') {
    if (n('play_seconds') >= 45) out.push({ kind: 'xp', id: 'battle_xp', title: '5 XP' });
    if (p.won !== true) return out;
    out.push(ach('first_win'));
    const boss = typeof p.boss === 'string' ? p.boss : null;
    for (const id of STORY_REGION_IDS) {
      const a = REGIONS[id].achievement;
      if (a && boss === REGION_BOSSES[id]) out.push(ach(a.id));
    }
    const regionBoss = boss !== null && boss !== REGION_BOSSES[FINAL_REGION];
    if (regionBoss) out.push(OILSKIN);
    if (boss && n('houses_lost') === 0) out.push(ach('every_lamp'));
    if (p.daily === true) out.push(ach('daily'));
  } else if (type === 'squallwright.run_ended') {
    if (n('battles_won') >= 3) out.push({ kind: 'xp', id: 'run_xp', title: '25 XP' });
    if (p.won === true) out.push(ach('engine'), ALMANAC);
  }
  return out;
}

/** The achievement ids an event earns (items and XP left out). */
export function achievementsEarned(type: string, p: Record<string, unknown>): string[] {
  return hubRewards(type, p)
    .filter((g) => g.kind === 'achievement')
    .map((g) => g.id);
}
