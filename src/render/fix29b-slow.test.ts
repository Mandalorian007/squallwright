import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import type { Floaters } from './floaters';
import { BoardModel, newTileView, newUnitView } from './model';
import { Playback, SIG_SLOW_MS } from './playback';

// fix29b (panel23e-a: Rime's first shatter "didn't feel slowed"): the slow-down's wall time was
// clipped by MAX_HOLD, so the queue settled mid-slow and the settle's sync (Playback.cancel ->
// impact.reset) cut it off. Now the group lasts the whole slow, and a sync lets it run out.

const STATE = { battle: { result: null } } as unknown as GameState;
const shatterKill = [
  {
    type: 'damage',
    unit: 'd1',
    at: { x: 2, y: 0 },
    source: 'rime',
    base: 1,
    amount: 3,
    hpBefore: 3,
    hpAfter: 0,
    mods: ['shatter'],
  },
  { type: 'death', unit: 'd1', at: { x: 2, y: 0 }, side: 'drowned', def: 'beetle' },
] as GameEvent[];

function board(reduced = false) {
  const m = new BoardModel();
  m.w = 4;
  m.h = 4;
  for (let i = 0; i < 16; i++) m.tiles.push(newTileView());
  const b = newUnitView('d1');
  b.def = 'beetle';
  b.x = 2;
  m.units.push(b);
  m.byId.set('d1', b);
  const pb = new Playback(m);
  pb.juice = { pop: () => {}, ribbon: () => {} } as unknown as Floaters;
  pb.impact.bind({
    screenDir(dx, dy, out) {
      out.x = dx;
      out.y = dy;
    },
    kick() {},
    push() {},
    flash() {},
    squash() {},
  });
  pb.reduced = reduced;
  pb.impact.reduced = reduced;
  pb.synced('player', true);
  pb.freshBattle();
  return pb;
}

/** Run frames of 1/60 s; the wall second the slow-down last ran, and the total slowed time. */
function run(pb: Playback, secs: number, syncAt = Infinity) {
  let wall = 0;
  let last = -1;
  let slowed = 0;
  let synced = false;
  while (wall < secs) {
    if (!synced && wall >= syncAt) {
      pb.cancel();
      synced = true;
    }
    pb.impact.frame();
    pb.update(1 / 60);
    wall += 1 / 60;
    if (pb.impact.slowed) {
      last = wall;
      slowed += 1 / 60;
    }
  }
  return { last, slowed };
}

describe("fix29b: Rime's first shatter slow-down is felt in full", () => {
  it('the group lasts until the slow-down is over (the queue does not settle mid-slow)', () => {
    const pb = board();
    const secs = pb.play(shatterKill, STATE);
    const { last, slowed } = run(pb, 3);
    expect(slowed).toBeGreaterThan(SIG_SLOW_MS / 1000 - 0.05);
    expect(secs).toBeGreaterThanOrEqual(last - 1 / 60);
  });

  it("a sync (the settle's) mid-slow lets the slow-down run out", () => {
    const pb = board();
    pb.play(shatterKill, STATE);
    const { slowed } = run(pb, 3, 0.5);
    expect(slowed).toBeGreaterThan(SIG_SLOW_MS / 1000 - 0.05);
  });

  it('reduced motion: no slow-down and no extra wall time', () => {
    const calm = board(true);
    const fast = calm.play(shatterKill, STATE);
    expect(run(calm, 3).slowed).toBe(0);
    expect(fast).toBeLessThan(board().play(shatterKill, STATE));
  });
});
