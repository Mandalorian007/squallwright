/**
 * The few words between battles that content does not carry: each region's boss (design.md
 * "Regions") and where it sits on the valley map. Region intros, the guild's record pages, the
 * epilogue and the run-end lines come from content text (src/content/data/text.json).
 *
 * A region this file does not know still works: it is spread along the valley, with no boss line,
 * and a record page content lacks falls back to a plain one.
 */
import type { RegionId } from '../../rules/types';

export interface RegionCopy {
  /** Who waits at the end of it. */
  boss: string;
  /** Where it sits on the valley map, in the map's 100×64 box (its label's anchor). */
  at: { x: number; y: number };
}

export const REGION_COPY: Readonly<Record<string, RegionCopy>> = {
  reedwater: {
    boss: 'The Dredger',
    at: { x: 22, y: 22 },
  },
  'gale-cliffs': {
    boss: 'The Anchor',
    at: { x: 54, y: 12 },
  },
  'rime-fens': {
    boss: 'The Choir',
    at: { x: 80, y: 26 },
  },
  'drowned-bay': {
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

/** A plain page, for when content has no record page to give. */
export function storyPage(regionName: string): StoryPage {
  return {
    title: `Records from ${regionName}`,
    body: ['A water-stained page from the guild’s records. Most of the ink has run.'],
    hand: 'Guild records',
  };
}
