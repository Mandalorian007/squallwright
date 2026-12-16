/**
 * The words between battles: each region's one-line blurb and boss, the guild record pages (one
 * per region boss, design.md "Story beats"), the epilogue and the run-end lines.
 *
 * Content has no region blurbs or story pages yet (see the Requests in
 * docs/workstreams/run-flow.md), so they live here, keyed by region id. A region this file does
 * not know still works: it shows its content name and no blurb, and it gets a plain page.
 */
import type { RegionId } from '../../rules/types';

export interface RegionCopy {
  /** One line: what the place is and what it does to a battle. */
  blurb: string;
  /** Who waits at the end of it. */
  boss: string;
  /** Where it sits on the valley map, in the map's 100×64 box (its label's anchor). */
  at: { x: number; y: number };
}

export const REGION_COPY: Readonly<Record<string, RegionCopy>> = {
  reedwater: {
    blurb: 'Rivers, reed beds and rain. The first towns to flood.',
    boss: 'The Dredger',
    at: { x: 22, y: 22 },
  },
  'gale-cliffs': {
    blurb: 'Chasms and wind on the old sea wall. Anything not braced moves.',
    boss: 'The Anchor',
    at: { x: 54, y: 12 },
  },
  'rime-fens': {
    blurb: 'Ice and frost where the Frostwarden kept her lanterns.',
    boss: 'The Choir',
    at: { x: 80, y: 26 },
  },
  'drowned-bay': {
    blurb: 'The Maelstrom turns here, and the Engine under it.',
    boss: 'The Maelstrom',
    at: { x: 50, y: 50 },
  },
};

/** Where a region the copy doesn't know goes on the map: spread along the valley. */
export function regionAt(id: RegionId, index: number): { x: number; y: number } {
  return REGION_COPY[id]?.at ?? { x: 18 + ((index * 27) % 66), y: 16 + ((index * 11) % 24) };
}

export interface StoryPage {
  title: string;
  /** Paragraphs. Short: a page takes a few seconds (D-014). */
  body: string[];
  /** Who wrote it, as a record would sign it. */
  hand: string;
}

/**
 * The guild's records, one page per region boss. Read in the order found, they show the guild
 * knew what the Engine was doing. Keyed by region; the page number is the order found.
 */
export const STORY_PAGES: Readonly<Record<string, StoryPage>> = {
  reedwater: {
    title: 'Survey of the Tidewall footings',
    body: [
      'Since the Engine was lit, the footings under the Reedwater sluices have settled by a hand’s width each season.',
      'The surveyor asks that the Engine be rested one month in twelve. The council has noted the request.',
    ],
    hand: 'Guild survey, year two of the Engine',
  },
  'gale-cliffs': {
    title: 'Minutes of the Wright Council',
    body: [
      'Cracks found in the sea wall below the cliffs, running from the Engine’s anchor stones.',
      'Resolved: the cracks are old. Resolved: the survey is not to be copied. Resolved: the Engine runs.',
    ],
    hand: 'Council minutes, year seven',
  },
  'rime-fens': {
    title: 'A letter, never sent',
    body: [
      'We wrote the storms away from the valley, and the sea came looking for where they went.',
      'If anyone reads this, the Engine is the crack. Breaking it is the only way to close the bay.',
    ],
    hand: 'Unsigned, in a Frostwarden’s hand',
  },
};

/** A page for a region this file doesn't know (new content before its words). */
export function storyPage(region: RegionId, regionName: string): StoryPage {
  return (
    STORY_PAGES[region] ?? {
      title: `Records from ${regionName}`,
      body: ['A water-stained page from the guild’s records. Most of the ink has run.'],
      hand: 'Guild records',
    }
  );
}

export const EPILOGUE: readonly string[] = [
  'The Engine is broken, and the bay is closing.',
  'No one will write weather again. The valley is rebuilding the Tidewall by hand, one stone at a time, and every window in the Lowmere is lit.',
];

export const LOST_LINE: Readonly<Record<string, string>> = {
  glassEmpty: 'The storm-glass ran dry, and the sea came over the wall.',
  wrightsDown: 'All three wrights are down. The Drowned have the valley.',
};
