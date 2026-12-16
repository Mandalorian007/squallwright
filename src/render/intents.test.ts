import { describe, expect, it } from 'vitest';
import type { Intent } from '../rules/types';
import { type Attacker, DIG, intentPointer, intentTiles, type Pointer } from './intents';

const at = (x: number, y: number, size = 1): Attacker => ({ x, y, size, fx: x, fy: y });
const tiles = (u: Attacker, it: Intent): [number, number, number][] => {
  const out: [number, number, number][] = [];
  intentTiles(u, it, (x, y, f) => out.push([x, y, f]));
  return out;
};

describe('intent table', () => {
  it('melee hits one tile and points from the footprint edge', () => {
    const u = at(3, 3, 2);
    expect(tiles(u, { kind: 'melee', dx: 2, dy: 0, damage: 1 })).toEqual([[5, 3, 0]]);
    const p: Pointer = { kind: 'arc', ax: 0, ay: 0, bx: 0, by: 0 };
    expect(intentPointer(u, { kind: 'melee', dx: 2, dy: 0, damage: 1 }, p)).toBe(true);
    expect(p).toEqual({ kind: 'arrow', ax: 4, ay: 3, bx: 5, by: 3 });
  });

  it('flood hits a 2 x 2 with no pointer', () => {
    const it2: Intent = { kind: 'flood', x: 1, y: 1 };
    expect(tiles(at(0, 0), it2)).toHaveLength(4);
    expect(intentPointer(at(0, 0), it2, { kind: 'arrow', ax: 0, ay: 0, bx: 0, by: 0 })).toBe(false);
  });

  it('pull hits the ring around a big footprint', () => {
    expect(tiles(at(2, 2, 2), { kind: 'pull' } as Intent)).toHaveLength(12);
  });

  it('a digging line flags its tiles', () => {
    const hit = tiles(at(1, 1), { kind: 'line', dir: 'E', length: 3, damage: 1, dig: true });
    expect(hit).toEqual([
      [2, 1, DIG],
      [3, 1, DIG],
      [4, 1, DIG],
    ]);
  });

  it('an unknown kind still shows the tiles it names', () => {
    const odd = { kind: 'drag', tiles: [{ x: 2, y: 2 }], x: 5, y: 5 } as unknown as Intent;
    expect(tiles(at(0, 0), odd)).toEqual([
      [5, 5, 0],
      [2, 2, 0],
    ]);
  });
});
