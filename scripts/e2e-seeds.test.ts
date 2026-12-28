/**
 * flake30: every `seed=` an e2e spec passes is a whole number (or a `${…}` that makes one).
 * The dev route drops any other (`?seed=hero30` → null, src/game/routes.ts), and the battle then
 * draws a `run-<time>` seed: a different board each run, so a spec that looks fixed is random.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(import.meta.dirname, '..', 'tests', 'e2e');
/** `seed=` then anything but digits, a template hole, or the end of the value (empty is allowed). */
const BAD = /[?&]seed=(?![0-9]|\$\{|[&'"`\s]|$)([^&'"`\s]*)/gm;

describe('e2e seeds', () => {
  it('are whole numbers, never words the dev route drops', () => {
    const bad: string[] = [];
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.ts'))) {
      const lines = readFileSync(join(DIR, f), 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const m of line.matchAll(BAD)) bad.push(`${f}:${i + 1} seed=${m[1]}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('catches a word seed', () => {
    expect('?scene=battle&seed=hero30&lang=es'.match(BAD)).not.toBeNull();
    expect('?scene=battle&seed=2&lang=es'.match(BAD)).toBeNull();
    expect(`&seed=\${SEED}`.match(BAD)).toBeNull();
    expect('?seed=&x'.match(BAD)).toBeNull();
  });
});
