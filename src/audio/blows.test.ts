import { describe, expect, it } from 'vitest';
import { BANK } from './bank';
import {
  type Blow,
  type BlowKind,
  bindBlows,
  blow,
  blowPlays,
  stepGain,
  stepRate,
  thumpGain,
} from './blows';

const b = (kind: BlowKind, o: Partial<Blow> = {}): Blow => ({
  kind,
  dmg: 1,
  kill: false,
  boss: false,
  hero: false,
  chained: false,
  ...o,
});
const KINDS: BlowKind[] = ['hit', 'bump', 'shatter', 'house', 'death', 'freeze'];

describe('blows (feel7 D1)', () => {
  it('a damaging hit thumps, louder by damage: 0.5 / 0.7 / 0.9', () => {
    expect([1, 2, 3, 5].map(thumpGain)).toEqual([0.5, 0.7, 0.9, 0.9]);
    for (const dmg of [1, 2, 3]) {
      const [p] = blowPlays(b('hit', { dmg }));
      expect(p).toEqual({ sound: 'impact.thump', gain: thumpGain(dmg), rate: 1 });
    }
    expect(blowPlays(b('hit', { dmg: 0 }))).toEqual([]);
  });

  it('a boss hit is a hull struck; a boss death a long boom; a freeze grows ice', () => {
    expect(blowPlays(b('hit', { boss: true })).map((p) => p.sound)).toEqual([
      'boss.hit',
      'impact.thump',
    ]);
    expect(blowPlays(b('death', { boss: true, dmg: 0, kill: true })).map((p) => p.sound)).toEqual([
      'boss.fall',
    ]);
    expect(blowPlays(b('death', { dmg: 0, kill: true }))).toEqual([]);
    expect(blowPlays(b('freeze', { dmg: 0 })).map((p) => p.sound)).toEqual(['ice.grow']);
    expect(blowPlays(b('bump', { dmg: 0 })).map((p) => p.sound)).toEqual([
      'bump.thud',
      'impact.thump',
    ]);
  });

  it('every sound a blow makes is in the bank, and no blow can clip on its own', () => {
    for (const kind of KINDS)
      for (const o of [
        {},
        { dmg: 3, kill: true },
        { boss: true, dmg: 3, kill: true },
        { hero: true },
      ]) {
        const plays = blowPlays(b(kind, o));
        let peak = 0;
        for (const p of plays) {
          const d = BANK[p.sound];
          expect(d, p.sound).toBeDefined();
          expect(d!.bus).toBe('sfx');
          // Rendered peak is the spec's normalize; the worst case is every layer peaking at once.
          peak += p.gain * (d!.spec.normalize ?? 1);
        }
        expect(peak, `${kind} ${JSON.stringify(o)}`).toBeLessThan(1);
      }
  });

  it('D5: a run of equal blows steps a semitone up and 1.5 dB down, capped', () => {
    const a = blowPlays(b('hit', { dmg: 2 }), 0)[0]!;
    const c = blowPlays(b('hit', { dmg: 2 }), 1)[0]!;
    expect(c.rate / a.rate).toBeCloseTo(2 ** (1 / 12), 6);
    expect(20 * Math.log10(c.gain / a.gain)).toBeCloseTo(-1.5, 6);
    expect(stepRate(50)).toBe(stepRate(6));
    expect(stepGain(-1)).toBe(1);
  });

  it('the bus plays only while bound, and the last binding wins', () => {
    const got: string[] = [];
    blow('hit', 1, false, false, false, false);
    const un = bindBlows((x) => got.push(`${x.kind}:${x.dmg}:${x.kill}`));
    blow('hit', 2, true, false, false, false);
    blow('freeze', 0, false, false, false, false);
    un();
    blow('hit', 3, false, false, false, false);
    expect(got).toEqual(['hit:2:true', 'freeze:0:false']);
  });
});
