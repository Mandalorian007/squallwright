/**
 * The player's text size and motion choice, for every stylesheet on the page (settings20).
 *
 * The game's screens inject their own `<style>` sheets into `<head>` with font sizes in px and
 * `@media (prefers-reduced-motion: reduce)` blocks. Rather than teach each one about settings,
 * `installCssPrefs` watches `<head>` and, for each sheet as it arrives:
 *   - passes it once through the engine's `scaleFontSizes`, so each `font-size: Npx` follows
 *     `--tc-text-scale` on the root (1 at normal: the page renders exactly as before);
 *   - points its reduced-motion media rules at the in-game choice: `auto` keeps the OS query,
 *     `reduce` makes them always match, `full` never.
 * `setTextScale` and `setCssMotion` then flip the whole page live. Only `<head>` is watched (one
 * mutation per new sheet, nothing per frame).
 */
import { scaleFontSizes, TEXT_SCALE_VAR } from '@thunderclap-engine/engine/ui';

/** The engine's text floor variable (engine ui/text-scale, not exported by name). */
const TEXT_MIN_VAR = '--tc-text-min';

import type { MotionChoice } from './motion';

const REDUCE_Q = /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/g;
const ALWAYS = '(min-width: 0px)';
const NEVER = '(max-width: 0px)';

/** A media query with its reduced-motion test pointed at `choice`. Pure. */
export function motionMedia(original: string, choice: MotionChoice): string {
  if (choice === 'auto') return original;
  return original.replace(REDUCE_Q, choice === 'reduce' ? ALWAYS : NEVER);
}

interface PageState {
  motion: MotionChoice;
  /** The text each sheet held after we scaled it, so a sheet is scaled once. */
  scaled: WeakMap<HTMLStyleElement, string>;
  /** Each reduced-motion media rule's own query, before any choice. */
  media: WeakMap<CSSMediaRule, string>;
  observer: MutationObserver | null;
}

const pages = new WeakMap<Document, PageState>();

function stateOf(doc: Document): PageState {
  let s = pages.get(doc);
  if (!s) {
    s = { motion: 'auto', scaled: new WeakMap(), media: new WeakMap(), observer: null };
    pages.set(doc, s);
  }
  return s;
}

function eachMediaRule(rules: CSSRuleList | undefined, fn: (r: CSSMediaRule) => void): void {
  if (!rules) return;
  for (const r of Array.from(rules)) {
    const m = r as CSSMediaRule;
    if (m.media && typeof m.media.mediaText === 'string') fn(m);
    const nested = (r as CSSGroupingRule).cssRules;
    if (nested) eachMediaRule(nested, fn);
  }
}

function pointSheet(st: PageState, el: HTMLStyleElement): void {
  let rules: CSSRuleList | undefined;
  try {
    rules = el.sheet?.cssRules;
  } catch {
    return;
  }
  eachMediaRule(rules, (rule) => {
    let original = st.media.get(rule);
    if (original === undefined) {
      original = rule.media.mediaText;
      if (!REDUCE_Q.test(original)) return;
      REDUCE_Q.lastIndex = 0;
      st.media.set(rule, original);
    }
    const want = motionMedia(original, st.motion);
    if (rule.media.mediaText !== want) rule.media.mediaText = want;
  });
}

/**
 * The engine's rewrite, with its `--tc-text-min` floor swapped for our own `--sw-text-floor`.
 * The engine layout sets its floor on its root for the form factor (12 px or so on a phone), and
 * the HUD's 11 px landscape labels must stay as drawn at normal size, so ours is 0 unless a
 * subtree sets it: at scale 1 every size is exactly what it was. fix26b sets it to 15 px on the
 * battle chrome at Larger (carnival.ts), which is capped at 110 % (D-086), so no capped label
 * there reads smaller than about 15 px.
 */
export function scaleCss(css: string): string {
  return scaleClamps(scaleFontSizes(css)).replaceAll(
    `var(${TEXT_MIN_VAR}, 0px)`,
    `var(${TEXT_FLOOR_VAR}, 0px)`,
  );
}

/** Fluid sizes up to this many px (a clamp's top) are body text and scale with the text size. */
const BODY_CLAMP_PX = 30;
const CLAMP_SIZE =
  /font-size:\s*(clamp\(\s*[\d.]+px\s*,[^,()]+(?:\([^()]*\))?[^,()]*,\s*([\d.]+)px\s*\))/g;

/**
 * fix26b (panel23d #3): `font-size: clamp(13px, 2.8vmin, 18px)` (the run screens, the result
 * lines) never followed the text size, so Larger left them at 13 px. A body-size clamp is
 * multiplied by `--tc-text-scale` (1 at Normal: unchanged); a display clamp (top over 30 px) is
 * already big and stays as drawn, as the engine does for display px.
 */
function scaleClamps(css: string): string {
  return css.replace(CLAMP_SIZE, (m, clamp: string, top: string) =>
    Number(top) > BODY_CLAMP_PX ? m : `font-size: calc(${clamp} * var(${TEXT_SCALE_VAR}, 1))`,
  );
}

/** The game's own text floor (CSS px); unset means 0. */
export const TEXT_FLOOR_VAR = '--sw-text-floor';

function processSheet(st: PageState, el: HTMLStyleElement): void {
  const text = el.textContent ?? '';
  if (st.scaled.get(el) !== text) {
    const next = scaleCss(text);
    st.scaled.set(el, next);
    if (next !== text) el.textContent = next;
  }
  pointSheet(st, el);
}

function processAll(doc: Document, st: PageState): void {
  for (const el of Array.from(doc.querySelectorAll('style'))) processSheet(st, el);
}

const LARGE_TEXT_STYLE_ID = 'sw-text-prefs-style';
/**
 * Exceptions to large text. The upright dock's ability card sits in a lane of fixed height and
 * clamps its line to three rows, so that line keeps its normal size (its title still grows).
 * calc() keeps the font scaling off these declarations.
 */
const LARGE_TEXT_CSS = `:root[data-sw-text] .tc-region[data-region="cardLane"] > .sw-kit .sw-kit__line {
  font-size: calc(11.5px); }`;

/** Start watching the page's stylesheets (idempotent). */
export function installCssPrefs(doc: Document): void {
  const st = stateOf(doc);
  if (doc.head && !doc.getElementById(LARGE_TEXT_STYLE_ID)) {
    const el = doc.createElement('style');
    el.id = LARGE_TEXT_STYLE_ID;
    el.textContent = LARGE_TEXT_CSS;
    doc.head.append(el);
  }
  processAll(doc, st);
  if (st.observer || typeof MutationObserver === 'undefined' || !doc.head) return;
  st.observer = new MutationObserver((records) => {
    for (const r of records) {
      const target = r.target as Node;
      if (target.nodeName === 'STYLE') processSheet(st, target as HTMLStyleElement);
      for (const n of Array.from(r.addedNodes)) {
        if (n.nodeName === 'STYLE') processSheet(st, n as HTMLStyleElement);
      }
    }
  });
  st.observer.observe(doc.head, { childList: true, subtree: true });
}

/** Point every reduced-motion rule on the page at `choice`, and mark the root for tests. */
export function setCssMotion(doc: Document, choice: MotionChoice): void {
  const st = stateOf(doc);
  st.motion = choice;
  doc.documentElement.dataset.swMotion = choice;
  for (const el of Array.from(doc.querySelectorAll('style'))) pointSheet(st, el);
}

/** Set the text scale (1 = normal) on the root, where every scaled font size reads it. */
export function setTextScale(doc: Document, scale: number): void {
  const root = doc.documentElement;
  root.style.setProperty(TEXT_SCALE_VAR, String(scale));
  if (scale === 1) delete root.dataset.swText;
  else root.dataset.swText = String(Math.round(scale * 100));
}
