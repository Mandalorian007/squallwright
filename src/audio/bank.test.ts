import { validateSpec } from '@thunderclap-engine/engine/audio';
import { describe, expect, it } from 'vitest';
import { BANK, renderGroups } from './bank';

describe('sound bank', () => {
  it('every spec is valid', () => {
    for (const [name, d] of Object.entries(BANK)) {
      expect({ name, problems: validateSpec(d.spec) }).toEqual({ name, problems: [] });
    }
  });

  it('render groups cover every sound once, cues and battle sounds first', () => {
    const groups = renderGroups();
    const all = groups.flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual(Object.keys(BANK).sort());
    expect(groups[0]).toContain('ui.tap');
  });

  it('loops are loops and one-shots are short', () => {
    for (const [name, d] of Object.entries(BANK)) {
      if (name.startsWith('amb.') || name === 'music.drone' || name === 'music.pulse') {
        expect(d.spec.loop, name).toBeTruthy();
      } else {
        expect(d.spec.loop, name).toBeFalsy();
        expect(d.spec.duration, name).toBeLessThanOrEqual(6);
      }
    }
  });

  it('cues, music and the rest sit on their own buses', () => {
    for (const [name, d] of Object.entries(BANK)) {
      const want = name.startsWith('ui.') ? 'ui' : name.startsWith('music.') ? 'music' : 'sfx';
      expect(d.bus, name).toBe(want);
    }
  });
});
