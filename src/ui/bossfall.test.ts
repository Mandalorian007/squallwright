import { describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import { bossFallWords } from './words';

// bossfeel15: each boss's fall has its own title, story beat and hero line.
describe('bossFallWords', () => {
  it('names each region boss with a story beat and its hero line', () => {
    const all = ['wren', 'osric', 'hesper'] as const;
    const d = bossFallWords('bossDefeated', 'reedwater', all);
    expect(d?.title).toBe(t('words.bossFall.dredger.title'));
    expect(d?.who).toBe('wren');
    expect(bossFallWords('bossDefeated', 'gale-cliffs', all)?.who).toBe('osric');
    expect(bossFallWords('bossDefeated', 'rime-fens', all)?.who).toBe('hesper');
    expect(bossFallWords('engineBroken', 'drowned-bay', all)?.title).toBe(
      t('words.bossFall.engine.title'),
    );
  });

  it('a downed hero says nothing; other wins have no set-piece', () => {
    const d = bossFallWords('bossDefeated', 'reedwater', ['osric']);
    expect(d?.line).toBeNull();
    expect(d?.note.length).toBeGreaterThan(0);
    expect(bossFallWords('shoreCleared', 'reedwater', ['wren'])).toBeNull();
  });
});
