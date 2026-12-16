/**
 * The few words between battles beyond a region's intro: each region's boss and where it sits on
 * the valley map. Both come from content (`text.regions[id].boss` and `.at` in
 * src/content/data/text.json); the values below are only a fallback for a region content leaves
 * them out of. Region intros, the guild's record pages, the epilogue and the run-end lines come
 * from content text too.
 *
 * A region neither knows still works: it is spread along the valley, with no boss line, and a
 * record page content lacks falls back to a plain one.
 */
import { type ContentText, loadContent } from '../../content';
import type { RegionId } from '../../rules/types';

export interface RegionCopy {
  /** Who waits at the end of it. */
  boss: string;
  /** Where it sits on the valley map, in the map's 100×64 box (its label's anchor). */
  at: { x: number; y: number };
}

/** Used only where content has no `boss` or `at` for a region. */
const FALLBACK: Readonly<Record<string, RegionCopy>> = {
  reedwater: { boss: 'The Maelstrom at the mill dam', at: { x: 22, y: 22 } },
  'gale-cliffs': { boss: 'The Maelstrom in the blowhole', at: { x: 54, y: 12 } },
  'rime-fens': { boss: 'The Maelstrom in the still pool', at: { x: 80, y: 26 } },
  'drowned-bay': { boss: 'The Maelstrom and the Engine', at: { x: 50, y: 50 } },
};

/** Each region's boss and map position: content's words first, then the fallback. */
export function regionCopyFrom(text: Pick<ContentText, 'regions'>): Record<string, RegionCopy> {
  const out: Record<string, RegionCopy> = {};
  for (const id of new Set([...Object.keys(FALLBACK), ...Object.keys(text.regions ?? {})])) {
    const t = text.regions?.[id];
    const f = FALLBACK[id];
    const boss = t?.boss ?? f?.boss;
    const at = t?.at ?? f?.at;
    if (boss && at) out[id] = { boss, at: { x: at.x, y: at.y } };
  }
  return out;
}

export const REGION_COPY: Readonly<Record<string, RegionCopy>> = regionCopyFrom(loadContent().text);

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
