// change27: the threat red was typed out in nine files, so "make danger a different red" meant
// nine edits and a missed one went unnoticed. THREAT_STD (cb.ts) is the one source: every other
// file reads THREAT_STD.mark / .stripe (CSS: `${THREAT_STD.mark}`). This fails on a copy.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { THREAT_STD } from './cb';

const src = join(__dirname, '..', '..');
const SOURCE = join(__dirname, 'cb.ts');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.ts$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : [];
  });
}

describe('the threat colours', () => {
  it('are written only in cb.ts (THREAT_STD); everything else reads them', () => {
    const hexes = [THREAT_STD.mark, THREAT_STD.stripe].map((h) => h.toLowerCase());
    const copies = files(src)
      .filter((p) => p !== SOURCE)
      .flatMap((p) =>
        readFileSync(p, 'utf8')
          .split('\n')
          .flatMap((line, i) =>
            hexes.some((h) => line.toLowerCase().includes(h))
              ? [`${relative(src, p)}:${i + 1}`]
              : [],
          ),
      );
    expect(copies, 'use THREAT_STD from src/game/a11y/cb.ts').toEqual([]);
  });
});
