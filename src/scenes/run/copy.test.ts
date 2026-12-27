import { describe, expect, test } from 'vitest';
import { loadContent } from '../../content';
import { REGION_COPY, regionAt, regionCopyFrom } from './copy';

describe('region copy (content is the only source)', () => {
  test('every region with a boss line in text.json names its own boss', () => {
    const { regions } = loadContent().text;
    for (const [id, t] of Object.entries(regions)) {
      if (t.boss) expect(REGION_COPY[id]?.boss).toBe(t.boss);
    }
    // literal: pins text.json's own boss lines to the boss names in units.json (fails scrambled by design)
    expect(REGION_COPY.reedwater?.boss).toContain('Dredger');
    expect(REGION_COPY['gale-cliffs']?.boss).toContain('Anchor');
    expect(REGION_COPY['rime-fens']?.boss).toContain('Choir');
  });

  test('a region without content words is left out and spread along the valley', () => {
    expect(regionCopyFrom({ regions: {} })).toEqual({});
    const at = regionAt('nowhere' as never, 2);
    expect(at.x).toBeGreaterThan(0);
    expect(at.y).toBeGreaterThan(0);
  });
});
