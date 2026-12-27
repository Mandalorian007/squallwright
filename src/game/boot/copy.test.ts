import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../content/copy';
import {
  cleanDetail,
  familyOf,
  inAppBrowser,
  lostCopy,
  noGpuCopy,
  STILL_LOADING,
  TRY,
  WHERE,
} from './copy';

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
    expect(c.heading).toBe(t('boot.noGpu.heading'));
    expect(c.list).toEqual([WHERE.android, WHERE.ios, WHERE.desktop]);
    expect(c.list).toEqual([t('boot.where.android'), t('boot.where.ios'), t('boot.where.desktop')]);
    expect(c.footer).toEqual([]);
  });

  it('adds the in-app line and the details in small print', () => {
    const c = noGpuCopy('ios', { inApp: true, detail: 'no-adapter' });
    expect(c.list?.[0]).toBe(WHERE.ios);
    expect(c.footer).toEqual([t('boot.inApp'), t('boot.details', { detail: 'no-adapter' })]);
  });

  it('is short', () => {
    for (const line of [...Object.values(WHERE), noGpuCopy('desktop').body[0] ?? '']) {
      expect(line.length).toBeLessThan(140);
    }
  });
});

describe('cleanDetail (harden5 P2.6)', () => {
  it('says "Error:" once at most', () => {
    expect(cleanDetail('Error: OperationError: device creation failed')).toBe(
      'OperationError: device creation failed',
    );
    expect(cleanDetail('Error: Error: refused')).toBe('Error: refused');
    expect(cleanDetail('Error: refused by the test')).toBe('Error: refused by the test');
    expect(cleanDetail('no-adapter')).toBe('no-adapter');
    expect(noGpuCopy('desktop', { detail: 'Error: OperationError: x' }).footer).toEqual([
      t('boot.details', { detail: 'OperationError: x' }),
    ]);
    for (const d of ['Error: OperationError: x', 'Error: Error: y', 'Error: z']) {
      expect(cleanDetail(d).match(/Error:/g)?.length ?? 0).toBeLessThanOrEqual(1);
    }
  });

  it('tells each platform what to try: update, switch it on, Try again', () => {
    for (const f of ['ios', 'android', 'desktop'] as const) {
      const c = noGpuCopy(f);
      expect(c.body).toContain(TRY[f]);
      // It names the button the screen shows.
      expect(TRY[f]).toContain(t('boot.tryAgain'));
      expect(TRY[f].length).toBeLessThan(140);
    }
  });
});

describe('lostCopy', () => {
  it('says the run is saved', () => {
    expect(lostCopy().body).toContain(t('boot.lost.body'));
    expect(lostCopy('gone').footer).toEqual([t('boot.details', { detail: 'gone' })]);
  });
});

describe('index.html', () => {
  it('carries the same still-loading hint', () => {
    const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    // index.html is static, so it bakes the shipped table's line: read that file itself.
    const raw = JSON.parse(
      readFileSync(new URL('../../content/data/text.json', import.meta.url), 'utf8'),
    ) as { boot: { stillLoading: string } };
    expect(html).toContain(raw.boot.stillLoading);
    expect(STILL_LOADING).toBe(t('boot.stillLoading'));
  });
});
