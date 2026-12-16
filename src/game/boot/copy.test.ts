import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { familyOf, inAppBrowser, lostCopy, noGpuCopy, STILL_LOADING, WHERE } from './copy';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const ANDROID_WV =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36';

describe('familyOf', () => {
  it('knows iPhone, iPad as a Mac with touch, Android and the rest', () => {
    expect(familyOf(IPHONE, 5)).toBe('ios');
    expect(familyOf(IPAD_DESKTOP, 5)).toBe('ios');
    expect(familyOf(IPAD_DESKTOP, 0)).toBe('desktop');
    expect(familyOf(ANDROID, 5)).toBe('android');
  });
});

describe('inAppBrowser', () => {
  it('spots an Android web view and social apps, not the browsers themselves', () => {
    expect(inAppBrowser(ANDROID_WV)).toBe(true);
    expect(inAppBrowser(`${IPHONE} Instagram 300.0`)).toBe(true);
    expect(inAppBrowser(ANDROID)).toBe(false);
    expect(inAppBrowser(IPHONE)).toBe(false);
  });
});

describe('noGpuCopy', () => {
  it('names WebGPU and lists the visitor platform first, then the others', () => {
    const c = noGpuCopy('android');
    expect(c.heading).toBe('Squallwright needs WebGPU');
    expect(c.list).toEqual([WHERE.android, WHERE.ios, WHERE.desktop]);
    expect(c.list?.join(' ')).toMatch(/Safari/);
    expect(c.list?.join(' ')).toMatch(/Chrome/);
    expect(c.list?.join(' ')).toMatch(/Samsung Internet/);
    expect(c.footer).toEqual([]);
  });

  it('adds the in-app line and the details in small print', () => {
    const c = noGpuCopy('ios', { inApp: true, detail: 'no-adapter' });
    expect(c.list?.[0]).toBe(WHERE.ios);
    expect(c.footer).toEqual([
      'You opened this inside another app. Open the link in your browser.',
      'Details: no-adapter',
    ]);
  });

  it('is short', () => {
    for (const line of [...Object.values(WHERE), noGpuCopy('desktop').body[0] ?? '']) {
      expect(line.length).toBeLessThan(140);
    }
  });
});

describe('lostCopy', () => {
  it('says the run is saved', () => {
    expect(lostCopy().body.join(' ')).toMatch(/run is saved/);
    expect(lostCopy('gone').footer).toEqual(['Details: gone']);
  });
});

describe('index.html', () => {
  it('carries the same still-loading hint', () => {
    const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    expect(html).toContain(STILL_LOADING);
  });
});
