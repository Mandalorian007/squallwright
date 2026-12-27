/**
 * The web app manifest and the game's icon, made in code (D-012: add to home screen, run
 * fullscreen). No image file is committed: the icon is an SVG, drawn here and shipped as a data
 * URL, the same mark as the favicon in index.html (a lamp-gold bolt on deep sea). pwa20: the
 * build (and the dev server) also rasterizes it into the PNG sizes launchers and installers want
 * (`PNG_ICONS`, src/game/offline/icon-png.ts).
 *
 * vite.config.ts serves the manifest at `./manifest.webmanifest` (dev) and writes it into
 * dist/ (build), and links it from index.html. Everything in it is relative, so it works from
 * the GitHub Pages sub-path (D-001).
 *
 * Plain data and string building only: this file runs in Node (the Vite config) and in tests.
 */
// The raw table, not `t()`: vite.config.ts runs this in node at build time; the line has no holes.
import text from '../content/data/text.json' with { type: 'json' };
import { PALETTE } from './palette';

export const APP_NAME = 'Squallwright';
export const MANIFEST_FILE = 'manifest.webmanifest';
/**
 * The game's public address (GitHub Pages, D-001): og:url, the share card's image and the link a
 * shared result carries. Nothing fetches it at run time.
 */
export const GAME_URL = 'https://mandalorian007.github.io/squallwright/';
/** The share card (og:image), committed under public/ and served beside index.html. */
export const OG_IMAGE_FILE = 'og-image.png';
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** The PNG icons, rasterized from `iconSvg()` by the build and the dev server. */
export const PNG_ICONS = [
  { file: 'icon-192.png', px: 192, purpose: 'any' },
  { file: 'icon-512.png', px: 512, purpose: 'any' },
  // The art already sits inside the middle 80% (the maskable safe zone): same drawing.
  { file: 'icon-maskable-512.png', px: 512, purpose: 'maskable' },
] as const;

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
  display: 'standalone' | 'fullscreen';
  display_override: string[];
  orientation: 'any' | 'portrait' | 'landscape';
  background_color: string;
  theme_color: string;
  categories: string[];
  icons: ManifestIcon[];
}

/**
 * The manifest. `display: standalone` with `display_override` asking for fullscreen first, so a
 * browser that can goes fullscreen and every installer sees a standard standalone app; deep sea
 * for the splash and the status bar.
 *
 * Orientation is `portrait` (pwa20, amends D-018's `any`): portrait has been the primary layout
 * since D-032, and an installed phone app opens upright. Landscape still plays in the browser.
 */
export function webAppManifest(): WebAppManifest {
  return {
    id: './',
    name: APP_NAME,
    short_name: APP_NAME,
    description: text.system.manifestDescription,
    lang: 'en',
    dir: 'ltr',
    start_url: './',
    scope: './',
    display: 'standalone',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'portrait',
    background_color: PALETTE.deepSea,
    theme_color: PALETTE.deepSea,
    categories: ['games'],
    icons: [
      ...PNG_ICONS.map((i) => ({
        src: `./${i.file}`,
        sizes: `${i.px}x${i.px}`,
        type: 'image/png',
        purpose: i.purpose,
      })),
      { src: svgDataUrl(iconSvg()), sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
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
