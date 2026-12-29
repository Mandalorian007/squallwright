// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ownTap } from './settings';

/** edge36 (D-108): a tap that goes down and up on one button acts on that button. */
describe('ownTap', () => {
  let now = 1000;
  let list: HTMLElement;
  let a: HTMLButtonElement;
  let b: HTMLButtonElement;
  let row: HTMLElement;
  let hits: string[];

  beforeEach(() => {
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    hits = [];
    list = document.createElement('div');
    a = document.createElement('button');
    b = document.createElement('button');
    row = document.createElement('div');
    a.addEventListener('click', () => hits.push('a'));
    b.addEventListener('click', () => hits.push('b'));
    row.addEventListener('click', () => hits.push('row'));
    list.append(a, b, row);
    document.body.append(list);
    ownTap(list);
  });

  afterEach(() => {
    list.remove();
    vi.restoreAllMocks();
  });

  const pointer = (el: Element, type: 'pointerdown' | 'pointerup', pointerId = 1) =>
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId }));

  /** A click as the browser sends it after a touch: trusted (happy-dom has no isTrusted). */
  const trustedClick = (el: Element) => {
    const e = new MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'isTrusted', { value: true });
    el.dispatchEvent(e);
  };

  it('gives a stray click to the button the finger went down and up on', () => {
    pointer(a, 'pointerdown');
    pointer(a, 'pointerup');
    now += 100;
    trustedClick(row);
    expect(hits).toEqual(['a']);
  });

  it('gives a click on a neighbour button to the tapped one, once', () => {
    pointer(a, 'pointerdown');
    pointer(a, 'pointerup');
    trustedClick(b);
    trustedClick(b);
    expect(hits).toEqual(['a', 'b']);
  });

  it('leaves a click on the tapped button alone', () => {
    pointer(a, 'pointerdown');
    pointer(a, 'pointerup');
    trustedClick(a);
    expect(hits).toEqual(['a']);
  });

  it('does not redirect a click that comes more than 700 ms after the lift', () => {
    pointer(a, 'pointerdown');
    pointer(a, 'pointerup');
    now += 701;
    trustedClick(row);
    expect(hits).toEqual(['row']);
  });

  it('still redirects at exactly 700 ms', () => {
    pointer(a, 'pointerdown');
    pointer(a, 'pointerup');
    now += 700;
    trustedClick(row);
    expect(hits).toEqual(['a']);
  });

  it('does not redirect when down and up were on different buttons', () => {
    pointer(a, 'pointerdown');
    pointer(b, 'pointerup');
    trustedClick(row);
    expect(hits).toEqual(['row']);
  });

  it('does not redirect when down and up were different pointers', () => {
    pointer(a, 'pointerdown', 1);
    pointer(a, 'pointerup', 2);
    trustedClick(row);
    expect(hits).toEqual(['row']);
  });

  it('does not redirect after a pointercancel', () => {
    pointer(a, 'pointerdown');
    a.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 }));
    pointer(a, 'pointerup');
    trustedClick(row);
    expect(hits).toEqual(['row']);
  });

  it('passes untrusted (scripted, keyboard-like) clicks straight through', () => {
    pointer(a, 'pointerdown');
    pointer(a, 'pointerup');
    row.click();
    expect(hits).toEqual(['row']);
  });
});
