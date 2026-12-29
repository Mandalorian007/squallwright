// @vitest-environment happy-dom
// ipad37: the layout report named an off-screen SVG star by `className.split`, which an SVG's
// className (an SVGAnimatedString) does not have, so the report threw instead of reporting.
import { describe, expect, it } from 'vitest';
import { classSelector, textOverflows } from './dev';

describe('classSelector', () => {
  it('reads HTML and SVG classes alike', () => {
    const div = document.createElement('div');
    div.className = 'sw-run__win  sw-run__in';
    expect(classSelector(div)).toBe('.sw-run__win.sw-run__in');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'sw-ico');
    expect(classSelector(svg)).toBe('.sw-ico');
    expect(classSelector(document.createElement('span'))).toBe('.');
  });

  it('lets the text report walk a screen that holds an SVG', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div class="sw-screen"><svg class="sw-star"><path d="M0 0"/></svg></div>';
    document.body.append(root);
    expect(() => textOverflows(root)).not.toThrow();
    root.remove();
  });
});
