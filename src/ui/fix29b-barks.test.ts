import { describe, expect, it } from 'vitest';
import { loadStory } from '../content/story';
import type { Action, GameEvent } from '../rules/types';
import { type BarkInput, barkMoment, freshMemory } from './barks';

// fix29b (panel23e-a: Osric said "One overboard" after a shatter and after a rim slam): the
// overboard lines are their own trigger, said only when a Drowned really falls into a chasm.

const UNITS: Record<string, { def: string; side: 'wright' | 'drowned' }> = {
  O: { def: 'osric', side: 'wright' },
  H: { def: 'hesper', side: 'wright' },
  b1: { def: 'beetle', side: 'drowned' },
};
const at = { x: 0, y: 0 };
const death: GameEvent = { type: 'death', unit: 'b1', at, side: 'drowned', def: 'beetle' };
const cast = (unit: string, ability: string): Action =>
  ({ type: 'ability', unit, ability, x: 0, y: 0 }) as Action;
const input = (action: Action, events: GameEvent[]): BarkInput => ({
  action,
  events,
  unitOf: (id) => UNITS[id] as never,
  alive: ['wren', 'osric', 'hesper'],
  hpOf: () => 3,
});
const zero = () => 0;
const overboardy = /overboard|down the hole|al agua|al hoyo/i;

describe('fix29b: "overboard" only for a real fall', () => {
  it("Osric's gust dropping a Drowned into a chasm is the overboard line", () => {
    const fall: GameEvent = { type: 'fall', unit: 'b1', at };
    const r = barkMoment(input(cast('O', 'gust'), [fall, death]), freshMemory(), zero);
    expect(r).toEqual({ trigger: 'overboard', who: 'osric' });
  });

  it('a rim slam kill and a shatter kill are not', () => {
    const edge: GameEvent = { type: 'pushEdge', unit: 'b1', at, dir: 'n' as never };
    const slam = barkMoment(input(cast('O', 'gust'), [edge, death]), freshMemory(), zero);
    expect(slam?.trigger).toBe('firstKill');
    const shatter = barkMoment(input(cast('H', 'rime'), [death]), freshMemory(), zero);
    expect(shatter).toEqual({ trigger: 'firstKill', who: 'hesper' });
  });

  it('no first-kill or slam line says overboard, in either language', () => {
    for (const loc of ['en', 'es'] as const) {
      const b = loadStory(loc).barks;
      for (const t of ['firstKill', 'kill', 'slam'] as const) {
        for (const lines of Object.values(b[t])) {
          for (const l of lines) expect(l).not.toMatch(overboardy);
        }
      }
      expect(b.overboard.osric!.length).toBeGreaterThanOrEqual(2);
    }
  });
});
