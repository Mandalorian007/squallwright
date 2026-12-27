// harden5 P2.5: a save with the right shape but naming content this build lacks is discarded.
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';
import { newRunState, tutorialRunBattle } from '../scenes/flow';
import { createRunSave, fitsContent, type ResumeMiss, resume, writeSave } from './controller/save';

const content = loadContent();
const rules = createRules(content);
const run = () => newRunState(rules, 'seed-p25');
const fight = () => tutorialRunBattle(rules, 'seed-p25');

function roundTrip(s: GameState) {
  const storage = new MemoryStorage();
  const save = createRunSave({ storage, debounceMs: 0, autoFlush: false });
  writeSave(save, s);
  save.flush();
  const misses: ResumeMiss[] = [];
  const back = resume(save, { known: content, warn: () => {}, onMiss: (m) => misses.push(m) });
  const again = resume(save, { known: content, warn: () => {} });
  return { back, misses, again };
}

describe('fitsContent', () => {
  it('accepts a fresh run and a fresh battle', () => {
    expect(fitsContent(run(), content)).toBe(true);
    expect(fitsContent(fight(), content)).toBe(true);
    const r = roundTrip(fight());
    expect(r.back).toEqual(fight());
    expect(r.misses).toEqual([]);
  });

  const bad: [string, (s: GameState) => void][] = [
    [
      'an unknown run region',
      (s) => {
        s.run!.region = 'atlantis' as never;
      },
    ],
    [
      'an unknown finished region',
      (s) => {
        s.run!.regionsDone.push('atlantis' as never);
      },
    ],
    [
      'an unknown map in the run plan',
      (s) => {
        const k = Object.keys(s.run!.regionMaps)[0] as keyof NonNullable<
          GameState['run']
        >['regionMaps'];
        s.run!.regionMaps[k] = ['nowhere' as never];
      },
    ],
    [
      'an unknown region in the run plan',
      (s) => {
        (s.run!.regionMaps as Record<string, string[]>).atlantis = [];
      },
    ],
    [
      'an unknown battle map',
      (s) => {
        s.battle!.mapId = 'nowhere' as never;
      },
    ],
    [
      'an unknown battle region',
      (s) => {
        s.battle!.regionId = 'atlantis' as never;
      },
    ],
    [
      'an unknown unit def',
      (s) => {
        s.battle!.units[0]!.def = 'kraken' as never;
      },
    ],
    [
      'a unit with hp that is not a number',
      (s) => {
        s.battle!.units[0]!.hp = 'x' as never;
      },
    ],
    [
      'a player turn with no wrights',
      (s) => {
        s.battle!.phase = 'player';
        s.battle!.units = s.battle!.units.filter((u) => u.side !== 'wright');
      },
    ],
  ];
  for (const [name, mutate] of bad) {
    it(`discards a save with ${name}, like a corrupt one`, () => {
      const s = name.includes('run') || name.includes('finished') ? run() : fight();
      expect(fitsContent(s, content)).toBe(true);
      mutate(s);
      expect(fitsContent(s, content)).toBe(false);
      const r = roundTrip(s);
      expect(r.back).toBeNull();
      expect(r.misses).toEqual(['invalid']);
      // The slot was cleared: the next read finds nothing, so the title offers no Continue.
      expect(r.again).toBeNull();
    });
  }

  it('leaves the check off when no content is given (as the controller unit tests do)', () => {
    const s = run();
    s.run!.region = 'atlantis' as never;
    const storage = new MemoryStorage();
    const save = createRunSave({ storage, debounceMs: 0, autoFlush: false });
    writeSave(save, s);
    save.flush();
    expect(resume(save)).not.toBeNull();
  });
});
