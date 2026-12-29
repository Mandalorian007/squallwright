/**
 * Words cut in two (es37, panel23l-b #1): a box set to `overflow-wrap: anywhere` (or
 * `word-break: break-all`) never spills, so the clip check passes, but a narrow one breaks a word
 * across lines: "Juncale / s", "La / Compue / rta" in the Battles list at 360 px, Spanish, Larger
 * text. This finds those: each word of shown text whose letters land on more than one line.
 *
 * A word is a run of letters and digits between spaces and the marks a browser may always break
 * after (a hyphen, a dash, a slash, a middle dot). A box that hyphenates (`hyphens: auto`) is
 * left alone: its break draws a hyphen, which reads as one. It reads layout, so it is for tests
 * and dev checks only: never per frame.
 */

/** Runs of text a line may not break inside without cutting a word. */
const WORD = /[^\s\-\u00ad\u2010-\u2015/·|]{2,}/gu;

/** Whether `el` or an ancestor is hidden or fully transparent (laid out, but not seen). */
function unseen(el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return true;
  }
  return false;
}

/** A short name for an element: its classes, or its tag. */
function nameOf(el: Element): string {
  const c = typeof el.className === 'string' ? el.className.trim() : '';
  return c ? `.${c.split(/\s+/).join('.')}` : el.tagName.toLowerCase();
}

/**
 * How many lines `rects` (one word's boxes) sit on: boxes whose tops differ by more than half
 * the font size are on different lines (a bold run, an emoji, sit a px or two apart).
 */
export function linesOf(rects: readonly { top: number; width: number }[], fontPx: number): number {
  const tops: number[] = [];
  for (const r of rects) {
    if (r.width <= 0) continue;
    if (!tops.some((t) => Math.abs(t - r.top) <= fontPx / 2)) tops.push(r.top);
  }
  return tops.length;
}

/**
 * How large `el` is drawn against its layout size (a transform's scale: the board's floor labels
 * are a 100 px box scaled to their tile), so line spacing is read in screen px. 1 when unscaled.
 */
export function drawnScale(el: Element): number {
  const h = (el as HTMLElement).offsetHeight;
  if (!(h > 0)) return 1;
  const r = el.getBoundingClientRect().height;
  return r > 0 ? r / h : 1;
}

/** The words of `text`, with where each starts. */
export function wordsOf(text: string): { word: string; at: number }[] {
  const out: { word: string; at: number }[] = [];
  for (const m of text.matchAll(WORD)) out.push({ word: m[0], at: m.index ?? 0 });
  return out;
}

/** Words broken across lines under `roots`, as `selector: breaks "word"`. */
export function midWordBreaks(roots: readonly ParentNode[]): string[] {
  const out: string[] = [];
  for (const root of roots) {
    const doc = (root as Node).ownerDocument ?? (root as Document);
    const walk = doc.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
    const range = doc.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      const text = n.textContent ?? '';
      if (!el || !text.trim() || el instanceof SVGElement) continue;
      // Juice flies by. cap38: the board's badges are checked too (a spawn label broke
      // "AHOGADO / S"); its words are scaled to their tile, so lines are told apart on screen.
      if (el.closest('.sw-juice, .sw-sr')) continue;
      if (el.getClientRects().length === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.hyphens === 'auto' || cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre') continue;
      const font = (Number.parseFloat(cs.fontSize) || 16) * drawnScale(el);
      let seen: boolean | null = null;
      for (const { word, at } of wordsOf(text)) {
        range.setStart(n, at);
        range.setEnd(n, at + word.length);
        if (linesOf([...range.getClientRects()], font) < 2) continue;
        seen ??= !unseen(el);
        if (!seen) break;
        out.push(`${nameOf(el)}: breaks "${word}"`); // copy-ok: a dev layout report
      }
    }
    range.detach();
  }
  return out;
}
