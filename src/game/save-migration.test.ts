import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { migrateSaveKeys, SAVE_GAME } from './save-migration';

const OLD = `thunderclap:${['storm', 'wright'].join('')}:`;
const NEW = `thunderclap:${SAVE_GAME}:`;
const SLOTS = ['run', 'run:meta', 'run:backup', 'daily', 'tutorial', 'hud', 'boot', 'audio'];

describe('migrateSaveKeys', () => {
  it('moves every old slot and sidecar to the new name', () => {
    const s = new MemoryStorage();
    for (const slot of SLOTS) s.setItem(OLD + slot, `v:${slot}`);
    s.setItem('thunderclap:other-game:run', 'keep');
    const moved = migrateSaveKeys(s);
    expect(moved.sort()).toEqual(SLOTS.map((x) => OLD + x).sort());
    for (const slot of SLOTS) {
      expect(s.getItem(NEW + slot)).toBe(`v:${slot}`);
      expect(s.getItem(OLD + slot)).toBeNull();
    }
    expect(s.getItem('thunderclap:other-game:run')).toBe('keep');
  });

  it('keeps a new slot that already has data and drops the old one', () => {
    const s = new MemoryStorage();
    s.setItem(OLD + 'run', 'old');
    s.setItem(NEW + 'run', 'new');
    migrateSaveKeys(s);
    expect(s.getItem(NEW + 'run')).toBe('new');
    expect(s.getItem(OLD + 'run')).toBeNull();
  });

  it('is a no-op the second time and without storage', () => {
    const s = new MemoryStorage();
    s.setItem(OLD + 'daily', 'd');
    migrateSaveKeys(s);
    expect(migrateSaveKeys(s)).toEqual([]);
    expect(s.getItem(NEW + 'daily')).toBe('d');
    expect(migrateSaveKeys(null)).toEqual([]);
  });

  it('keeps the old key when the write fails', () => {
    const s = new MemoryStorage();
    s.setItem(OLD + 'hud', 'h');
    const set = s.setItem.bind(s);
    s.setItem = (k: string, v: string) => {
      if (k.startsWith(NEW)) throw new Error('quota');
      set(k, v);
    };
    expect(migrateSaveKeys(s)).toEqual([]);
    expect(s.getItem(OLD + 'hud')).toBe('h');
  });
});
