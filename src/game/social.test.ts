import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GAME_URL, OG_IMAGE_FILE, OG_IMAGE_SIZE } from './manifest';

/** pwa20: the share card tags in index.html point at the committed card on the Pages sub-path. */
const html = readFileSync(fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8');
const card = fileURLToPath(new URL(`../../public/${OG_IMAGE_FILE}`, import.meta.url));

const meta = (key: string): string | undefined => {
  const re = new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`);
  return re.exec(html)?.[1];
};

describe('social metadata', () => {
  it('names the live game and its card with absolute URLs under the Pages base', () => {
    expect(GAME_URL).toMatch(/^https:\/\/[^/]+\.github\.io\/squallwright\/$/);
    expect(meta('og:url')).toBe(GAME_URL);
    expect(meta('og:image')).toBe(`${GAME_URL}${OG_IMAGE_FILE}`);
    expect(meta('twitter:image')).toBe(`${GAME_URL}${OG_IMAGE_FILE}`);
    expect(meta('twitter:card')).toBe('summary_large_image');
    expect(meta('og:title')).toBe('Squallwright');
    expect(meta('og:description')?.length).toBeGreaterThan(20);
    expect(meta('og:image:width')).toBe(String(OG_IMAGE_SIZE.width));
    expect(meta('og:image:height')).toBe(String(OG_IMAGE_SIZE.height));
  });

  it('commits the card as a 1200x630 PNG', () => {
    expect(existsSync(card)).toBe(true);
    const png = readFileSync(card);
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    // IHDR: width and height are the first two big-endian words of its data, at bytes 16 and 20.
    expect(png.readUInt32BE(16)).toBe(OG_IMAGE_SIZE.width);
    expect(png.readUInt32BE(20)).toBe(OG_IMAGE_SIZE.height);
  });
});
