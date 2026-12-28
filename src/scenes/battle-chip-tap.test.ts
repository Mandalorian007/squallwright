// @vitest-environment happy-dom
// truth15 (ITB critic shot 38z): a tap on a target's peek chip ("Kills 2") that sits over a tile
// the hero could move to walked Wren there instead of attacking. A tap on the chip is a tap on
// its target: it arms the attack (touch previews first), never a move.
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { escapeRe } from '../content/testing';
import { createRules } from '../rules';
import { risenOpening } from '../rules/testing';
import type { Action, GameState } from '../rules/types';
import { createPeekChips, placeChip } from '../ui/peek-chips';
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
    chips.tick((x, y, h = 0) => ({ px: x * 100, py: y * 100 - h * 100 }));
    // hud17: beside the target, right of its body: ground (200, 300), head 90 px up, a tile
    // 200 px wide, so the chip sits 63 px right at the body's middle height (263, 255).
    expect(chips.hit(263, 255)).toMatchObject({ x: 2, y: 3, ability: 'bolt' });
    expect(chips.hit(280, 270)).not.toBeNull(); // within 22 px of its centre
    expect(chips.hit(200, 320)).toBeNull(); // never on the target's own feet
    expect(chips.hit(400, 600)).toBeNull();
    chips.set(null, []);
    expect(chips.hit(263, 255)).toBeNull();
    chips.dispose();
    host.remove();
  });
});

describe('truth18: a chip tap aims at its target with the ability already picked (casual 24, 91)', () => {
  it("the tile under the finger (the target's neighbour) never wins over the chip", () => {
    const { s, unit, hit } = scene();
    const legal = rules.legalActions(s);
    const sel: Selection = { unit, ability: hit.ability, armed: null };
    // Any other tile the finger could land on: a neighbour of the target.
    const near = [
      { x: hit.x + 1, y: hit.y },
      { x: hit.x - 1, y: hit.y },
      { x: hit.x, y: hit.y + 1 },
      { x: hit.x, y: hit.y - 1 },
    ];
    const chip = { x: hit.x, y: hit.y, ability: hit.ability };
    for (const t of near) {
      const pick = { kind: 'tile', x: t.x, y: t.y } as const;
      const r = resolveTap(s, legal, sel, pick, 'touch', chip);
      expect(r).toMatchObject({ kind: 'arm', action: hit });
      // The mouse fires a picked ability at once, as a click on the target does.
      expect(resolveTap(s, legal, sel, pick, 'mouse', chip)).toMatchObject({
        kind: 'dispatch',
        action: hit,
      });
    }
    // A chip of another ability than the one picked is not this aim's.
    const other = { ...chip, ability: hit.ability === 'bolt' ? 'gust' : 'bolt' };
    const r = resolveTap(s, legal, sel, { kind: 'tile', x: -1, y: -1 }, 'touch', other);
    expect(r.kind).not.toBe('arm');
  });

  it('a chip stands by the Drowned its words are about (never a hero or an empty tile)', async () => {
    const { peekTargets } = await import('./peek');
    let checked = 0;
    for (const map of ['the-cut', 'millrace', 'mill-dam', 'blowhole', 'sea-wall']) {
      for (let i = 0; i < 6; i++) {
        let s: GameState;
        try {
          s = risenOpening(
            content,
            rules.autoDeploy({
              version: 1,
              run: null,
              battle: rules.newBattle(setupForMap(content, map as never, { seed: `at${i}` })),
            }),
          );
        } catch {
          continue;
        }
        const legal = rules.legalActions(s);
        for (const w of s.battle!.units.filter((u) => u.side === 'wright')) {
          for (const t of peekTargets(s, legal, w.id, (a) => rules.previewAction(s, a))) {
            const at = t.at ?? { x: t.x, y: t.y };
            const foe = s.battle!.units.find(
              (u) =>
                u.side === 'drowned' &&
                at.x >= u.x &&
                at.x <= u.x + (u.size ?? 1) - 1 &&
                at.y >= u.y &&
                at.y <= u.y + (u.size ?? 1) - 1,
            );
            expect(foe, `${map}#${i} ${w.id} ${t.ability} → ${t.x},${t.y}`).toBeDefined();
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('PeekChips places a chip by its anchor, and a tap on it still gives the target tile', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const chips = createPeekChips(document, host);
    chips.set('wren', [{ x: 2, y: 3, ability: 'bolt', label: 'Kills', ax: 4, ay: 3 }]);
    chips.tick((x, y, h = 0) => ({ px: x * 100, py: y * 100 - h * 100 }));
    // Beside (4, 3): ground (400, 300), so right of it at (463, 255).
    expect(chips.hit(463, 255)).toMatchObject({ x: 2, y: 3, ability: 'bolt' });
    expect(chips.hit(263, 255)).toBeNull();
    chips.dispose();
    host.remove();
  });
});

describe('hud17: a peek chip sits beside its target, off the bodies and plates', () => {
  const c = { px: 200, py: 300 };
  const top = { px: 200, py: 210 };
  it('goes right of the body when that is clear', () => {
    expect(placeChip(c, top, 200, 40, 16, [], null)).toMatchObject({ x: 263, y: 247 });
  });
  it('steps left when a hero stands on the right, and over the plate when both sides are taken', () => {
    const hero = { x: 250, y: 200, w: 80, h: 110 };
    const left = placeChip(c, top, 200, 40, 16, [hero], null);
    expect(left.x + left.w).toBeLessThanOrEqual(200 - 60);
    const other = { x: 60, y: 200, w: 80, h: 110 };
    const up = placeChip(c, top, 200, 40, 16, [hero, other], null);
    expect(up.y + up.h).toBeLessThanOrEqual(210);
  });
  it('stays inside the bound', () => {
    const r = placeChip({ px: 390, py: 300 }, { px: 390, py: 210 }, 100, 40, 16, [], {
      x: 0,
      y: 0,
      w: 390,
      h: 800,
    });
    expect(r.x + r.w).toBeLessThanOrEqual(390);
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
          // hint32: "<hero> is set. …", never a scold or "Undo" (the button says that).
          const set = escapeRe(t('model.setLast', { who: '' }).split('.')[0]!.trim());
          const undo = escapeRe(t('model.undoPick', { lead: '' }).trim().split(',')[0]!);
          if (acts) {
            expect(line).not.toMatch(new RegExp(`^\\S+ ${set}`));
          } else {
            expect(line).toMatch(new RegExp(`^\\S+ ${set}\\.`));
            expect(line).not.toMatch(new RegExp(undo));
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
