import { describe, expect, it } from 'vitest';
import { headTags, iconSvg, manifestJson, svgDataUrl, webAppManifest } from './manifest';
import { PALETTE } from './palette';

describe('web app manifest', () => {
  it('runs fullscreen, in the palette, from a relative start', () => {
    const m = webAppManifest();
    expect(m.display).toBe('fullscreen');
    expect(m.display_override[0]).toBe('fullscreen');
    expect(m.theme_color).toBe(PALETTE.deepSea);
    expect(m.background_color).toBe(PALETTE.deepSea);
    // GitHub Pages serves a sub-path (D-001): nothing root-absolute.
    expect(m.start_url).toBe('./');
    expect(m.scope).toBe('./');
    // D-012: lock nothing to an orientation.
    expect(m.orientation).toBe('any');
    expect(JSON.parse(manifestJson())).toEqual(m);
  });

  it('carries a drawn icon as data, never a file or a network address', () => {
    const icons = webAppManifest().icons;
    expect(icons.map((i) => i.purpose).sort()).toEqual(['any', 'maskable']);
    for (const icon of icons) {
      expect(icon.src.startsWith('data:image/svg+xml,')).toBe(true);
      expect(icon.sizes).toBe('any');
    }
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
