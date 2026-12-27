import { describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import type { Unit } from '../rules/types';
import { createIdleNudge, IDLE_SECONDS, idleLine } from './idle';

const unit = (over: Partial<Unit>): Unit =>
  ({ id: 'u', def: 'wren', side: 'wright', acted: false, frozen: false, ...over }) as Unit;

describe('the idle nudge', () => {
  it('fires once, after the wait, and never again', () => {
    const n = createIdleNudge(2);
    expect(n.tick(1.5, true)).toBe(false);
    expect(n.tick(0.6, true)).toBe(true);
    expect(n.spent).toBe(true);
    expect(n.tick(10, true)).toBe(false);
  });

  it('starts over on a poke, and while the player is not waiting', () => {
    const n = createIdleNudge(2);
    n.tick(1.5, true);
    n.poke();
    expect(n.tick(1.5, true)).toBe(false);
    n.tick(1, false); // playback: the wait starts again
    expect(n.tick(1.5, true)).toBe(false);
    expect(n.tick(0.5, true)).toBe(true);
  });

  it('waits long enough to leave a thinking player alone', () => {
    expect(IDLE_SECONDS).toBeGreaterThanOrEqual(15);
  });

  it('says to act while a wright can, and to end the turn when none can', () => {
    const act = idleLine({ units: [unit({ acted: true }), unit({})] });
    expect(act.part).toBe('wrights');
    expect(act.text).toBe(t('ui.idle.act'));
    const end = idleLine({ units: [unit({ acted: true }), unit({ frozen: true })] });
    expect(end.part).toBe('endTurn');
    expect(end.text).toBe(t('ui.idle.end'));
    // The Drowned never count.
    expect(idleLine({ units: [unit({ side: 'drowned' })] }).part).toBe('endTurn');
  });

  it('reads Click for a mouse', () => {
    // literal: the mouse swap is word-level (Tap -> Click) in idle.ts.
    const click = (s: string) => s.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click');
    expect(idleLine({ units: [unit({})] }, true).text).toBe(click(t('ui.idle.act')));
    expect(idleLine({ units: [] }, true).text).toBe(click(t('ui.idle.end')));
  });
});
