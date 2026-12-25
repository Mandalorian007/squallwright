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

/* ---- Storm Carnival icon set (D-032) ----
 * Chunky, filled icons on a 24×24 box: a solid shape in `currentColor` under a dark outline
 * (`paint-order: stroke`, set in styles.ts on `.sw-ico`), so they read on any panel at 16–32 px.
 * Strokes-only parts (arrows, rays) carry `data-line`. No image files: all drawn here.
 */

export type IconName =
  | 'heart'
  | 'bolt'
  | 'gust'
  | 'rime'
  | 'hurl'
  | 'lance'
  | 'house'
  | 'skull'
  | 'undo'
  | 'restart'
  | 'hint'
  | 'star'
  | 'pause'
  | 'sound'
  | 'muted'
  | 'move'
  | 'close'
  | 'check'
  | 'sword'
  | 'shield'
  | 'drop'
  | 'play'
  | 'home'
  | 'info'
  | 'rain'
  | 'frost'
  | 'squall'
  | 'calm'
  | 'fog'
  | 'target';

/** [d, line?]: a filled shape, or (line) a stroked one. */
type Part = readonly [string, 1?];

const ICONS: Readonly<Record<IconName, readonly Part[]>> = {
  heart: [
    ['M12 21s-8.5-5.2-8.5-11.2A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 3.2C20.5 15.8 12 21 12 21z'],
  ],
  bolt: [['M13.5 2L4.5 13.5h6L9.5 22l10-12.5h-6.2z']],
  gust: [
    ['M3 8.5h10.5a2.8 2.8 0 1 0-2.8-2.8', 1],
    ['M3 12.5h15a3 3 0 1 1-3 3', 1],
    ['M3 16.5h7', 1],
  ],
  rime: [
    ['M12 2.5v19', 1],
    ['M3.8 7.2l16.4 9.6', 1],
    ['M3.8 16.8l16.4-9.6', 1],
    ['M9.3 3.8L12 6.5l2.7-2.7', 1],
    ['M9.3 20.2L12 17.5l2.7 2.7', 1],
  ],
  /** fx11 (kit11 Gust, the hurl): a body flung on wind lines into a wall, the slam starring it. */
  hurl: [
    ['M13 12a3.6 3.6 0 1 0 0.01 0z'],
    ['M2 9h6.5M1.5 12.5h5.5M2.5 16h5', 1],
    ['M21.5 4v16', 1],
    ['M18.6 7.5l1.6 1.6M18.6 16.5l1.6-1.6', 1],
  ],
  /** fx11 (kit11 Rime, the lance): an ice spear driven through, the target bursting at its tip. */
  lance: [
    ['M3 21l9.2-12.4 3.2 3.2z'],
    ['M12.2 8.6L14 3l1.4 8.8z'],
    ['M17.5 3.5l1.2 2.3M21 6.5l-2.4.9M20.5 2.5l-.9 1.6', 1],
  ],
  house: [['M3 11.5L12 4l9 7.5V21H3z'], ['M10 21v-5.5h4V21']],
  skull: [
    ['M12 3a8 8 0 0 0-8 8c0 2.8 1.4 4.6 3 5.6V20h10v-3.4c1.6-1 3-2.8 3-5.6a8 8 0 0 0-8-8z'],
    ['M9 10.5a1.6 1.6 0 1 0 0.01 0M15 10.5a1.6 1.6 0 1 0 0.01 0', 1],
  ],
  undo: [
    ['M9 14L4 9l5-5', 1],
    ['M4 9h10a6 6 0 0 1 0 12h-3', 1],
  ],
  restart: [
    ['M20 12a8 8 0 1 1-2.6-5.9', 1],
    ['M20 3.5V8h-4.5', 1],
  ],
  hint: [['M12 2.5a6.5 6.5 0 0 0-3.8 11.8V17h7.6v-2.7A6.5 6.5 0 0 0 12 2.5z'], ['M9 20.5h6', 1]],
  star: [['M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z']],
  pause: [['M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z']],
  sound: [
    ['M3.5 9v6h4l5.5 4.5v-15L7.5 9z'],
    ['M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11', 1],
  ],
  muted: [['M3.5 9v6h4l5.5 4.5v-15L7.5 9z'], ['M16 9.5l5 5M21 9.5l-5 5', 1]],
  move: [['M8 3h5.5l.8 8.5 5.2 2.7c1 .5 1.5 1.3 1.5 2.3V19H4v-3z'], ['M4 21h16.5', 1]],
  close: [['M6 6l12 12M18 6L6 18', 1]],
  check: [['M4.5 12.5l5 5L20 7', 1]],
  sword: [['M19.5 3l1.5 1.5-10.5 10.5-1.5-1.5z'], ['M5 14.5l4.5 4.5M7 16.8L3.5 20.5', 1]],
  shield: [['M12 2.5l8 3v6.2c0 4.9-3.4 8.4-8 9.8-4.6-1.4-8-4.9-8-9.8V5.5z']],
  drop: [['M12 2.5S5 10.3 5 14.5a7 7 0 0 0 14 0C19 10.3 12 2.5 12 2.5z']],
  play: [['M7 4.5v15l12.5-7.5z']],
  home: [['M3 11.5L12 4l9 7.5V21h-6v-6H9v6H3z']],
  info: [['M12 2.5a9.5 9.5 0 1 0 0.01 0z'], ['M12 11v6M12 7.5v.01', 1]],
  rain: [
    ['M6.5 15.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6-1.2A4.6 4.6 0 0 1 17.5 15.5z'],
    ['M8 18.5l-1 2.5M12 18.5l-1 2.5M16 18.5l-1 2.5', 1],
  ],
  frost: [
    ['M12 2.5v19', 1],
    ['M3.8 7.2l16.4 9.6', 1],
    ['M3.8 16.8l16.4-9.6', 1],
  ],
  squall: [
    ['M6.5 14a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6-1.2A4.6 4.6 0 0 1 17.5 14z'],
    ['M12.5 12l-3.5 5.5h4L11 22.5l5-6.5h-4z'],
  ],
  calm: [
    ['M12 7.5a4.5 4.5 0 1 0 0.01 0z'],
    [
      'M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8',
      1,
    ],
  ],
  fog: [['M3 8h13M6 12h15M3 16h12M9 20h10', 1]],
  target: [['M12 3a9 9 0 1 0 0.01 0z'], ['M12 1v5M12 18v5M1 12h5M18 12h5', 1]],
};

/** A fresh Storm Carnival icon. `.sw-ico` sizes and inks it (1em, currentColor by default). */
export function iconSvg(name: IconName, cls = ''): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', cls ? `sw-ico ${cls}` : 'sw-ico');
  setIcon(svg, name);
  return svg;
}

/** Redraw `svg` as `name`. */
export function setIcon(svg: SVGSVGElement, name: IconName): void {
  if (svg.dataset.icon === name) return;
  while (svg.firstChild) svg.firstChild.remove();
  svg.dataset.icon = name;
  for (const [d, line] of ICONS[name]) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    if (line) p.setAttribute('data-line', '');
    svg.append(p);
  }
}

/** The icon for an ability id (unknown ids get the target). */
export function abilityIcon(ability: string | null): IconName {
  switch (ability) {
    case 'bolt':
    case 'fork':
    case 'chain':
      return 'bolt';
    case 'gust':
      // fx11: kit11's Gust hurls one unit across the board.
      return 'hurl';
    case 'draft':
      return 'gust';
    case 'rime':
      // fx11: kit11's Rime is a lance that shatters its target.
      return 'lance';
    case 'freeze':
      return 'rime';
    default:
      return 'target';
  }
}

/** The icon for a weather kind. */
export function weatherIcon(kind: WeatherKind | null): IconName {
  if (!kind) return 'calm';
  return kind === 'gust' ? 'gust' : kind;
}

export type WrightFace = 'wren' | 'osric' | 'hesper';

/**
 * A wright's portrait: a round bust drawn in code, in the hero colour (set by CSS as
 * `--sw-wright`). Wren wears a peaked storm hood with a spark, Osric a wide-brimmed hat, Hesper a
 * tall ice crown. Readable at 40 px.
 */
export function wrightFace(id: WrightFace): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sw-face');
  svg.dataset.face = id;
  const add = (tag: string, attrs: Record<string, string>) => {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.append(e);
    return e;
  };
  // Ground: the hero colour, with a lighter sky behind the head.
  add('circle', { cx: '24', cy: '24', r: '23', class: 'sw-face__bg' });
  add('circle', { cx: '24', cy: '20', r: '16', class: 'sw-face__glow' });
  // Shoulders (cloak).
  add('path', { d: 'M7 48c1.5-9 8.5-13 17-13s15.5 4 17 13z', class: 'sw-face__cloak' });
  // Face.
  add('circle', { cx: '24', cy: '26', r: '9', class: 'sw-face__skin' });
  add('circle', { cx: '20.8', cy: '26.5', r: '1.6', class: 'sw-face__eye' });
  add('circle', { cx: '27.2', cy: '26.5', r: '1.6', class: 'sw-face__eye' });
  add('path', { d: 'M21.5 30.5q2.5 2 5 0', class: 'sw-face__mouth' });
  if (id === 'wren') {
    add('path', {
      d: 'M12 26c0-9 5-16 12-20 7 4 12 11 12 20l-4-4c-2-3-5-4-8-4s-6 1-8 4z',
      class: 'sw-face__hat',
    });
    add('path', { d: 'M26 3l-5 7h3.5l-2 5.5 5.5-7.5h-3.5z', class: 'sw-face__mark' });
  } else if (id === 'osric') {
    add('path', {
      d: 'M5 21c3-2 9-3 19-3s16 1 19 3c-2 2-8 3-19 3S7 23 5 21z',
      class: 'sw-face__hat',
    });
    add('path', { d: 'M15 19c0-6 4-10 9-10s9 4 9 10z', class: 'sw-face__hat' });
    add('path', { d: 'M15 17.5h18', class: 'sw-face__band' });
  } else {
    add('path', {
      d: 'M13 24c0-5 3-9 11-9s11 4 11 9l-3-1c-2-2-5-3-8-3s-6 1-8 3z',
      class: 'sw-face__hat',
    });
    add('path', { d: 'M15 16l2.5-9 3.5 6 3-9 3 9 3.5-6 2.5 9z', class: 'sw-face__mark' });
  }
  return svg;
}
