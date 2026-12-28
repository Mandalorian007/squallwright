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
 * focus35 (panel23j-a: at Larger text the title's "🔥1" streak badge lay over "REPLAY" on the
 * Daily button, and nothing noticed, because the badge is no control and takes no taps): a
 * control's own words are also checked against any badge drawn over them. A badge is a shown,
 * non-interactive element that is positioned out of the flow (absolute or fixed) and paints a
 * box (a fill, an image or a border). One inside the control always paints over the control's
 * own words; one outside counts only where the browser's hit test puts it above them (one that
 * lets taps through can't be ordered that way, and is left alone).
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

/** Whether `el` paints a box of its own (a fill, an image, a border, or is an image itself). */
function paintsBox(el: Element, cs: CSSStyleDeclaration): boolean {
  if (el instanceof SVGElement || el instanceof HTMLImageElement) return true;
  const fill = cs.backgroundColor;
  const clear = fill === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(fill);
  if (!clear || cs.backgroundImage !== 'none') return true;
  return ['Top', 'Right', 'Bottom', 'Left'].some(
    (side) =>
      Number.parseFloat(cs.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 &&
      cs.getPropertyValue(`border-${side.toLowerCase()}-style`) !== 'none',
  );
}

/** Whether `el` is a shown, non-interactive, out-of-flow element that paints a box (a badge). */
function isBadge(el: HTMLElement): boolean {
  if (el.matches(CONTROL)) return false;
  const cs = getComputedStyle(el);
  if (cs.position !== 'absolute' && cs.position !== 'fixed') return false;
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
  if (el.closest('[hidden]') || el.getClientRects().length === 0) return false;
  return paintsBox(el, cs);
}

/** The line boxes of `el`'s own words (not those inside a badge), shrunk 1 px a side (2 px at the top, which is the font's empty ascent). */
function wordBoxes(el: HTMLElement, badges: HTMLElement[]): DOMRect[] {
  const doc = el.ownerDocument;
  const out: DOMRect[] = [];
  const walk = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim()) continue;
    const parent = n.parentElement;
    if (!parent || badges.some((b) => b.contains(parent))) continue;
    const range = doc.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width > 2 && r.height > 2)
        out.push(new DOMRect(r.left + 1, r.top + 2, r.width - 2, r.height - 3));
    }
  }
  return out;
}

const overlap = (a: DOMRect, b: DOMRect): DOMRect | null => {
  const l = Math.max(a.left, b.left);
  const t = Math.max(a.top, b.top);
  const r = Math.min(a.right, b.right);
  const btm = Math.min(a.bottom, b.bottom);
  return r - l > 1 && btm - t > 1 ? new DOMRect(l, t, r - l, btm - t) : null;
};

/** Badges drawn over a control's words, as `name: words under badge name "text"`. */
export function coveredWords(root: ParentNode, doc: Document = document): string[] {
  const out: string[] = [];
  const badges = [...root.querySelectorAll<HTMLElement>('*')].filter(isBadge);
  if (badges.length === 0) return out;
  for (const el of root.querySelectorAll<HTMLElement>(CONTROL)) {
    // Behind a modal (inert) its words are meant to be covered.
    if (!tappable(el) || el.closest('[inert]')) continue;
    const box = el.getBoundingClientRect();
    const mine = badges.filter((b) => el.contains(b));
    const words = wordBoxes(el, mine);
    let hit: string | null = null;
    for (const badge of badges) {
      if (badge.contains(el)) continue;
      const inside = el.contains(badge);
      // A box that spans the whole control is a surface laid over it (a backdrop), not a badge.
      const b = badge.getBoundingClientRect();
      if (
        !inside &&
        b.left <= box.left &&
        b.top <= box.top &&
        b.right >= box.right &&
        b.bottom >= box.bottom
      )
        continue;
      for (const part of badge.getClientRects()) {
        for (const w of words) {
          const o = overlap(w, part);
          if (!o) continue;
          const x = o.left + o.width / 2;
          const y = o.top + o.height / 2;
          if (clippedAway(el, x, y)) continue;
          if (!inside) {
            // Outside the control: only where the hit test puts the badge over the words.
            const stack = doc.elementsFromPoint(x, y);
            const over = stack.findIndex((e) => badge === e || badge.contains(e));
            const under = stack.findIndex((e) => e === el || el.contains(e));
            if (over < 0 || (under >= 0 && under < over)) continue;
          }
          hit = nameOf(badge);
          break;
        }
        if (hit) break;
      }
      if (hit) break;
    }
    if (hit) {
      const txt = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
      // copy-ok: a layout debug line for tests, never shown
      out.push(`${nameOf(el)}: words under ${hit} "${txt}"`);
    }
  }
  return out;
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
