import { describe, expect, it } from 'vitest';
import { headTags, iconSvg, manifestJson, PNG_ICONS, svgDataUrl, webAppManifest } from './manifest';
import { PALETTE } from './palette';

describe('web app manifest', () => {
  it('runs standalone (fullscreen where it can), in the palette, from a relative start', () => {
    const m = webAppManifest();
    expect(m.display).toBe('standalone');
    expect(m.display_override[0]).toBe('fullscreen');
    expect(m.theme_color).toBe(PALETTE.deepSea);
    expect(m.background_color).toBe(PALETTE.deepSea);
    // GitHub Pages serves a sub-path (D-001): nothing root-absolute.
    expect(m.start_url).toBe('./');
    expect(m.scope).toBe('./');
    // pwa20 (amends D-018): portrait has been the primary layout since D-032.
    expect(m.orientation).toBe('portrait');
    expect(m.name).toBe('Squallwright');
    expect(m.short_name.length).toBeLessThanOrEqual(12);
    expect(JSON.parse(manifestJson())).toEqual(m);
  });

  it('lists the built PNG icons (192, 512, maskable 512) and the drawn SVG, never an address', () => {
    const icons = webAppManifest().icons;
    const png = icons.filter((i) => i.type === 'image/png');
    expect(png.map((i) => [i.src, i.sizes, i.purpose])).toEqual([
      ['./icon-192.png', '192x192', 'any'],
      ['./icon-512.png', '512x512', 'any'],
      ['./icon-maskable-512.png', '512x512', 'maskable'],
    ]);
    expect(png.map((i) => i.src.replace('./', ''))).toEqual(PNG_ICONS.map((i) => i.file));
    const svg = icons.filter((i) => i.type === 'image/svg+xml');
    expect(svg).toHaveLength(1);
    expect(svg[0]?.src.startsWith('data:image/svg+xml,')).toBe(true);
    const json = manifestJson();
    expect(new Set(json.match(/https?:\/\/[^\s'"%]+/g))).toEqual(
      new Set(['http://www.w3.org/2000/svg']),
    );
  });

  it('draws only palette colours', () => {
    const svg = iconSvg({ rounded: true });
    const palette = new Set<string>(Object.values(PALETTE));
    for (const c of svg.match(/#[0-9a-f]{6}/gi) ?? []) expect(palette.has(c)).toBe(true);
    expect(svg).toContain(PALETTE.lamp);
  });

  it('encodes the SVG so it survives in an attribute and a URL', () => {
    const url = svgDataUrl(iconSvg());
    expect(url).not.toMatch(/[<>"#]/);
    expect(decodeURIComponent(url.slice('data:image/svg+xml,'.length))).toContain("<svg xmlns='");
  });

  it('adds the manifest link and the Apple home-screen tags', () => {
    const tags = headTags();
    const manifest = tags.find((t) => t.attrs.rel === 'manifest');
    expect(manifest?.attrs.href).toBe('./manifest.webmanifest');
    const names = tags.map((t) => t.attrs.name).filter(Boolean);
    expect(names).toEqual(
      expect.arrayContaining([
        'apple-mobile-web-app-capable',
        'apple-mobile-web-app-status-bar-style',
        'apple-mobile-web-app-title',
      ]),
    );
    for (const t of tags) {
      const href = t.attrs.href ?? '';
      expect(href.startsWith('/')).toBe(false);
    }
  });
});
