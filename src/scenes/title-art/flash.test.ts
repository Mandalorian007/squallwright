import { measureFlashes } from '@game/game/a11y/flash';
import { describe, expect, it } from 'vitest';
import { FLASH_GAP as BATTLE_GAP } from '../../fx/flash';
import { FLASH_DECAY, FLASH_GAP, FlashGovernor, STRIKES, StrikeClock } from './flash';

const DT = 1 / 60;

describe('FlashGovernor', () => {
  it('drops a trigger inside the gap and allows one after it', () => {
    const g = new FlashGovernor();
    expect(g.trigger(1)).toBe(true);
    g.update(FLASH_GAP * 0.5);
    expect(g.trigger(1)).toBe(false);
    g.update(FLASH_GAP * 0.6);
    expect(g.trigger(1)).toBe(true);
    expect(g.onsets).toBe(2);
  });

  it('uses the same gap as the battle governor (D-026)', () => {
    expect(FLASH_GAP).toBe(BATTLE_GAP);
    expect(FLASH_GAP).toBe(0.5);
  });

  it('never starts more than two flashes in any second, even when hammered', () => {
    const g = new FlashGovernor();
    const onsets: number[] = [];
    for (let i = 0; i < 600; i++) {
      if (g.trigger(1)) onsets.push(i * DT);
      g.update(DT);
    }
    for (let i = 0; i + 2 < onsets.length; i++) {
      expect(onsets[i + 2] - onsets[i]).toBeGreaterThan(1);
    }
  });

  it('decays monotonically to zero within FLASH_DECAY', () => {
    const g = new FlashGovernor();
    g.trigger(0.8);
    let last = g.value;
    for (let t = 0; t < FLASH_DECAY + 0.1; t += DT) {
      g.update(DT);
      expect(g.value).toBeLessThanOrEqual(last);
      last = g.value;
    }
    expect(g.value).toBe(0);
  });
});

describe('StrikeClock', () => {
  it('first strike lands on time and strikes are at least FLASH_GAP apart', () => {
    const c = new StrikeClock(7);
    const at: number[] = [];
    for (let i = 0; i < 60 * 600; i++) if (c.step(DT)) at.push(i * DT);
    expect(at[0]).toBeCloseTo(STRIKES.first, 1);
    expect(at.length).toBeGreaterThan(60);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(FLASH_GAP);
  });

  it('is deterministic for a seed', () => {
    const a = new StrikeClock(3);
    const b = new StrikeClock(3);
    for (let i = 0; i < 2000; i++) expect(a.step(DT)).toBe(b.step(DT));
  });
});

describe('the clock driving the governor', () => {
  it('passes WCAG 2.3.1 on the sky flash trace over ten minutes', () => {
    const c = new StrikeClock(11);
    const g = new FlashGovernor();
    const t: number[] = [];
    const lum: number[] = [];
    for (let i = 0; i < 60 * 600; i++) {
      if (c.step(DT)) g.trigger(1);
      g.update(DT);
      t.push(i * DT);
      lum.push(0.05 + 0.5 * g.value);
    }
    const r = measureFlashes(t, lum);
    expect(r.passes).toBe(true);
    expect(r.maxPerSecond).toBeLessThanOrEqual(2);
  });
});
