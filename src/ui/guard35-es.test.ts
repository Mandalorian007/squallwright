// guard35 (panel23j-b #4: "Osric: lanza al la draga."): a Drowned whose Spanish name has its own
// article takes "a la" / "de la"; only "el" folds into "al" / "del". Modules read `t()` as they
// load, so each check loads them fresh under `es`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '../content';
import { setActiveLocale } from '../content/locale';
import type { GameState, Unit } from '../rules/types';

afterEach(() => {
  setActiveLocale(null);
  vi.resetModules();
});

async function underEs() {
  vi.resetModules();
  const locale = await import('../content/locale');
  locale.setActiveLocale('es');
  const copy = await import('../content/copy');
  const words = await import('./words');
  const hint = await import('./hint');
  return { ...copy, ...words, ...hint };
}

const BAD = /\b(al|del|a el|de el) (el|la|los|las)\b/i;

/** A one-row board: Osric, then `def` beside him. */
function board(def: string): GameState {
  const u = (id: string, d: string, side: Unit['side'], x: number): Unit =>
    ({ id, def: d, side, x, y: 0, hp: 3, size: 1, moved: false, acted: false }) as unknown as Unit;
  return {
    version: 1,
    run: null,
    battle: {
      phase: 'player',
      width: 4,
      height: 1,
      tiles: Array.from({ length: 4 }, () => ({ kind: 'ground' })),
      units: [u('osric', 'osric', 'wright', 0), u('foe', def, 'drowned', 1)],
    },
  } as unknown as GameState;
}

describe('guard35: Spanish articles before every Drowned name', () => {
  it('the Hint aims "a la draga" and "al ancla", never "al la"', async () => {
    const es = await underEs();
    const units = loadContent().units;
    const drowned = Object.keys(units).filter((d) => !es.isWright(d));
    expect(drowned.length).toBeGreaterThan(5);
    for (const def of drowned) {
      const s = board(def);
      const plan = {
        kind: 'step' as const,
        action: { type: 'ability' as const, unit: 'osric', ability: 'gust' as never, x: 1, y: 0 },
        follow: null,
        risk: 0,
        after: 0,
        kills: 0,
        cost: [{ unit: 'osric', damage: 1, next: true, by: def }],
      };
      const line = es.describeHint(s, plan, true, 2)?.text ?? '';
      expect(line, def).not.toMatch(BAD);
      expect(es.costWords(plan), def).not.toMatch(BAD);
      expect(es.theUnit(es.unitShort(def)), def).not.toMatch(/^(el|la) (el|la|los|las) /);
    }
    const dredger = es.describeHint(board('dredger'), {
      kind: 'step',
      action: { type: 'ability', unit: 'osric', ability: 'gust' as never, x: 1, y: 0 },
      follow: null,
      risk: 0,
      after: 0,
      kills: 0,
    })?.text;
    expect(dredger).toContain('a la draga');
    expect(
      es.costWords({ cost: [{ unit: 'osric', damage: 1, next: true, by: 'dredger' }] }),
    ).toContain('de la Draga');
    expect(
      es.costWords({ cost: [{ unit: 'osric', damage: 1, next: true, by: 'anchor' }] }),
    ).toContain('del Ancla');
  });

  it('English reads as before: "the dredger", "the Anchor"', async () => {
    vi.resetModules();
    const hint = await import('./hint');
    const line = hint.describeHint(board('dredger'), {
      kind: 'step',
      action: { type: 'ability', unit: 'osric', ability: 'gust' as never, x: 1, y: 0 },
      follow: null,
      risk: 0,
      after: 0,
      kills: 0,
    })?.text;
    expect(line).toMatch(/the dredger/i);
    expect(
      hint.costWords({ cost: [{ unit: 'osric', damage: 1, next: true, by: 'anchor' }] }),
    ).toContain('the Anchor');
  });
});
