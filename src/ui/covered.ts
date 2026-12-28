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

/**
 * title36 (panel23k-b #1: the title's 🔥 streak badge drew over How to play, Settings, Records and
 * Battles at every size, and nothing noticed, because the badge lets taps through, so a hit test
 * finds the panel under it). Anything shown that paints and is drawn over an open panel's card
 * is named here. The browser's hit test can't order an element that lets taps through (or sits
 * in an inert screen), so the paint order is worked out from the stacking contexts instead.
 *
 * Only the panel's own layer is read: a later layer (the toasts) is above by design. Something
 * that spans the whole card (a full-screen story or intro card) is a surface laid over the panel,
 * not a decoration on it.
 */

/** Whether `el` makes a stacking context of its own (the cases this game's styles use). */
function stacks(el: Element, cs: CSSStyleDeclaration): boolean {
  if (cs.position === 'fixed' || cs.position === 'sticky') return true;
  if (cs.zIndex !== 'auto') {
    if (cs.position !== 'static') return true;
    const p = el.parentElement ? getComputedStyle(el.parentElement).display : '';
    if (/flex|grid/.test(p)) return true;
  }
  return (
    Number(cs.opacity) < 1 ||
    cs.transform !== 'none' ||
    cs.filter !== 'none' ||
    cs.isolation === 'isolate' ||
    cs.mixBlendMode !== 'normal' ||
    /paint|layout|strict|content/.test(cs.contain)
  );
}

/**
 * Where `el` paints within the stacking context `ctx` (an ancestor): the child of `ctx`'s
 * painting order it is drawn with, and that child's z (non-positioned in-flow content at -0.5,
 * under every positioned z 0).
 */
function paintSlot(el: Element, ctx: Element): { by: Element; z: number } {
  let ctxChild: Element | null = null;
  let positioned: Element | null = null;
  for (let e: Element | null = el; e && e !== ctx; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (stacks(e, cs)) ctxChild = e;
    else if (cs.position !== 'static') positioned = e;
  }
  if (ctxChild) {
    const z = Number.parseInt(getComputedStyle(ctxChild).zIndex, 10);
    return { by: ctxChild, z: Number.isFinite(z) ? z : 0 };
  }
  return positioned ? { by: positioned, z: 0 } : { by: el, z: -0.5 };
}

/** Whether `a` is painted above `b` inside the stacking context `ctx` that holds both. */
function paintsAbove(a: Element, b: Element, ctx: Element): boolean {
  const sa = paintSlot(a, ctx);
  const sb = paintSlot(b, ctx);
  if (sa.z !== sb.z) return sa.z > sb.z;
  if (sa.by === sb.by) return false;
  // Same z: later in the tree paints later.
  return (sb.by.compareDocumentPosition(sa.by) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

/** Whether `el` is shown (no hidden, transparent or invisible ancestor). */
function shown(el: HTMLElement): boolean {
  if (el.closest('[hidden]') || el.getClientRects().length === 0) return false;
  for (let e: Element | null = el; e; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || Number(cs.opacity) === 0) return false;
  }
  return getComputedStyle(el).visibility !== 'hidden';
}

/**
 * Whether the point is cut away by an ancestor of `el` that clips it. A fixed element (or one
 * inside one) escapes its ancestors' overflow, up to one that holds fixed boxes (a transform, a
 * filter or paint containment).
 */
function clippedFor(el: Element, x: number, y: number): boolean {
  let fixed = getComputedStyle(el).position === 'fixed';
  for (let e = el.parentElement; e; e = e.parentElement) {
    const cs = getComputedStyle(e);
    const holds =
      cs.transform !== 'none' || cs.filter !== 'none' || /paint|strict|content/.test(cs.contain);
    if (fixed && !holds) {
      if (cs.position === 'fixed') fixed = true;
      continue;
    }
    fixed = cs.position === 'fixed';
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const r = e.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return true;
  }
  return false;
}

/** Whether `el` paints something of its own: a box, or words straight inside it. */
function paintsSelf(el: HTMLElement): boolean {
  if (paintsBox(el, getComputedStyle(el))) return true;
  return [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
}

/** Elements drawn over an open panel's card, as `name: drawn over panel name "text"`. */
export function coveredPanels(doc: Document = document): string[] {
  const out: string[] = [];
  for (const host of doc.querySelectorAll<HTMLElement>('.tc-panel-host')) {
    const layer = host.closest('.tc-layer') ?? host.parentElement;
    if (!layer || !shown(host)) continue;
    const cards = [...host.querySelectorAll<HTMLElement>('.tc-panel')].filter(shown);
    if (cards.length === 0) continue;
    const named: HTMLElement[] = [];
    for (const el of layer.querySelectorAll<HTMLElement>('*')) {
      // One line per decoration: its own parts (the flame in the badge) go with it.
      if (named.some((n) => n.contains(el))) continue;
      if (el.closest('.tc-panel-host') || el.closest('.sw-party') || el.contains(host)) continue;
      if (!paintsSelf(el) || !shown(el)) continue;
      const parts = [...el.getClientRects()];
      let hit: HTMLElement | null = null;
      for (const card of cards) {
        const c = card.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        if (b.left <= c.left && b.top <= c.top && b.right >= c.right && b.bottom >= c.bottom)
          continue;
        const over = parts.some((p) => {
          const o = overlap(p, c);
          return o != null && !clippedFor(el, o.left + o.width / 2, o.top + o.height / 2);
        });
        if (over && paintsAbove(el, card, layer)) {
          hit = card;
          break;
        }
      }
      if (!hit) continue;
      named.push(el);
      const panel = hit.querySelector<HTMLElement>('[data-testid]') ?? hit;
      const txt = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
      // copy-ok: a layout debug line for tests, never shown
      out.push(`${nameOf(el)}: drawn over panel ${nameOf(panel)} "${txt}"`);
    }
  }
  return out;
}
