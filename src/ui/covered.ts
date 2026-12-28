/**
 * Covered buttons (fit34, panel23i-b: at 667x375, Larger text, Spanish, a two-line END TURN grew
 * up over Hint and nothing noticed, because both still lay inside the viewport and neither cut
 * its text). For every shown, tappable control this asks the browser what a tap would land on,
 * at the control's centre and at its four inset corners. A point that lands on a different
 * tappable control is a covered button.
 *
 * A control behind a modal is not covered: its taps land on the modal's surface, by design.
 * That is told apart by the cover's ancestors: one that takes taps itself and spans the whole
 * covered button is a surface laid over it (a panel host, a screen), not a neighbour that grew.
 *
 * It reads layout, so it is for tests and dev checks only: never per frame.
 */

const CONTROL = 'button, a[href], [role="button"], input, select, summary';
/** How far in from each corner a corner probe sits. */
const INSET = 4;

function nameOf(el: Element): string {
  const id = el instanceof HTMLElement ? el.dataset.testid : undefined;
  if (id) return `[${id}]`;
  const c = typeof el.className === 'string' ? el.className.trim() : '';
  return c ? `.${c.split(/\s+/).join('.')}` : el.tagName.toLowerCase();
}

/** Whether `el` is shown and takes taps. */
function tappable(el: HTMLElement): boolean {
  if (el.closest('[hidden]') || el.getClientRects().length === 0) return false;
  for (let e: Element | null = el; e; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.opacity === '0') return false;
    if (e === el && (cs.visibility === 'hidden' || cs.pointerEvents === 'none')) return false;
  }
  return true;
}

/** Whether the point is cut away by a clipping or scrolling ancestor of `el`. */
function clippedAway(el: Element, x: number, y: number): boolean {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const r = e.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return true;
  }
  return false;
}

/** Whether a tap-taking surface that holds `cover` (but not `el`) spans all of `el`. */
function behindSurface(el: HTMLElement, cover: Element): boolean {
  const r = el.getBoundingClientRect();
  for (let e = cover.parentElement; e && !e.contains(el); e = e.parentElement) {
    if (getComputedStyle(e).pointerEvents === 'none') continue;
    const s = e.getBoundingClientRect();
    if (s.left <= r.left && s.top <= r.top && s.right >= r.right && s.bottom >= r.bottom)
      return true;
  }
  return false;
}

/** Covered controls under `root`, as `name: covered by name (where) "text"`. */
export function coveredButtons(root: ParentNode, doc: Document = document): string[] {
  const out: string[] = [];
  const vw = doc.documentElement.clientWidth;
  const vh = doc.documentElement.clientHeight;
  for (const el of root.querySelectorAll<HTMLElement>(CONTROL)) {
    if (!tappable(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const ix = Math.min(INSET, r.width / 4);
    const iy = Math.min(INSET, r.height / 4);
    const points: [string, number, number][] = [
      ['centre', r.left + r.width / 2, r.top + r.height / 2],
      ['top left', r.left + ix, r.top + iy],
      ['top right', r.right - ix, r.top + iy],
      ['bottom left', r.left + ix, r.bottom - iy],
      ['bottom right', r.right - ix, r.bottom - iy],
    ];
    for (const [where, x, y] of points) {
      // Off screen is the bounds check's business; a point scrolled out of view is not covered.
      if (x < 0 || y < 0 || x >= vw || y >= vh || clippedAway(el, x, y)) continue;
      const hit = doc.elementFromPoint(x, y);
      const cover = hit?.closest(CONTROL);
      if (!hit || !cover || cover === el || el.contains(cover) || cover.contains(el)) continue;
      if (behindSurface(el, cover)) continue;
      // A control cut to its shape (clip-path) takes no tap at a point outside the shape.
      if (!doc.elementsFromPoint(x, y).some((e) => e === el || el.contains(e))) continue;
      const txt = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
      // copy-ok: a layout debug line for tests, never shown
      out.push(`${nameOf(el)}: covered by ${nameOf(cover)} (${where}) "${txt}"`);
      break;
    }
  }
  return out;
}
