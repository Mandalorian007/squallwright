import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { renameHero } from './rename-hero.mjs';

let dir = '';
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

function pack(): string {
  dir = mkdtempSync(join(tmpdir(), 'rename-hero-'));
  mkdirSync(join(dir, 'maps', 'reedwater'), { recursive: true });
  const units = {
    osric: { id: 'osric', name: 'Osric', side: 'wright' },
    beetle: { side: 'drowned' },
  };
  writeFileSync(join(dir, 'units.json'), JSON.stringify(units));
  writeFileSync(join(dir, 'story.json'), '{"a":"Osric\'s Gust. Osricson stays. osric is an id."}');
  writeFileSync(join(dir, 'maps', 'reedwater', 'm.json'), '{"blurb":"Send Osric."}');
  return dir;
}

describe('rename-hero', () => {
  it('rewrites the whole name in every word file, and never the id or a longer word', () => {
    const d = pack();
    const { old, changed } = renameHero('osric', 'Oren', { dataDir: d });
    expect(old).toBe('Osric');
    expect(changed.map((c: { n: number }) => c.n).reduce((a: number, b: number) => a + b)).toBe(3);
    expect(readFileSync(join(d, 'story.json'), 'utf8')).toBe(
      '{"a":"Oren\'s Gust. Osricson stays. osric is an id."}',
    );
    expect(readFileSync(join(d, 'maps', 'reedwater', 'm.json'), 'utf8')).toContain('Send Oren.');
    expect(JSON.parse(readFileSync(join(d, 'units.json'), 'utf8')).osric).toMatchObject({
      id: 'osric',
      name: 'Oren',
    });
  });
  it('writes nothing on a dry run, and refuses a non-hero or a bad name', () => {
    const d = pack();
    expect(renameHero('osric', 'Oren', { dataDir: d, dry: true }).changed).toHaveLength(3);
    expect(readFileSync(join(d, 'story.json'), 'utf8')).toContain("Osric's");
    expect(() => renameHero('beetle', 'Bob', { dataDir: d })).toThrow(/not a hero/);
    expect(() => renameHero('osric', 'oren', { dataDir: d })).toThrow(/capitalised/);
  });
});
