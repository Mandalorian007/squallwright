// kit11 (docs/design/kit11.md): the reworked Osric and Hesper. Switched on: data/abilities.json and
// data/upgrades.json now hold these values, so `withKit11` is a no-op on the shipped pack. It stays
// as the record of what kit11 changed and for `scripts/kit-stats.ts --kit11` on other packs.

import type { ContentPack } from './types';

/** The ability fields kit11 changes. */
export const KIT11_ABILITIES = {
  gust: {
    style: 'hurl',
    minRange: 1,
    maxRange: 3,
    damage: 3,
    size: 1,
    text: 'Blow the first unit 1 to 3 tiles ahead away until it slams into something. The slam hits both for 3. A hero is only nudged 1 tile.',
    action: 'Hurl until it slams',
    effect: 'Hurls the first unit ahead until it slams into something; the slam hits both for 3.',
  },
  rime: {
    style: 'lance',
    minRange: 1,
    maxRange: 4,
    damage: 3,
    size: 4,
    text: 'A frost lance at the first Drowned up to 4 tiles ahead: it freezes and shatters for 5. Drowned behind it on the line freeze.',
    action: 'Shatter in a straight line',
    effect: 'Shatters the first Drowned up to 4 ahead for 5 and freezes the Drowned behind it.',
  },
} as const;

/** The upgrade copy kit11 changes (Crosswind, Arc and Long reach keep theirs). */
export const KIT11_UPGRADES = {
  headwind: {
    text: "Gust's slam hits 4 instead of 3.",
    effect: "Osric's Gust slams for 4 instead of 3.",
  },
  // skip12: Splinter fires on every lance (R-4.4k step 2), so its words say so.
  splinter: {
    text: "Every shatter, Rime's lance too, hits each Drowned next to it for 1.",
    effect: 'Each shatter, every lance too, hits the Drowned next to it for 1.',
  },
  glacier: {
    text: "Drowned behind Rime's target take 1 before they freeze.",
    effect: "Hesper's Rime hits the Drowned behind its target for 1.",
  },
} as const;

/** A copy of `pack` with kit11 applied. */
export function withKit11(pack: ContentPack): ContentPack {
  const abilities = { ...pack.abilities };
  for (const [id, over] of Object.entries(KIT11_ABILITIES)) {
    abilities[id as keyof typeof abilities] = {
      ...abilities[id as keyof typeof abilities],
      ...over,
    };
  }
  const upgrades = { ...pack.upgrades };
  for (const [id, over] of Object.entries(KIT11_UPGRADES)) {
    upgrades[id as keyof typeof upgrades] = { ...upgrades[id as keyof typeof upgrades], ...over };
  }
  return { ...pack, abilities, upgrades };
}
