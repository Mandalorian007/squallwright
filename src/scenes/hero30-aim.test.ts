// hero30 (panel23f-a #3: "Kills" stood beside a beetle a Bolt reaches through water, and a tap on
// the beetle's body answered "Wren's Bolt only goes straight"; on the daily a chip read "−3" over
// "Kills the raker · battle won"): a tap on a Drowned the hit reaches means that hit, and the
// chip over a winning hit says so.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { hintPlan } from '../game/controller/assist';
import { steadyClock } from '../game/controller/test/steady-clock';
import { createRules, GLASS_MAX } from '../rules';
import type { Action, GameState } from '../rules/types';
import { aimThrough, peekLabel, peekTargets } from './peek';

steadyClock();

const content = loadContent();
const rules = createRules(content);

/** The player-phase states of the first turns of every map, played on by the Hint. */
function states(): GameState[] {
  const out: GameState[] = [];
  for (const map of Object.keys(content.maps)) {
    let s = rules.autoDeploy({
      version: 1,
      run: null,
      battle: rules.newBattle(
        setupForMap(content, map, { seed: 'hero30-aim', glassMax: GLASS_MAX }),
      ),
    });
    for (let turn = 0; turn < 5 && s.battle?.phase === 'player'; turn++) {
      out.push(s);
      for (let i = 0; i < 8; i++) {
        const a = hintPlan(rules, s)?.action;
        if (!a || a.type === 'endTurn') break;
        s = rules.applyAction(s, a).state;
        if (s.battle?.phase === 'player') out.push(s);
      }
      const end = rules.legalActions(s).find((a) => a.type === 'endTurn');
      if (!end) break;
      s = rules.applyAction(s, end).state;
    }
  }
  return out;
}

const all = states();

describe('hero30: a tap on a Drowned the hit reaches is that hit', () => {
  it('every chip that stands beside a Drowned it is not aimed at is found from that Drowned', () => {
    let loose = 0;
    for (const s of all) {
      const legal = rules.legalActions(s);
      const preview = (a: Action) => rules.previewAction(s, a);
      for (const u of s.battle!.units) {
        if (u.side !== 'wright') continue;
        for (const chip of peekTargets(s, legal, u.id, preview)) {
          if (!chip.at) continue;
          const foe = s.battle!.units.find((f) => {
            const n = f.size ?? 1;
            return (
              f.side === 'drowned' &&
              f.hp > 0 &&
              f.x + (n - 1) / 2 === chip.at!.x &&
              f.y + (n - 1) / 2 === chip.at!.y
            );
          });
          if (!foe) continue;
          loose++;
          const got = aimThrough(s, legal, u.id, null, foe.id, preview);
          expect(got).not.toBeNull();
          // It is a legal cast, and its own preview touches the tapped Drowned.
          const a = legal.find(
            (x) =>
              x.type === 'ability' &&
              x.unit === u.id &&
              x.ability === got!.ability &&
              x.x === got!.x &&
              x.y === got!.y,
          );
          expect(a).toBeDefined();
          const ev = preview(a!).events;
          expect(ev.some((e) => 'unit' in e && e.unit === foe.id)).toBe(true);
          // Never worse than the chip the board shows beside it.
          if ((chip.houses ?? 0) === 0) expect(got!.houses ?? 0).toBe(0);
          expect(got!.kills).toBeGreaterThanOrEqual((got!.houses ?? 0) > 0 ? 0 : chip.kills);
          // Aiming another ability, the tap finds nothing of this one.
          const other = aimThrough(s, legal, u.id, got!.ability, foe.id, preview);
          expect(other?.ability ?? got!.ability).toBe(got!.ability);
        }
      }
    }
    expect(loose).toBeGreaterThan(5);
  });

  it('finds nothing for a Drowned no hit reaches, a hero, or outside the player turn', () => {
    const s = all.find((x) => x.battle!.units.some((u) => u.side === 'drowned' && u.hp > 0))!;
    const legal = rules.legalActions(s);
    const preview = (a: Action) => rules.previewAction(s, a);
    expect(aimThrough(s, legal, 'wren', null, 'osric', preview)).toBeNull();
    expect(aimThrough(s, legal, 'wren', null, 'nobody', preview)).toBeNull();
    expect(
      aimThrough(
        s,
        [],
        'wren',
        null,
        s.battle!.units.find((u) => u.side === 'drowned')!.id,
        preview,
      ),
    ).toBeNull();
    const off = structuredClone(s);
    (off.battle as { phase: string }).phase = 'drowned';
    for (const f of off.battle!.units)
      expect(aimThrough(off, legal, 'wren', null, f.id, preview)).toBeNull();
  });
});

describe('hero30: the chip over a winning hit says Kills in every act', () => {
  const base = { x: 0, y: 0, ability: 'bolt' as const, kills: 1, dmg: 0, hit: 3, frozen: 0 };
  it('after Act I a sinking hit shows its damage, unless it wins the battle', () => {
    expect(peekLabel(base, false)).toBe('\u22123');
    expect(peekLabel({ ...base, wins: true }, false)).toBe('Kills');
    expect(peekLabel({ ...base, kills: 2, wins: true }, false)).toBe('Kills 2');
    expect(peekLabel({ ...base, kills: 0, dmg: 2, hit: 2, wins: true }, false)).toBe('\u22122');
  });

  it('peekTargets flags exactly the hits whose preview wins', () => {
    let wins = 0;
    for (const s of all) {
      const legal = rules.legalActions(s);
      const preview = (a: Action) => rules.previewAction(s, a);
      for (const u of s.battle!.units) {
        if (u.side !== 'wright') continue;
        for (const chip of peekTargets(s, legal, u.id, preview)) {
          const ev = rules.previewAction(s, {
            type: 'ability',
            unit: u.id,
            ability: chip.ability,
            x: chip.x,
            y: chip.y,
          }).events;
          const won = ev.some((e) => e.type === 'battleWon');
          expect(chip.wins === true).toBe(won);
          if (won) wins++;
        }
      }
    }
    expect(wins).toBeGreaterThanOrEqual(0);
  });
});
