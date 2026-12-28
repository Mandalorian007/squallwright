// fix26a (panel23d): the edge-drop bonus is plannable, and the Hint and the preview read the bonus
// truthfully on the move that ends the battle.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { hintPlan } from '../game/controller/assist';
import { steadyClock } from '../game/controller/test/steady-clock';
import { createRules, GLASS_MAX } from '../rules';
import { bonusShift } from '../rules/bonus';
import type { Action, BattleState, GameState } from '../rules/types';
import { describeHint } from '../ui/hint';
import { bonusTag, outcomeWords } from '../ui/outcome';

steadyClock();

const content = loadContent();
const rules = createRules(content);

const battle = (map: string, seed: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed, glassMax: GLASS_MAX })),
  });

/** Play past the calm turn (End turn until the player has a real turn). */
function toPlay(s: GameState): GameState {
  for (let i = 0; i < 6 && s.battle && (s.battle.calm || s.battle.phase !== 'player'); i++) {
    const end = rules.legalActions(s).find((a: Action) => a.type === 'endTurn');
    if (!end) break;
    s = rules.applyAction(s, end).state;
  }
  return s;
}

/**
 * The Sluice (B2, the edge-drop battle) with one beetle left at (5,3) on the ice lane that ends
 * in the chasm at (7,3): Osric can hurl it in from (2,3), Wren can bolt it from (5,6). Both win.
 */
function sluiceLastBeetle(): GameState {
  const s = structuredClone(toPlay(battle('sluice', 'fix26a')));
  const b = s.battle as BattleState;
  const beetle = b.units.find((u) => u.side === 'drowned' && u.def === 'beetle');
  if (!beetle) throw new Error('fixture: no beetle');
  b.units = b.units.filter((u) => u.side !== 'drowned' || u.id === beetle.id);
  Object.assign(beetle, { x: 5, y: 3, hp: 1, frozen: false });
  b.spawns = [];
  b.spawnSchedule = b.spawnSchedule.map(() => 0);
  const osric = b.units.find((u) => u.id === 'osric');
  const wren = b.units.find((u) => u.id === 'wren');
  if (!osric || !wren) throw new Error('fixture: heroes');
  Object.assign(osric, { x: 2, y: 3 });
  Object.assign(wren, { x: 5, y: 6 });
  for (const u of b.units.filter((x) => x.side === 'wright') as {
    moved?: boolean;
    acted?: boolean;
  }[]) {
    u.moved = false;
    u.acted = false;
  }
  return s;
}

describe('fix26a: the edge drop and the bonus on a winning move', () => {
  it('a winning bolt that forfeits the edge drop tags "Loses ★"; the drop tags "Earns ★"', () => {
    const s = sluiceLastBeetle();
    const b = s.battle as BattleState;
    expect(b.bonus?.kind).toBe('fallKill');
    const legal = rules.legalActions(s);
    const bolt = legal.find(
      (a) => a.type === 'ability' && a.ability === 'bolt' && a.x === 5 && a.y === 3,
    );
    const gust = legal.find(
      (a) => a.type === 'ability' && a.ability === 'gust' && a.unit === 'osric',
    );
    expect(bolt, 'bolt legal').toBeTruthy();
    expect(gust, 'gust legal').toBeTruthy();
    const pb = rules.previewAction(s, bolt!);
    const pg = rules.previewAction(s, gust!);
    expect(pb.state.battle?.phase).toBe('won');
    expect(pg.state.battle?.phase).toBe('won');
    expect(bonusShift(b, pb.state.battle)).toBe('loses');
    expect(bonusTag(b, pb.state.battle)?.text).toBe(t('battle.bonus.tag.loses'));
    expect(bonusShift(b, pg.state.battle)).toBe('earns');
    // The preview tells the drop as a drop into the chasm.
    expect(outcomeWords(b, pg.events).toLowerCase()).toContain(
      t('outcome.dropsChasm', { who: 'X' }).split('X')[1]!.trim().toLowerCase(),
    );
  });

  it('the Hint picks the winning drop over the winning bolt, and says it earns the bonus', () => {
    const s = sluiceLastBeetle();
    const plan = hintPlan(rules, s)!;
    expect(plan.kind).toBe('step');
    const a = plan.follow ?? plan.action;
    expect(a?.type === 'ability' && a.ability).toBe('gust');
    expect(plan.gain?.win).toBe(true);
    expect(plan.gain?.bonus).toBe('earns');
    expect(describeHint(s, plan)!.text).toContain(t('hint.winBonus'));
  });

  it('with no drop to be had, the Hint says the win comes with no bonus', () => {
    const s = sluiceLastBeetle();
    const b = s.battle as BattleState;
    // Osric is gone: only Wren's bolt wins.
    b.units = b.units.filter((u) => u.id !== 'osric');
    const plan = hintPlan(rules, s)!;
    expect(plan.gain?.win).toBe(true);
    expect(plan.gain?.bonus).toBe('loses');
    const text = describeHint(s, plan)!.text;
    expect(
      text.includes(t('hint.winNoBonus')) || text.includes(t('hint.winNoBonusShort')),
      text,
    ).toBe(true);
  });
});

describe('fix26a: every edge-drop map has a drop a hero can plan', () => {
  const DX = { N: 0, E: 1, S: 0, W: -1 } as const;
  const DY = { N: -1, E: 0, S: 1, W: 0 } as const;
  const stand = new Set(['ground', 'wet', 'water', 'ice']);
  const drops = Object.values(content.maps).filter((m) => m.bonus?.kind === 'fallKill');

  it('the drop maps are the ones we know (a new one gets checked here too)', () => {
    expect(drops.map((m) => m.id).sort()).toEqual(
      ['blowhole', 'ice-road', 'sluice', 'the-cut', 'the-spit'].sort(),
    );
  });

  it.each(drops.map((m) => [m.id]))(
    '%s: a chasm with a standable tile beside it and a hurl lane behind that',
    (id) => {
      const b = battle(id, 'fix26a').battle as BattleState;
      const at = (x: number, y: number) =>
        x < 0 || y < 0 || x >= b.width || y >= b.height ? null : b.tiles[y * b.width + x]!.kind;
      const lanes: string[] = [];
      for (let y = 0; y < b.height; y++)
        for (let x = 0; x < b.width; x++) {
          if (at(x, y) !== 'chasm') continue;
          for (const d of ['N', 'E', 'S', 'W'] as const) {
            // The Drowned stands on (x−d, y−d); Gust reaches it from 1–3 tiles further back.
            const vx = x - DX[d];
            const vy = y - DY[d];
            if (!stand.has(at(vx, vy) ?? '')) continue;
            for (let k = 1; k <= 3; k++) {
              const ox = vx - DX[d] * k;
              const oy = vy - DY[d] * k;
              const kind = at(ox, oy);
              if (kind === null || !stand.has(kind)) break;
              lanes.push(`${ox},${oy}→${vx},${vy}→${x},${y}`);
            }
          }
        }
      expect(lanes.length, id).toBeGreaterThan(0);
      // And the rules agree: a beetle on the first lane's middle tile, hurled, falls.
      const [o, v] = lanes[0]!.split('→').map((p) => p.split(',').map(Number));
      const s = structuredClone(toPlay(battle(id, 'fix26a')));
      const sb = s.battle as BattleState;
      const osric = sb.units.find((u) => u.id === 'osric');
      const foe = sb.units.find(
        (u) =>
          u.side === 'drowned' &&
          !content.units[u.def as keyof typeof content.units]?.boss &&
          !content.units[u.def as keyof typeof content.units]?.flier &&
          !content.units[u.def as keyof typeof content.units]?.braced,
      );
      if (!osric || !foe) return; // a battle with no Osric in the party: the lane check stands
      sb.units = sb.units.filter((u) => u === osric || u === foe);
      Object.assign(osric, { x: o![0], y: o![1] });
      Object.assign(foe, { x: v![0], y: v![1], frozen: false });
      const gust = rules
        .legalActions(s)
        .find(
          (a) => a.type === 'ability' && a.ability === 'gust' && a.x === v![0] && a.y === v![1],
        );
      expect(gust, `${id}: gust at the lane`).toBeTruthy();
      const p = rules.previewAction(s, gust!);
      expect(
        p.events.some((e) => e.type === 'fall' && e.unit === foe.id),
        `${id} ${foe.def} ${lanes[0]} ${JSON.stringify(p.events.map((e) => e.type))}`,
      ).toBe(true);
    },
  );
});
