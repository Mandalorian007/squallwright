/**
 * Clipped text (polish7, critic6 P2-2): the layout check the e2e guard reads
 * (`window.__swOverflows`) used to see only text spilling out of a shell screen, so a line cut
 * by `overflow: hidden`, an ellipsis or a `line-clamp` passed. This finds those: every shown
 * element with text whose content is bigger than its box, whether its overflow clips it
 * (`hidden`, `clip`, an ellipsis, a line clamp) or lets it spill out over the box's edge (a
 * button's second line running out under it). Scrolling boxes (`auto`, `scroll`) are fine.
 *
 * It reads layout, so it is for tests and dev checks only: never per frame.
 */

const CLIPS = new Set(['hidden', 'clip']);
/** One line set tight (a display face at line-height 1) may overhang its box by this much. */
const SLOP_Y = 2;

/** Whether `el` or an ancestor is fully transparent (a banner faded out, still laid out). */
function transparent(el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    if (getComputedStyle(e).opacity === '0') return true;
  }
  return false;
}

/** A short name for an element: its classes, or its tag. */
function nameOf(el: Element): string {
  const c = typeof el.className === 'string' ? el.className.trim() : '';
  return c ? `.${c.split(/\s+/).join('.')}` : el.tagName.toLowerCase();
}

/**
 * Whether `el` still overflows with its absolutely placed descendants taken out: a badge set to
 * overhang its button's corner (the hero card's HP, an ability's damage, D-032 skin) widens the
 * scroll box but cuts no text.
 */
function overflowsInFlow(el: HTMLElement, x: boolean, y: number | null): boolean {
  const abs = [...el.querySelectorAll<HTMLElement>('*')].filter((d) => {
    const p = getComputedStyle(d).position;
    return p === 'absolute' || p === 'fixed';
  });
  if (abs.length === 0) return true;
  const was = abs.map((d) => d.style.display);
  for (const d of abs) d.style.display = 'none';
  const still =
    (x && el.scrollWidth > el.clientWidth + 1) ||
    (y !== null && el.scrollHeight > el.clientHeight + y);
  abs.forEach((d, i) => {
    d.style.display = was[i] ?? '';
  });
  return still;
}

/** Clipped text under `roots`, as `selector: text`. */
export function clippedText(roots: readonly ParentNode[]): string[] {
  const out: string[] = [];
  for (const root of roots) {
    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      if (el instanceof SVGElement) continue;
      // The board's juice (render/floaters: "-2", "SUNK!") is decoration that flies by on a
      // scale-and-rotate animation; read mid-flight it looks wider than its box, but it cuts nothing.
      if (el.closest('.sw-juice')) continue;
      const txt = el.textContent?.trim() ?? '';
      if (!txt) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const clampV = cs.getPropertyValue('-webkit-line-clamp');
      const clamp = clampV !== '' && clampV !== 'none';
      const clipX =
        CLIPS.has(cs.overflowX) || cs.textOverflow === 'ellipsis' || cs.overflowX === 'visible';
      const clipY = CLIPS.has(cs.overflowY) || clamp || cs.overflowY === 'visible';
      if (!clipX && !clipY) continue;
      if (cs.display === 'inline' || cs.display === 'contents') continue;
      if (el.clientWidth === 0 && el.clientHeight === 0) continue;
      if (el.getClientRects().length === 0) continue;
      // A one-line box (nowrap) only clips across; down, its tight line box is not a cut.
      const oneLine = cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre';
      const overX = clipX && el.scrollWidth > el.clientWidth + 1;
      // Text that may spill (overflow visible) counts only past half a line: a display face set
      // tighter than its glyphs (line-height 0.95) overhangs by a few px, a second line by one.
      const cutsY = CLIPS.has(cs.overflowY) || clamp;
      const slopY = cutsY ? SLOP_Y : Math.max(SLOP_Y, 0.5 * Number.parseFloat(cs.fontSize));
      const overY = clipY && !oneLine && el.scrollHeight > el.clientHeight + slopY;
      if (
        (overX || overY) &&
        !transparent(el) &&
        overflowsInFlow(el, overX, overY && !oneLine ? slopY : null)
      ) {
        const how = CLIPS.has(overY ? cs.overflowY : cs.overflowX) || clamp ? 'clipped' : 'spills';
        const axis = overX ? 'across' : 'down';
        out.push(`${nameOf(el)}: ${how} ${axis} "${txt.slice(0, 40)}"`);
      }
    }
  }
  return out;
}
