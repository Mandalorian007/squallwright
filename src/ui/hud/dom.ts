/**
 * Cached DOM writes (`text`, `flag`, `attr`, `show`, `disable`): each writes only on change, so
 * `update(dt)` and `render()` stay cheap. Also `INSPECT_MIN`, the inspect card's least height.
 */

export function text(el: Element, s: string): void {
  if (el.textContent !== s) el.textContent = s;
}
/** The least height the inspect card takes under the storm-glass before it moves right (hud5). */
export const INSPECT_MIN = 96;

export function flag(el: HTMLElement | SVGElement, name: string, on: boolean): void {
  if (on !== el.hasAttribute(`data-${name}`)) el.toggleAttribute(`data-${name}`, on);
}
export function attr(el: Element, name: string, v: string | null): void {
  if (v === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== v) el.setAttribute(name, v);
}
export function show(el: HTMLElement, on: boolean): void {
  if (el.hidden === on) el.hidden = !on;
}
export function disable(el: HTMLButtonElement, off: boolean): void {
  if (el.disabled !== off) el.disabled = off;
}
