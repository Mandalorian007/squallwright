/**
 * Weather glyphs for the Almanac card: small inline SVGs drawn in code (no image files). Strokes
 * use the palette through CSS vars, so a glyph is the same ink as the text around it. Frost is
 * the one glyph in rime, the cold accent the design gives Hesper and ice.
 */
import type { WeatherKind } from '../rules/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Path data per glyph on a 24×24 box, stroked, no fill. */
const PATHS: Readonly<Record<WeatherKind, readonly string[]>> = {
  rain: [
    'M6 11a5 5 0 0 1 9.6-1.9A3.5 3.5 0 1 1 17.5 16H7a3 3 0 0 1-1-5.8',
    'M8 19l-1 2.5',
    'M12 19l-1 2.5',
    'M16 19l-1 2.5',
  ],
  gust: ['M3 8h11a3 3 0 1 0-3-3', 'M3 12h16a3 3 0 1 1-3 3', 'M3 16h7'],
  frost: [
    'M12 2v20',
    'M3.3 7l17.4 10',
    'M3.3 17l17.4-10',
    'M9.5 3.5L12 6l2.5-2.5',
    'M9.5 20.5L12 18l2.5 2.5',
  ],
  squall: ['M7 10a5 5 0 0 1 9.6-1.9A3.5 3.5 0 1 1 17.5 15H8', 'M12 13l-3 5h4l-2.5 4.5'],
  fog: ['M3 8h13', 'M6 12h15', 'M3 16h12', 'M9 20h10'],
  calm: ['M12 4v2', 'M12 18v2', 'M4 12h2', 'M18 12h2', 'M12 8a4 4 0 1 0 0.01 0'],
};

/** A fresh glyph element (call once per card slot, then swap with `setGlyph`). */
export function weatherGlyph(kind: WeatherKind | null): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sw-glyph');
  setGlyph(svg, kind);
  return svg;
}

/** Redraw `svg` as `kind` (null: an empty sealed card, a single ring). */
export function setGlyph(svg: SVGSVGElement, kind: WeatherKind | null): void {
  while (svg.firstChild) svg.firstChild.remove();
  svg.dataset.kind = kind ?? 'none';
  const paths = kind ? PATHS[kind] : ['M12 5a7 7 0 1 0 0.01 0'];
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
}
