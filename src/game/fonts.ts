/**
 * The game's two faces, bundled with the build (no network; SIL OFL 1.1, from @fontsource):
 * Big Shoulders Display for display (the name, headings, buttons) and Instrument Sans for body
 * text. Import once, from main.ts.
 *
 * Only what the game draws ships: the latin subset, as woff2 (every browser with WebGPU reads
 * it), in the weights the stylesheets ask for. Big Shoulders Display 700 and 900; Instrument
 * Sans 400 and 600. Vite copies the files into dist/ with hashed names. Another weight is one
 * more line in FACES.
 *
 * Other lanes use them through CSS vars on the overlay root (see `game/styles.ts`):
 *   --sw-font-display   Big Shoulders Display, then a condensed system face
 *   --sw-font-body      Instrument Sans, then the system sans
 */
import shoulders700 from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-700-normal.woff2?url';
import shoulders900 from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2?url';
import instrument400 from '@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff2?url';
import instrument600 from '@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff2?url';

export const FONT_DISPLAY =
  "'Big Shoulders Display', 'Arial Narrow', 'Helvetica Neue', system-ui, sans-serif";
export const FONT_BODY = "'Instrument Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";

export const FACES: readonly { family: string; weight: number; url: string }[] = [
  { family: 'Big Shoulders Display', weight: 700, url: shoulders700 },
  { family: 'Big Shoulders Display', weight: 900, url: shoulders900 },
  { family: 'Instrument Sans', weight: 400, url: instrument400 },
  { family: 'Instrument Sans', weight: 600, url: instrument600 },
];

const STYLE_ID = 'sw-fonts';

/** `swap`: text shows at once in the fallback and changes face when the file lands. */
export function installFonts(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = FACES.map(
    (f) =>
      `@font-face{font-family:'${f.family}';font-style:normal;font-display:swap;` +
      `font-weight:${f.weight};src:url(${JSON.stringify(f.url)}) format('woff2')}`,
  ).join('\n');
  doc.head.append(style);
}

if (typeof document !== 'undefined') installFonts(document);
