// hook28: the daily streak's flame, drawn in code (no image file). One small inline SVG the title's
// Daily button and the Daily result share. It takes its colours from `data-state` on the element
// that holds it: lit (gold and ember) while the streak is safe, a dim ember while it is at risk.

const NS = 'http://www.w3.org/2000/svg';
const OUTER =
  'M12 1.5c.6 3.4 2.6 5 4.4 7.2 1.7 2 2.8 4 2.8 6.3a7.2 7.2 0 0 1-14.4 0c0-2 .8-3.8 2.2-5.2.2 1.5.9 2.5 2 3.1C8.4 9.2 9.6 4.7 12 1.5z';
const INNER =
  'M12 11.5c.4 1.6 1.5 2.4 2.3 3.5.6.8.9 1.6.9 2.5a3.2 3.2 0 0 1-6.4 0c0-.9.4-1.8 1-2.5.2.7.6 1.1 1.1 1.4-.2-1.7.2-3.4 1.1-4.9z';

export const FLAME_CSS = `
.sw-flame { display: inline-block; width: 1em; height: 1em; vertical-align: -0.14em; overflow: visible; flex: none; }
.sw-flame__out { fill: #ff8a2a; stroke: #060f12; stroke-width: 1.6; stroke-linejoin: round; paint-order: stroke; }
.sw-flame__in { fill: #ffd95a; }
[data-state='risk'] > .sw-flame .sw-flame__out, [data-state='risk'] .sw-flame__out { fill: #8d6a52; }
[data-state='risk'] > .sw-flame .sw-flame__in, [data-state='risk'] .sw-flame__in { fill: #c9b48a; }
`;

/** The flame (decorative: the words beside it say the streak). */
export function flameSvg(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'sw-flame');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [cls, d] of [
    ['sw-flame__out', OUTER],
    ['sw-flame__in', INNER],
  ] as const) {
    const p = doc.createElementNS(NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
