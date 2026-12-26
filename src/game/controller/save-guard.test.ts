// crash20: a save the game can't use is backed up, the slot starts fresh, the title is told once,
// and nothing throws. Plus the versioned payload migration.
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it, vi } from 'vitest';
import { createFakeRules, fakeBattleState } from './fake-rules';
import {
  createRunSave,
  migrate,
  resume,
  SAVE_MIGRATIONS,
  SAVE_VERSION,
  type SaveData,
  type SaveMigration,
  takeLostSave,
  writeSave,
} from './save';

const KEY = 'thunderclap:squallwright:run';
/** The engine's backup of bytes it can't parse, and the game's of a payload it can't use. */
const ENGINE_BACKUP = `${KEY}:backup`;
const GAME_BACKUP = 'thunderclap:squallwright:run-backup';
const backupOf = (storage: MemoryStorage) =>
  storage.getItem(GAME_BACKUP) ?? storage.getItem(ENGINE_BACKUP);
const open = (storage: MemoryStorage) =>
  createRunSave({ storage, debounceMs: 0, autoFlush: false });
const envelope = (d: unknown, v = 1) => JSON.stringify({ v, t: 0, d });
const state = () => fakeBattleState(createFakeRules(), 'guard');

/** Boot as main.ts does: open, resume, ask whether the save was lost. */
function boot(raw: string | null) {
  const storage = new MemoryStorage();
  if (raw !== null) storage.setItem(KEY, raw);
  const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const save = open(storage);
  const back = resume(save, { warn: () => {} });
  const lost = takeLostSave(save);
  spy.mockRestore();
  return { storage, save, back, lost };
}

describe('a save the game cannot use', () => {
  const cases: [string, string][] = [
    ['garbage', '\u0000{{ not json at all'],
    ['an empty string', ''],
    ['an old payload version', envelope({ version: 0, state: state() })],
    ['a future payload version', envelope({ version: SAVE_VERSION + 1, state: state() })],
    ['a future state version', envelope({ version: 1, state: { ...state(), version: 2 } })],
    ['a future envelope', envelope({ version: 1, state: state() }, 99)],
    ['not a game state', envelope({ version: 1, state: { version: 1, run: null, battle: null } })],
  ];
  for (const [name, raw] of cases) {
    it(`${name}: backed up, started fresh, told once, never thrown`, () => {
      const { storage, save, back, lost } = boot(raw);
      expect(back).toBeNull();
      expect(lost).toBe(true);
      // The bad bytes (or the payload) are kept beside the slot.
      expect(backupOf(storage)).not.toBeNull();
      // The slot itself is fresh: nothing to continue, writable again.
      expect(save.get().state).toBeNull();
      expect(writeSave(save, state())).toBe(true);
      // The notice is once per page.
      expect(takeLostSave(save)).toBe(false);
    });
  }

  it('a payload dropped by resume keeps the payload in the backup', () => {
    const s = state();
    const { storage } = boot(envelope({ version: SAVE_VERSION + 1, state: s }));
    const kept = JSON.parse(storage.getItem(GAME_BACKUP) ?? 'null') as { d: { data: SaveData } };
    expect(kept.d.data.version).toBe(SAVE_VERSION + 1);
    expect(kept.d.data.state).toEqual(s);
  });

  it('a good save, or none, is not lost', () => {
    expect(boot(null).lost).toBe(false);
    const good = boot(envelope({ version: 1, state: state() }));
    expect(good.lost).toBe(false);
    expect(good.back).not.toBeNull();
    expect(backupOf(good.storage)).toBeNull();
  });

  it('storage with no room still starts fresh without a throw', () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, envelope({ version: 9, state: state() }));
    const save = open(storage);
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => resume(save, { warn: () => {} })).not.toThrow();
    expect(takeLostSave(save)).toBe(true);
    vi.restoreAllMocks();
  });
});

describe('migrate', () => {
  const s = state();
  it('has no steps while v1 is the only version', () => {
    expect(SAVE_VERSION).toBe(1);
    expect(Object.keys(SAVE_MIGRATIONS)).toEqual([]);
  });

  it('passes the current version through', () => {
    const d = { version: SAVE_VERSION, state: s };
    expect(migrate(d)).toBe(d);
  });

  it('refuses a future version, a nonsense one, and an old one with no step', () => {
    expect(migrate({ version: SAVE_VERSION + 1, state: s })).toBeNull();
    expect(migrate({ version: 0, state: s })).toBeNull();
    expect(migrate({ version: 1.5, state: s })).toBeNull();
    expect(migrate({ version: 1, state: s }, {}, 2)).toBeNull();
  });

  it('runs each step in order, on a copy', () => {
    const steps: Record<number, SaveMigration> = {
      1: (d) => ({ ...d, version: 2 }),
      2: (d) => ({ version: 3, state: d.state && { ...d.state, battle: null } }),
    };
    const d = { version: 1, state: s };
    const up = migrate(d, steps, 3);
    expect(up?.version).toBe(3);
    expect(up?.state?.battle).toBeNull();
    expect(up?.state?.run).toEqual(s.run);
    expect(d.version).toBe(1);
  });

  it('a step that throws or skips a version fails the migration, never the boot', () => {
    expect(
      migrate(
        { version: 1, state: s },
        {
          1: () => {
            throw new Error('bad');
          },
        },
        2,
      ),
    ).toBeNull();
    expect(migrate({ version: 1, state: s }, { 1: (d) => ({ ...d, version: 3 }) }, 3)).toBeNull();
  });
});
