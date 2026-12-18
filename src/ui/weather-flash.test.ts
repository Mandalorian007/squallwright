// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLASH_MS, flashWeatherChip, weatherChanged, weatherRibbonText } from './weather-flash';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('weather change (refine3 #7)', () => {
  it('counts only a swap of kind, not the first card or a redraw of the same kind', () => {
    expect(weatherChanged(null, 'rain')).toBe(false);
    expect(weatherChanged('rain', 'rain')).toBe(false);
    expect(weatherChanged('rain', 'gust')).toBe(true);
    expect(weatherChanged('frost', null)).toBe(false);
  });

  it('names the new weather in player words', () => {
    expect(weatherRibbonText('gust')).toBe('Now: Wind');
    expect(weatherRibbonText('frost')).toBe('Now: Frost');
  });

  it('marks the chip for a beat, then lets it go', () => {
    vi.useFakeTimers();
    expect(flashWeatherChip(document)).toBeNull();
    const chip = document.createElement('button');
    chip.className = 'sw-alm';
    document.body.append(chip);
    expect(flashWeatherChip(document)).toBe(chip);
    expect(chip.hasAttribute('data-swap')).toBe(true);
    vi.advanceTimersByTime(FLASH_MS + 10);
    expect(chip.hasAttribute('data-swap')).toBe(false);
  });
});
