/**
 * The few words between battles beyond a region's intro: each region's boss and where it sits on
 * the valley map. Both come from content only (`text.regions[id].boss` and `.at` in
 * src/content/data/text.json). Region intros, the guild's record pages, the epilogue and the
 * run-end lines come from content text too.
 *
 * A region content gives no `boss` and `at` still works: it is spread along the valley, with no
 * boss line, and a record page content lacks falls back to a plain one.
 */
import { type ContentText, loadContent } from '../../content';
import { t } from '../../content/copy';
import type { RegionId } from '../../rules/types';

export interface RegionCopy {
  /** Who waits at the end of it. */
  boss: string;
  /** Where it sits on the valley map, in the map's 100×64 box (its label's anchor). */
  at: { x: number; y: number };
}

/** Each region's boss and map position, from content's words (a region missing either is left out). */
export function regionCopyFrom(text: Pick<ContentText, 'regions'>): Record<string, RegionCopy> {
  const out: Record<string, RegionCopy> = {};
  for (const [id, t] of Object.entries(text.regions ?? {})) {
    if (t?.boss && t.at) out[id] = { boss: t.boss, at: { x: t.at.x, y: t.at.y } };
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
    title: t('runView.page.title', { region: regionName }),
    body: [t('runView.page.body')],
    hand: t('runView.page.hand'),
  };
}
