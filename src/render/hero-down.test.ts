/**
 * ally8: a hero going down is a beat, never a quiet vanish (cold critic P0). The board holds a
 * hit-stop, kicks, and drops "HESPER DOWN" in her colour; reduced motion keeps the words only.
 */

import { describe, expect, it, vi } from 'vitest';
import { HEROES } from '../content/registry';
import { WRIGHT_PALETTE } from '../game/palette';
import type { GameEvent, GameState } from '../rules/types';
import type { Floaters } from './floaters';
import { BoardModel, newTileView, newUnitView } from './model';
import { HERO_DOWN_BEAT, heroDownWord, Playback } from './playback';

/** change27: from the registry, so a rename does not break this file. */
const HESPER_DOWN = `${HEROES.hesper.name.toUpperCase()} DOWN`;

function board() {
  const m = new BoardModel();
  m.w = 4;
  m.h = 4;
  for (let i = 0; i < 16; i++) m.tiles.push(newTileView());
  const hesper = newUnitView('hesper');
  hesper.def = 'hesper';
  hesper.side = 'wright';
  hesper.x = 1;
  hesper.y = 1;
  m.units.push(hesper);
  m.byId.set(hesper.id, hesper);
  const pb = new Playback(m);
  const pops: { kind: string; word: string; colour?: string }[] = [];
  pb.juice = {
    pop: (
      kind: string,
      word: string,
      _x: number,
      _y: number,
      _h: number,
      _d: number,
      opt?: { colour?: string },
    ) => pops.push({ kind, word, colour: opt?.colour }),
    ribbon: () => {},
  } as unknown as Floaters;
  return { m, pb, pops };
}

const STATE = { battle: null } as unknown as GameState;
const at = { x: 1, y: 1 };
const lethal: GameEvent[] = [
  {
    type: 'damage',
    unit: 'hesper',
    at,
    source: 'attack',
    base: 2,
    amount: 2,
    hpBefore: 2,
    hpAfter: 0,
    mods: [],
  } as GameEvent,
  { type: 'death', unit: 'hesper', at, side: 'wright', def: 'hesper' } as GameEvent,
  { type: 'wrightDown', unit: 'hesper' },
];

function run(pb: Playback, max = 4): void {
  for (let t = 0; t < max && pb.busy; t += 1 / 60) {
    pb.impact.frame();
    pb.update(1 / 60);
  }
}

describe('ally8: the hero-down beat', () => {
  it('names the hero in capitals', () => {
    expect(heroDownWord('hesper')).toBe(HESPER_DOWN);
    expect(heroDownWord('wren')).toBe(`${HEROES.wren.name.toUpperCase()} DOWN`);
  });

  it('a hero killed on the board pops "HESPER DOWN" in her colour and holds the beat', () => {
    const { pb, pops } = board();
    const stop = vi.spyOn(pb.impact, 'stop');
    const len = pb.play(lethal, STATE);
    expect(len).toBeGreaterThanOrEqual(HERO_DOWN_BEAT);
    // sync10: pops land on the playback clock (at the blow's contact), so play the beat out.
    run(pb);
    const down = pops.filter((p) => p.kind === 'down');
    expect(down).toEqual([{ kind: 'down', word: HESPER_DOWN, colour: WRIGHT_PALETTE.hesper }]);
    expect(stop).toHaveBeenCalled();
    expect(Math.max(...stop.mock.calls.map((c) => c[0]))).toBeGreaterThanOrEqual(150);
  });

  it('a hero blown into a chasm gets the same beat after the tumble', () => {
    const { pb, pops } = board();
    const fell: GameEvent[] = [
      { type: 'push', unit: 'hesper', from: at, to: { x: 2, y: 1 } } as GameEvent,
      { type: 'fall', unit: 'hesper', at: { x: 2, y: 1 } } as GameEvent,
      {
        type: 'death',
        unit: 'hesper',
        at: { x: 2, y: 1 },
        side: 'wright',
        def: 'hesper',
      } as GameEvent,
      { type: 'wrightDown', unit: 'hesper' },
    ];
    const len = pb.play(fell, STATE);
    run(pb);
    expect(pops.some((p) => p.kind === 'down' && p.word === HESPER_DOWN)).toBe(true);
    expect(len).toBeGreaterThanOrEqual(HERO_DOWN_BEAT);
  });

  it('reduced motion: the words stay, the hit-stop goes', () => {
    const full = board();
    const calm = board();
    calm.pb.reduced = true;
    const lenFull = full.pb.play(lethal, STATE);
    const lenCalm = calm.pb.play(lethal, STATE);
    run(calm.pb);
    expect(calm.pops.some((p) => p.kind === 'down' && p.word === HESPER_DOWN)).toBe(true);
    expect(lenCalm).toBeGreaterThanOrEqual(HERO_DOWN_BEAT);
    // The full beat carries the hero-down hold on top; the calm one does not.
    expect(lenFull - lenCalm).toBeGreaterThan(0.1);
  });

  it('a Drowned death has no hero-down beat', () => {
    const { pb, pops, m } = board();
    const d = newUnitView('d1');
    d.def = 'beetle';
    d.x = 2;
    d.y = 2;
    m.units.push(d);
    m.byId.set(d.id, d);
    pb.play(
      [
        {
          type: 'death',
          unit: 'd1',
          at: { x: 2, y: 2 },
          side: 'drowned',
          def: 'beetle',
        } as GameEvent,
      ],
      STATE,
    );
    expect(pops.some((p) => p.kind === 'down')).toBe(false);
  });
});
