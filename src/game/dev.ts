/**
 * What the tests can see.
 *
 * Every build: `window.__swOverflows()`, the overlay widgets and shell text that overflow their
 * box (expected: none). The e2e fixture fails a test that leaves any.
 *
 * Dev builds only (main.ts checks `import.meta.env.DEV`): `window.__sw`, the probe. Lanes add
 * fields to `SwState` and levers to `DevHandle` as they need them; keep each one a plain read.
 */

import { midWordBreaks } from '../ui/breaks';
import { clippedText } from '../ui/clip';
import { coveredButtons, coveredPanels, coveredWords } from '../ui/covered';
import type { SwCtx } from './engine';
import type { DevRoutes } from './routes';

export interface SwState {
  /** The top scene's name (`title`, `battle`, `dev:<name>`), or null before the first. */
  scene: string | null;
  /** True once the first scene is up and the loop runs. */
  ready: boolean;
  /** The build's version stamp, as `#app[data-version]`. */
  version: string;
}

export interface DevHandle {
  state(): SwState;
  /** The dev routes the page was opened with (`?scene`, `?seed`, `?situation`, `?nogpu`). */
  routes: DevRoutes;
  ctx: SwCtx;
  /** Leave the title for the battle, as the Start button does. */
  start(): Promise<void>;
  toTitle(): Promise<void>;
}

/** An element's classes as a selector. An SVG's `className` is not a string (ipad37: a star
 *  pushed off screen made the report throw), so this reads the attribute. */
export function classSelector(el: Element): string {
  const names = (el.getAttribute('class') ?? '').trim().split(/\s+/).filter(Boolean);
  return `.${names.join('.')}`;
}

/** Shell text that does not fit its box, as `selector: text`. */
export function textOverflows(root: ParentNode): string[] {
  const out: string[] = [];
  for (const el of root.querySelectorAll<Element>('.sw-screen, .sw-screen *')) {
    // Confetti is decoration, not text: its pieces start above the screen (screens5 moves it
    // behind the run-end screen, inside .sw-run).
    if (el.closest('.sw-party')) continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
      if (getComputedStyle(el).overflow === 'visible' && el.classList.contains('sw-screen')) {
        out.push(`${classSelector(el)}: ${el.textContent?.slice(0, 40) ?? ''}`);
        continue;
      }
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
      out.push(`${classSelector(el)}: off screen`);
    }
  }
  return out;
}

/** The layout check the e2e guard reads, in every build. */
export function exposeOverflows(ctx: SwCtx): void {
  (window as unknown as { __swOverflows: () => unknown[] }).__swOverflows = () => [
    ...ctx.ui.layout.overflows(),
    ...textOverflows(ctx.ui.layers.panels),
    // Text cut by overflow: hidden, an ellipsis or a line clamp (polish7, critic6 P2-2).
    ...clippedText([ctx.ui.layers.hud, ctx.ui.layers.layout, ctx.ui.layers.panels]),
    // A word cut across two lines by a box too narrow for it (es37: "Juncale / s").
    ...midWordBreaks([ctx.ui.layers.hud, ctx.ui.layers.layout, ctx.ui.layers.panels]),
    // One control laid over another (fit34): what a tap on each button would really land on.
    ...coveredButtons(document),
    // A badge drawn over a control's words (focus35): the title's streak flame over "REPLAY".
    ...coveredWords(document),
    // Anything drawn over an open panel's card (title36): the streak flame over How to play.
    ...coveredPanels(document),
  ];
}

/** Dev builds only (the caller checks `import.meta.env.DEV`). */
export function exposeDev(handle: DevHandle): void {
  (window as unknown as { __sw: DevHandle }).__sw = handle;
}
