// change27: a map is a JSON file under data/maps/<region>/ plus two lines in index.ts (an import
// and a `{ path, data }` entry in rawEnglish). A file with no entry never loads, and nothing said
// so. This test lists every map file and fails on one the pack does not carry.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rawContent } from './index';

const dir = join(__dirname, 'data', 'maps');
const files = readdirSync(dir).flatMap((region) =>
  readdirSync(join(dir, region))
    .filter((f) => f.endsWith('.json'))
    .map((f) => `${region}/${f}`),
);

describe('map files', () => {
  it('are all registered in src/content/index.ts', () => {
    const have = new Set(rawContent('en').maps.map((m) => m.path));
    const missing = files.filter((f) => !have.has(f));
    expect(
      missing,
      'import each in src/content/index.ts and add `{ path, data }` to rawEnglish().maps',
    ).toEqual([]);
  });
  it('sit in the folder of their own region, named by id', () => {
    const off = rawContent('en')
      .maps.map((m) => ({ path: m.path, d: m.data as { id: string; region: string } }))
      .filter(({ path, d }) => path !== `${d.region}/${d.id}.json`)
      .map(({ path, d }) => `${path} holds ${d.region}/${d.id}`);
    expect(off).toEqual([]);
  });
});
