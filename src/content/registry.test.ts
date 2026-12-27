// The identity registry agrees with the content pack and with the tables it feeds.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BANK } from '../audio/bank';
import { THEME_IDS } from '../audio/score';
import { ICON_NAMES } from '../ui/glyphs';
import { loadContent } from './index';
import {
  FINAL_REGION,
  FIRST_HERO,
  FIRST_REGION,
  HEROES,
  heroCss,
  heroOf,
  isHero,
  REGIONS,
  STORY_REGION_IDS,
  WEATHER,
  WEATHER_KINDS,
  WRIGHT_IDS,
} from './registry';

const content = loadContent();

describe('heroes', () => {
  it('lists every wright in units.json, and nothing else', () => {
    const wrights = Object.entries(content.units)
      .filter(([, u]) => u.side === 'wright')
      .map(([id]) => id);
    expect([...WRIGHT_IDS].sort()).toEqual(wrights.sort());
    expect(Object.keys(HEROES)).toEqual([...WRIGHT_IDS]);
  });

  it("matches each hero's name and first ability in the content", () => {
    for (const id of WRIGHT_IDS) {
      expect(HEROES[id].name, id).toBe(content.units[id]?.name);
      expect(HEROES[id].ability, id).toBe(content.units[id]?.abilities[0]);
      expect(heroOf(HEROES[id].ability)).toBe(id);
    }
  });

  it('gives each hero its own lesson, the first hero lesson 1', () => {
    expect(HEROES[FIRST_HERO].lesson).toBe(1);
    const lessons = WRIGHT_IDS.map((id) => HEROES[id].lesson);
    expect(new Set(lessons).size).toBe(lessons.length);
  });

  it('keeps the colours valid hex and apart', () => {
    for (const key of ['base', 'ui', 'pale'] as const) {
      const all = WRIGHT_IDS.map((id) => HEROES[id].color[key]);
      for (const c of all) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('isHero and heroCss', () => {
    expect(isHero('wren')).toBe(true);
    expect(isHero('beetle')).toBe(false);
    expect(isHero(undefined)).toBe(false);
    expect(heroCss('.x[data-w="$"]', 'c: var(--sc-$, $ui); d: $n;')).toBe(
      WRIGHT_IDS.map(
        (id, n) => `.x[data-w="${id}"] { c: var(--sc-${id}, ${HEROES[id].color.ui}); d: ${n}; }`,
      ).join('\n'),
    );
  });
});

describe('regions', () => {
  it('lists the content regions, in offer order, the finale last', () => {
    expect(Object.keys(content.regions)).toEqual([...STORY_REGION_IDS]);
    expect(Object.keys(REGIONS)).toEqual([...STORY_REGION_IDS]);
    expect(FIRST_REGION).toBe(STORY_REGION_IDS[0]);
    expect(FINAL_REGION).toBe(STORY_REGION_IDS[STORY_REGION_IDS.length - 1]);
    expect(REGIONS[FINAL_REGION].botOrder).toBeNull();
  });

  it('names real music themes', () => {
    for (const id of STORY_REGION_IDS) {
      expect(THEME_IDS, id).toContain(REGIONS[id].theme);
      expect(THEME_IDS, id).toContain(REGIONS[id].bossTheme);
    }
  });

  it("names the boss unit on each region's boss map", () => {
    for (const id of STORY_REGION_IDS) {
      const map = content.maps[content.regions[id]!.bossMap]!;
      const bosses = map.units.filter((u) => content.units[u.def]?.boss).map((u) => u.def);
      expect(bosses, id).toContain(REGIONS[id].hubBoss);
    }
  });
});

describe('weather', () => {
  it('covers every kind, with a real icon and sound, and the content name where it has one', () => {
    expect(Object.keys(WEATHER).sort()).toEqual([...WEATHER_KINDS].sort());
    // registry.ts hard-codes its labels, so they match the shipped file, read as is.
    const shipped = JSON.parse(
      readFileSync(new URL('./data/text.json', import.meta.url), 'utf8'),
    ) as { weather: Partial<Record<string, { name?: string }>> };
    for (const k of WEATHER_KINDS) {
      expect(ICON_NAMES, k).toContain(WEATHER[k].icon);
      expect(BANK[WEATHER[k].stinger], k).toBeTruthy();
      const named = shipped.weather[k]?.name;
      if (named) expect(WEATHER[k].label, k).toBe(named);
    }
  });
});
