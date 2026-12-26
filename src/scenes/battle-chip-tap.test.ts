// @vitest-environment happy-dom
// truth15 (ITB critic shot 38z): a tap on a target's peek chip ("Kills 2") that sits over a tile
// the hero could move to walked Wren there instead of attacking. A tap on the chip is a tap on
// its target: it arms the attack (touch previews first), never a move.
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from '../rules';
import { risenOpening } from '../rules/testing';
import type { Action, GameState } from '../rules/types';
import { createPeekChips } from '../ui/peek-chips';
import { flowHint, resolveTap, type Selection } from './battle-model';

const content = loadContent();
const rules = createRules(content);

/** A hero, with no ability aimed, who can move to some tile and hit some Drowned. */
type Hit = Extract<Action, { type: 'ability' }>;

function scene(): { s: GameState; unit: string; move: { x: number; y: number }; hit: Hit } {
  for (const map of ['the-cut', 'millrace', 'mill-dam', 'blowhole']) {
    for (let i = 0; i < 6; i++) {
      // calm16: on a risen turn-1 board (the calm opening has no Drowned to hit).
      const s = risenOpening(
        content,
        rules.autoDeploy({
          version: 1,
          run: null,
          battle: rules.newBattle(setupForMap(content, map as never, { seed: `chip${i}` })),
        }),
      );
      const legal = rules.legalActions(s);
      for (const hit of legal) {
        if (hit.type !== 'ability') continue;
        const t = s.battle!.units.find((u) => u.x === hit.x && u.y === hit.y);
        if (t?.side !== 'drowned') continue;
        const move = legal.find((a) => a.type === 'move' && a.unit === hit.unit);
        if (move?.type === 'move') return { s, unit: hit.unit, move, hit };
      }
    }
  }
  throw new Error('no scene with a move and a hit');
}

describe('truth15: a tap on a peek chip is the attack, not a move (38z)', () => {
  it('the chip arms the ability even when the tile under the finger is a move', () => {
    const { s, unit, move, hit } = scene();
    const sel: Selection = { unit, ability: null, armed: null };
    const pick = { kind: 'tile', x: move.x, y: move.y } as const;
    // Without the chip, the tile is a move (committed on one tap).
    expect(resolveTap(s, rules.legalActions(s), sel, pick, 'touch')).toMatchObject({
      kind: 'dispatch',
      action: { type: 'move' },
    });
    // On the chip: the attack, previewed first.
    const chip = { x: hit.x, y: hit.y, ability: hit.ability };
    const r = resolveTap(s, rules.legalActions(s), sel, pick, 'touch', chip);
    expect(r).toMatchObject({ kind: 'arm', action: hit });
    if (r.kind !== 'arm') return;
    expect(r.sel).toMatchObject({ unit, ability: hit.ability, armed: hit });
    // The second tap (on the target, or the chip again) fires it.
    const again = resolveTap(s, rules.legalActions(s), r.sel, pick, 'touch');
    expect(again.kind).not.toBe('dispatch');
    const onTarget = { kind: 'tile', x: hit.x, y: hit.y } as const;
    expect(resolveTap(s, rules.legalActions(s), r.sel, onTarget, 'touch')).toMatchObject({
      kind: 'dispatch',
      action: hit,
    });
  });

  it('a chip for an ability that no longer applies changes nothing', () => {
    const { s, unit, move } = scene();
    const sel: Selection = { unit, ability: null, armed: null };
    const pick = { kind: 'tile', x: move.x, y: move.y } as const;
    const r = resolveTap(s, rules.legalActions(s), sel, pick, 'touch', {
      x: -5,
      y: -5,
      ability: 'bolt',
    });
    expect(r).toMatchObject({ kind: 'dispatch', action: { type: 'move' } });
  });

  it('PeekChips.hit finds the chip under a tap, with a 44 px target, and none elsewhere', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const chips = createPeekChips(document, host);
    chips.set('wren', [{ x: 2, y: 3, ability: 'bolt', label: 'Kills' }]);
    chips.tick((x, y) => ({ px: x * 100, py: y * 100 }));
    // The chip's front-corner anchor: (2.2, 3.2) tiles → (220, 320); its box hangs below.
    expect(chips.hit(220, 320)).toMatchObject({ x: 2, y: 3, ability: 'bolt' });
    expect(chips.hit(236, 334)).not.toBeNull(); // within 22 px of its centre
    expect(chips.hit(400, 600)).toBeNull();
    chips.set(null, []);
    expect(chips.hit(220, 320)).toBeNull();
    chips.dispose();
    host.remove();
  });
});

describe('truth15: a move never silently spends the action (critic 10z)', () => {
  it('moved where no ability reaches: the line says so, and the way back', () => {
    let found = 0;
    for (const map of ['the-cut', 'millrace', 'mill-dam', 'blowhole', 'sea-wall']) {
      for (let i = 0; i < 4 && found < 3; i++) {
        let s: GameState;
        try {
          s = risenOpening(
            content,
            rules.autoDeploy({
              version: 1,
              run: null,
              battle: rules.newBattle(setupForMap(content, map as never, { seed: `mv${i}` })),
            }),
          );
        } catch {
          continue;
        }
        for (const m of rules.legalActions(s)) {
          if (m.type !== 'move') continue;
          const after = rules.applyAction(s, m).state;
          const legal = rules.legalActions(after);
          const acts = legal.some((a) => a.type === 'ability' && a.unit === m.unit);
          const sel: Selection = { unit: m.unit, ability: null, armed: null };
          const line = flowHint(after, legal, sel, 'touch', (a) => a) ?? '';
          if (acts) {
            expect(line).not.toMatch(/has no target there/);
          } else {
            expect(line).toMatch(/^[A-Z]\w+ has no target there\. Undo/);
            // And the rules still let them act after moving, had they a target (R-0.2).
            expect(after.battle!.units.find((u) => u.id === m.unit)?.acted).toBe(false);
            found++;
          }
        }
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});
