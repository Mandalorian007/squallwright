/**
 * The web app manifest and the game's icon, made in code (D-012: add to home screen, run
 * fullscreen). No image file: the icon is an SVG, drawn here and shipped as a data URL, the same
 * mark as the favicon in index.html (a lamp-gold bolt on deep sea).
 *
 * vite.config.ts serves the manifest at `./manifest.webmanifest` (dev) and writes it into
 * dist/ (build), and links it from index.html. Everything in it is relative, so it works from
 * the GitHub Pages sub-path (D-001).
 *
 * Plain data and string building only: this file runs in Node (the Vite config) and in tests.
 */
import { PALETTE } from './palette';

export const APP_NAME = 'Squallwright';
export const MANIFEST_FILE = 'manifest.webmanifest';

/**
 * The bolt on a full-bleed deep-sea square, in a 512 box. The bolt sits inside the middle 80%
 * (the maskable safe zone), so a launcher's circle or squircle crop never cuts it.
 */
export function iconSvg(opts: { rounded?: boolean } = {}): string {
  const P = PALETTE;
  const rx = opts.rounded ? 96 : 0;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">`,
    `<rect width="512" height="512" rx="${rx}" fill="${P.deepSea}"/>`,
    // A low tide line under the bolt: the drowned coast.
    `<path d="M120 380q34-18 68 0t68 0 68 0 68 0" fill="none" stroke="${P.tide}" stroke-width="14" stroke-linecap="round"/>`,
    `<path d="M290 92 170 284h86l-30 136 128-196h-88z" fill="${P.lamp}" stroke="${P.outline}" stroke-width="12" stroke-linejoin="round"/>`,
    `</svg>`,
  ].join('');
}

/** An SVG as a `data:` URL (percent-encoded, not base64: smaller and readable). */
export function svgDataUrl(svg: string): string {
  const enc = svg
    .replace(/"/g, "'")
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/\s+/g, ' ');
  return `data:image/svg+xml,${enc}`;
}

export interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

export interface WebAppManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  dir: 'ltr';
  start_url: string;
  scope: string;
  display: 'fullscreen';
  display_override: string[];
  orientation: 'any' | 'landscape';
  background_color: string;
  theme_color: string;
  categories: string[];
  icons: ManifestIcon[];
}

/**
 * The manifest. `display: fullscreen` (standalone where a browser has no fullscreen), deep sea
 * for the splash and the status bar.
 *
 * Orientation is `any`: D-012 says "lock nothing to an orientation" and portrait must stay
 * playable, while a manifest `orientation` is a lock in an installed app, not a preference. The
 * landscape preference is carried by the layout (landscape-first) instead. See the lane log.
 */
export function webAppManifest(): WebAppManifest {
  return {
    id: './',
    name: APP_NAME,
    short_name: APP_NAME,
    description:
      'Three wrights hold back the Drowned by aiming the storm. A turn-based weather tactics game.',
    lang: 'en',
    dir: 'ltr',
    start_url: './',
    scope: './',
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'any',
    background_color: PALETTE.deepSea,
    theme_color: PALETTE.deepSea,
    categories: ['games'],
    icons: [
      { src: svgDataUrl(iconSvg()), sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: svgDataUrl(iconSvg()), sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  };
}

/** The manifest as the file's text. */
export function manifestJson(): string {
  return `${JSON.stringify(webAppManifest(), null, 2)}\n`;
}

/**
 * The tags index.html gets beside the manifest link: Apple's home-screen app tags (iOS reads
 * these, not the manifest, for standalone, the status bar and the title) and the icons.
 */
export function headTags(): { tag: 'link' | 'meta'; attrs: Record<string, string> }[] {
  const icon = svgDataUrl(iconSvg({ rounded: false }));
  return [
    { tag: 'link', attrs: { rel: 'manifest', href: `./${MANIFEST_FILE}` } },
    { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
    {
      tag: 'meta',
      attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
    },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: APP_NAME } },
    { tag: 'link', attrs: { rel: 'apple-touch-icon', href: icon } },
  ];
}
