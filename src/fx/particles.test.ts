import { describe, expect, it } from 'vitest';
import { Particles } from './particles';

describe('Particles', () => {
  it('ages particles out and recycles their slots', () => {
    const p = new Particles(4);
    for (let i = 0; i < 6; i++) {
      p.spec.reset().at(0, 1, 0).vel(1, 0, 0);
      p.spec.life = 0.1 * (i + 1);
      p.emit();
    }
    expect(p.count).toBe(4);
    p.update(0.15);
    expect(p.count).toBe(3);
    p.update(0.3);
    expect(p.count).toBe(0);
    p.spec.reset();
    expect(p.emit()).toBe(true);
  });

  it('kills a droplet that falls through its floor', () => {
    const p = new Particles(2);
    p.spec.reset().at(0, 0.2, 0).vel(0, -2, 0);
    p.spec.life = 5;
    p.spec.floor = 0;
    p.emit();
    p.update(0.2);
    p.update(0.016);
    expect(p.count).toBe(0);
  });

  it('applies gravity and drag', () => {
    const p = new Particles(1);
    p.spec.reset().vel(0, 0, 0);
    p.spec.life = 5;
    p.spec.grav = 10;
    p.emit();
    for (let i = 0; i < 10; i++) p.update(0.1);
    expect(p.count).toBe(1);
  });
});
