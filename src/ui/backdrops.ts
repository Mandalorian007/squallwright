/**
 * Story backdrops (story17): the scene behind a story card's speaker, one SVG drawn in code per
 * place on the coast. Twilight sky, the sea and the shore in the game's palette, with the place's
 * silhouettes kept dark and quiet so the speaker in front of them is the brightest thing:
 *
 *   village  Saltby on the shore: cottages with lit windows, the old bell tower, the bay
 *   mill     the Reedwater: the river, a mill house with its wheel, reeds
 *   cliffs   the Gale Cliffs: tall headlands, a mast in the swell, gulls
 *   fens     the Rime Fens: a low moon, mist, reeds and lantern posts
 *   bay      the Drowned Bay: storm clouds over a whirlpool
 *   dawn     low tide at sunrise: the village again, warm sky, calm sea (the ending)
 *
 * Lit windows are lamp amber, never red (red is the threat colour). No image files.
 *
 *   backdrop(kind)      a fresh <svg class="sw-backdrop" data-backdrop=kind>
 *   backdropFor(id)     which place a scene id is set in
 */
import { PALETTE } from '../game/palette';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const BACKDROPS = ['village', 'mill', 'cliffs', 'fens', 'bay', 'dawn'] as const;
export type Backdrop = (typeof BACKDROPS)[number];

/** The place a scene is set in, by its id (src/content/story.ts SCENE_IDS). */
export function backdropFor(id: string): Backdrop {
  if (id === 'ending') return 'dawn';
  if (id === 'eye') return 'bay';
  if (id === 'join:osric' || id.endsWith(':gale-cliffs')) return 'cliffs';
  if (id === 'join:hesper' || id.endsWith(':rime-fens')) return 'fens';
  if (id.endsWith(':reedwater')) return 'mill';
  if (id.endsWith(':drowned-bay')) return 'bay';
  return 'village';
}

/**
 * The box every backdrop is drawn in. The card fits its width and pins it to the stage's floor
 * (`xMidYMax meet`); sky, sea and stars run on past the box (up and to the sides), so a taller or
 * wider stage shows more sky, never a cropped village.
 */
const W = 390;
const H = 300;
/** The horizon: the sea starts here. */
const SEA_Y = 196;

type Attrs = Record<string, string | number>;

let seq = 0;

export function backdrop(kind: Backdrop): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sw-backdrop');
  svg.dataset.backdrop = kind;
  const id = `sw-bd-${++seq}`;
  const defs = el('defs', {});
  svg.append(defs);
  const add = (tag: string, a: Attrs) => {
    const e = el(tag, a);
    svg.append(e);
    return e;
  };
  const grad = (gid: string, stops: [number, string, number?][], vertical = true) => {
    const g = el(
      'linearGradient',
      vertical ? { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 } : { id: gid },
    );
    for (const [o, c, op] of stops)
      g.append(el('stop', { offset: o, 'stop-color': c, 'stop-opacity': op ?? 1 }));
    defs.append(g);
    return `url(#${gid})`;
  };

  const dawn = kind === 'dawn';
  const storm = kind === 'bay';
  // Sky: twilight indigo to periwinkle (PALETTE.skyTop/skyBottom), stormier over the bay and
  // warm at dawn, sunk toward the card's deep sea so the dark UI around it still belongs.
  const sky = dawn
    ? grad(`${id}-sky`, [
        [0, '#1c2a5a'],
        [0.62, '#2b3f7a'],
        [0.86, '#8a7fb8'],
        [1, '#f0b98a'],
      ])
    : storm
      ? grad(`${id}-sky`, [
          [0, '#0a101e'],
          [0.7, '#141d33'],
          [1, '#3a4a78'],
        ])
      : grad(`${id}-sky`, [
          [0, '#0c1430'],
          [0.62, '#16224a'],
          [0.9, PALETTE.skyTop],
          [1, PALETTE.skyBottom],
        ]);
  add('rect', { x: -W, y: H - 1000, width: W * 3, height: 1000, fill: sky });

  // Stars or the sun, and the moon over the fens.
  if (!dawn && !storm)
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97 + 31) % (W * 2)) - W / 2;
      const y = 120 - ((i * 53) % 520);
      add('circle', { cx: x, cy: y, r: i % 4 === 0 ? 1.4 : 0.9, fill: '#e8eeff', opacity: 0.55 });
    }
  if (dawn) {
    add('circle', { cx: 300, cy: SEA_Y, r: 46, fill: '#ffd9a0', opacity: 0.5 });
    add('circle', { cx: 300, cy: SEA_Y, r: 28, fill: '#ffe7b8' });
  }
  if (kind === 'fens') {
    add('circle', { cx: 300, cy: 70, r: 34, fill: '#dfe9ff', opacity: 0.18 });
    add('circle', { cx: 300, cy: 70, r: 20, fill: '#e8f0ff', opacity: 0.85 });
  }
  if (storm) {
    for (const [x, y, r] of [
      [60, 50, 60],
      [170, 30, 70],
      [300, 55, 75],
      [380, 25, 50],
    ] as const)
      add('ellipse', { cx: x, cy: y, rx: r, ry: r * 0.42, fill: '#0d1426', opacity: 0.75 });
  }

  // Far land: low hills along the horizon.
  add('path', {
    d: `M0 ${SEA_Y}V170C40 160 80 166 120 172S200 160 240 168S330 158 390 166V${SEA_Y}z`,
    fill: dawn ? '#5a5a86' : '#26335e',
    opacity: 0.9,
  });

  // The sea, with a few shimmer lines.
  const sea = dawn
    ? grad(`${id}-sea`, [
        [0, '#c79a8a'],
        [1, '#2a6f8f'],
      ])
    : grad(`${id}-sea`, [
        [0, storm ? '#1c3550' : '#2a5f88'],
        [1, '#0f2a3a'],
      ]);
  add('rect', { x: -W, y: SEA_Y, width: W * 3, height: H - SEA_Y, fill: sea });
  for (let i = 0; i < 7; i++) {
    const y = SEA_Y + 10 + i * 9;
    const x = (i * 71) % 300;
    add('path', {
      d: `M${x} ${y}h${30 + (i % 3) * 14}`,
      stroke: dawn ? '#ffe7b8' : '#9cc4dc',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
      opacity: 0.35,
    });
  }

  const ink = storm ? '#0a1222' : dawn ? '#2a2f52' : '#111a33';
  const lamp = PALETTE.lamp;
  const cottage = (x: number, base: number, w: number, h: number, lit: boolean) => {
    add('path', {
      d: `M${x} ${base}v-${h}l${w / 2} -${h * 0.7}l${w / 2} ${h * 0.7}v${h}z`,
      fill: ink,
    });
    if (lit)
      add('rect', {
        x: x + w * 0.3,
        y: base - h * 0.75,
        width: w * 0.22,
        height: h * 0.3,
        fill: lamp,
        opacity: 0.9,
      });
  };

  if (kind === 'village' || dawn) {
    // Saltby: a row of cottages on the near shore and the old bell tower.
    add('path', { d: `M0 ${H}V236C60 226 140 228 220 234S340 230 390 226V${H}z`, fill: ink });
    cottage(18, 238, 34, 22, true);
    cottage(60, 236, 28, 18, false);
    cottage(96, 238, 36, 24, true);
    add('path', { d: 'M150 238V176l10 -14l10 14V238z', fill: ink });
    add('rect', { x: 155, y: 182, width: 10, height: 10, fill: lamp, opacity: dawn ? 0.5 : 0.85 });
    cottage(186, 238, 30, 20, true);
    cottage(226, 236, 26, 18, !dawn);
  }

  if (kind === 'mill') {
    // The Reedwater: a mill house with its wheel on a river that runs into the sea.
    add('path', { d: `M0 ${H}V232C70 224 150 230 230 236S350 228 390 224V${H}z`, fill: ink });
    add('path', { d: 'M40 234V184l34 -26l34 26V234z', fill: ink });
    add('rect', { x: 58, y: 196, width: 12, height: 14, fill: lamp, opacity: 0.85 });
    add('circle', { cx: 120, cy: 214, r: 30, fill: 'none', stroke: ink, 'stroke-width': 7 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add('path', {
        d: `M120 214L${120 + Math.cos(a) * 34} ${214 + Math.sin(a) * 34}`,
        stroke: ink,
        'stroke-width': 4,
      });
    }
    reeds(add, 250, 232, ink, 9);
  }

  if (kind === 'cliffs') {
    // The Gale Cliffs: two headlands, a mast in the swell, gulls.
    add('path', { d: `M0 ${H}V120L30 112L70 130L96 190L110 ${H}z`, fill: ink });
    add('path', { d: `M390 ${H}V98L350 104L318 150L300 210L286 ${H}z`, fill: ink });
    add('path', {
      d: 'M200 206V150M200 158h22M200 172h16',
      stroke: ink,
      'stroke-width': 3,
      fill: 'none',
    });
    add('path', { d: 'M184 210q16 -6 34 0', stroke: ink, 'stroke-width': 4, fill: 'none' });
    for (const [x, y] of [
      [150, 80],
      [176, 96],
      [240, 70],
    ] as const)
      add('path', {
        d: `M${x - 7} ${y}q3.5 -4 7 0q3.5 -4 7 0`,
        stroke: '#dfe7ff',
        'stroke-width': 1.6,
        fill: 'none',
        opacity: 0.7,
      });
  }

  if (kind === 'fens') {
    // The Rime Fens: flat mist, reeds and lantern posts.
    add('rect', { x: 0, y: SEA_Y - 8, width: W, height: 26, fill: '#c8dcf0', opacity: 0.12 });
    add('path', { d: `M0 ${H}V240C90 232 200 236 290 240S370 236 390 234V${H}z`, fill: ink });
    reeds(add, 20, 242, ink, 7);
    reeds(add, 300, 240, ink, 8);
    for (const x of [120, 210]) {
      add('path', { d: `M${x} 240V196h10`, stroke: ink, 'stroke-width': 3, fill: 'none' });
      add('circle', { cx: x + 10, cy: 204, r: 9, fill: PALETTE.rime, opacity: 0.25 });
      add('rect', { x: x + 6, y: 198, width: 8, height: 11, fill: '#e6f8ff', opacity: 0.85 });
    }
  }

  if (storm) {
    // The Drowned Bay: a whirlpool in the middle of the sea.
    for (const [rx, op] of [
      [120, 0.25],
      [80, 0.35],
      [44, 0.5],
    ] as const)
      add('ellipse', {
        cx: 195,
        cy: 238,
        rx,
        ry: rx * 0.22,
        fill: 'none',
        stroke: '#9cc4dc',
        'stroke-width': 2,
        opacity: op,
      });
    add('ellipse', { cx: 195, cy: 238, rx: 18, ry: 4, fill: '#050a14' });
  }

  // A soft fade at the bottom so the speaker's waist sinks into it, not a hard cut.
  add('rect', {
    x: -W,
    y: H - 60,
    width: W * 3,
    height: 60,
    fill: grad(`${id}-fade`, [
      [0, '#060f12', 0],
      [1, '#060f12', 0.85],
    ]),
  });
  return svg;
}

function reeds(
  add: (tag: string, a: Attrs) => SVGElement,
  x0: number,
  base: number,
  ink: string,
  n: number,
): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 7;
    const h = 22 + ((i * 13) % 18);
    add('path', {
      d: `M${x} ${base}q${i % 2 ? 3 : -3} -${h / 2} ${i % 2 ? 1 : -1} -${h}`,
      stroke: ink,
      'stroke-width': 2.2,
      fill: 'none',
    });
    if (i % 3 === 0)
      add('rect', { x: x - 1.8, y: base - h - 2, width: 3.6, height: 9, rx: 1.8, fill: ink });
  }
}

function el(tag: string, a: Attrs): SVGElement {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  return e as SVGElement;
}
