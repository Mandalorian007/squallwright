import { describe, expect, it } from 'vitest';
import { hubOrigin, PAGES_URL, parseArgs, placeOf, versionIs } from './smoke-live.mjs';

describe('smoke-live', () => {
  it('defaults to the Pages URL and normalises a given one to a base path', () => {
    expect(parseArgs([]).url).toBe(PAGES_URL);
    expect(parseArgs([]).headless).toBe(false);
    const o = parseArgs(['http://127.0.0.1:4173/squallwright?x=1#y', '--headless']);
    expect(o.url).toBe('http://127.0.0.1:4173/squallwright/');
    expect(o.headless).toBe(true);
    expect(parseArgs(['--expect', 'abc1234']).expect).toBe('abc1234');
    expect(() => parseArgs(['--nope'])).toThrow();
  });

  it('sorts requests into the base path, outside it, off the origin, or local', () => {
    const base = PAGES_URL;
    expect(placeOf(`${base}assets/a.js`, base)).toBe('base');
    expect(placeOf('https://mandalorian007.github.io/other/a.js', base)).toBe('outside-base');
    expect(placeOf('https://mandalorian007.github.io/sw.js', base)).toBe('outside-base');
    expect(placeOf('https://fonts.example.com/a.woff2', base)).toBe('foreign');
    expect(placeOf('data:image/png;base64,AA', base)).toBe('local');
  });

  it('matches the deployed version to a commit', () => {
    expect(versionIs('0.0.1+9bec7a2', '9bec7a2')).toBe(true);
    expect(versionIs('0.0.1+9bec7a2', '9bec7a2f00d1e5')).toBe(true);
    expect(versionIs('0.0.1+9bec7a2', '83627e6')).toBe(false);
    expect(versionIs('0.0.1+dev', '9bec7a2')).toBe(false);
    expect(versionIs(null, '9bec7a2')).toBe(false);
  });
});

describe('the Stormwatch hub origin', () => {
  const base = 'https://mandalorian007.github.io/squallwright/';
  it('reads the committed hub origin, or null while it is off', () => {
    expect(hubOrigin()).toBe('https://opulent-cat-636.convex.site');
    expect(hubOrigin('export const STORMWATCH_HUB_URL: string | null = null;')).toBeNull();
    expect(
      hubOrigin("export const STORMWATCH_HUB_URL: string | null = 'https://h.example/x';"),
    ).toBe('https://h.example');
  });
  it('places exactly the hub origin as the hub, and anything else off-site as foreign', () => {
    const hub = 'https://opulent-cat-636.convex.site';
    expect(placeOf(`${hub}/v1/events`, base, hub)).toBe('hub');
    expect(placeOf(`${hub}/v1/events`, base)).toBe('foreign');
    expect(placeOf('https://evil.convex.site/v1/events', base, hub)).toBe('foreign');
  });
});
