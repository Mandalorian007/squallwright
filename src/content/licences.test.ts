import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain .mjs script without types
import { collectLicences } from '../../scripts/licences.mjs';
import licences from './licences.json';

describe('bundled licences (settings20)', () => {
  it('match package.json dependencies and node_modules (run node scripts/licences.mjs)', () => {
    expect(licences).toEqual(collectLicences());
  });

  it('name a licence and carry its full text for every package', () => {
    expect(licences.length).toBeGreaterThan(0);
    for (const l of licences) {
      expect(l.license).not.toBe('UNKNOWN');
      expect(l.text.length).toBeGreaterThan(200);
      expect(l.copyright.length).toBeGreaterThan(0);
    }
  });
});
