import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { createController } from '../../game/controller';
import { createRules, offeredUpgrades } from '../../rules';
import type { Action } from '../../rules/types';
import { finishBattle, runContent } from './testing';
import {
  coreChoicesOf,
  housesLine,
  mendWhy,
  progressOf,
  regionsOf,
  rewardOf,
  roadOf,
  screenOf,
  totalsOf,
  winWhy,
} from './view';

function makeRun(seed = 'run-flow-test') {
  const content = runContent();
  const rules = createRules(content);
  const ctl = createController(rules, {
    initial: rules.newRun({ seed, mode: 'standard', date: null }),
  });
  return { content, ctl };
}

describe('run content stand-ins', () => {
  it('fills the run out to three free regions and a last one, keeping real regions', () => {
    const real = loadContent();
    const c = runContent(real);
    const regions = Object.values(c.regions);
    expect(regions.filter((r) => r.order === 'free')).toHaveLength(3);
    expect(regions.filter((r) => r.order === 'last')).toHaveLength(1);
    for (const id of Object.keys(real.regions))
      expect(c.regions[id]?.name).toBe(real.regions[id]?.name);
    for (const r of regions)
      expect(c.maps[r.bossMap]?.kind).toBe(r.order === 'last' ? 'final' : 'boss');
  });
});

describe('the road ahead on the reward (feel27)', () => {
  it('nothing before a battle is won', () => {
    const { content, ctl } = makeRun();
    expect(roadOf(content, ctl.state)).toBeNull();
    ctl.dispatch({ type: 'chooseRegion', region: 'reedwater' });
    expect(roadOf(content, ctl.state)).toBeNull();
  });

  it('counts the battles down to the boss, then says the boss is next', () => {
    const { content, ctl } = makeRun();
    ctl.dispatch({ type: 'chooseRegion', region: 'reedwater' });
    finishBattle(ctl, { outcome: 'won' });
    let road = roadOf(content, ctl.state, [3])!;
    expect(road.stops.map((s) => s.state)).toEqual(['won', 'next', 'ahead', 'ahead']);
    expect(road.stops.map((s) => s.boss)).toEqual([false, false, false, true]);
    expect(road.stops[0]?.stars).toBe(3);
    expect(road.toBoss).toBe(2);
    ctl.dispatch({ type: 'continue' });
    finishBattle(ctl, { outcome: 'won' });
    road = roadOf(content, ctl.state)!;
    expect(road.stops.map((s) => s.state)).toEqual(['done', 'won', 'next', 'ahead']);
    expect(road.toBoss).toBe(1);
    ctl.dispatch({ type: 'continue' });
    finishBattle(ctl, { outcome: 'won' });
    road = roadOf(content, ctl.state)!;
    expect(road.stops.map((s) => s.state)).toEqual(['done', 'done', 'won', 'next']);
    expect(road.toBoss).toBe(0);
    ctl.dispatch({ type: 'continue' });
    finishBattle(ctl, { outcome: 'won' });
    // The boss is down: the region is done, so there is no road to show.
    if (screenOf(ctl.state) === 'reward') expect(roadOf(content, ctl.state)).toBeNull();
  });

  it('names the hero who joins a short party next, and nobody for a full one', () => {
    const { content, ctl } = makeRun();
    ctl.dispatch({ type: 'chooseRegion', region: 'reedwater' });
    finishBattle(ctl, { outcome: 'won' });
    expect(roadOf(content, ctl.state)!.joins).toBeNull();
    const short = structuredClone(ctl.state);
    short.run!.party = ['wren'];
    expect(roadOf(content, short)!.joins).toBe('osric');
    short.run!.party = ['wren', 'osric'];
    expect(roadOf(content, short)!.joins).toBe('hesper');
    short.run!.party = ['wren', 'osric', 'hesper'];
    expect(roadOf(content, short)!.joins).toBeNull();
  });
});

describe('run screens on the real rules', () => {
  it('chooseRegion lists every region, open ones from the legal actions, with decks', () => {
    const { content, ctl } = makeRun();
    expect(screenOf(ctl.state)).toBe('chooseRegion');
    const regions = regionsOf(content, ctl.state.run!, ctl.legal());
    expect(regions.filter((r) => r.open).map((r) => r.id)).toEqual(
      Object.values(content.regions)
        .filter((r) => r.order === 'free')
        .map((r) => r.id),
    );
    const reed = regions.find((r) => r.id === 'reedwater')!;
    expect(reed.blurb).toBe(t('regions.reedwater.intro'));
    expect(reed.battles).toBe(4); // flow15: three lesson battles, then the boss
    expect(reed.deck.reduce((n, d) => n + d.count, 0)).toBeGreaterThan(0);
    expect(regions.find((r) => r.last)?.open).toBe(false);
  });

  // flow15: the Reedwater teaches over three battles; the Gale Cliffs keep one and a boss.
  it('the strip counts battle N of 2 and marks the boss', () => {
    const { content, ctl } = makeRun();
    ctl.dispatch({ type: 'chooseRegion', region: 'gale-cliffs' });
    let p = progressOf(content, ctl.state.run!);
    expect(p.regionName).toBe('The Gale Cliffs');
    expect(p.battleLabel).toBe(t('runView.battleLabel', { n: 1, of: 2 }));
    expect(p.pips.map((x) => x.state)).toEqual(['now', 'todo']);
    expect(p.pips[1]?.boss).toBe(true);
    finishBattle(ctl, { outcome: 'won' });
    p = progressOf(content, ctl.state.run!);
    expect(p.pips.map((x) => x.state)).toEqual(['done', 'todo']);
  });

  it('reward shows the hearts the rules mended: +3 clean, +2 after houses were hit (D-032)', () => {
    const { content, ctl } = makeRun();
    ctl.dispatch({ type: 'chooseRegion', region: 'gale-cliffs' });
    finishBattle(ctl, { outcome: 'won', housesHit: 3 });
    expect(screenOf(ctl.state)).toBe('reward');
    const r = rewardOf(content, ctl.state)!;
    expect(r.clean).toBe(false);
    expect(r.housesHit).toBe(3);
    expect(r.glassBefore).toBe(7);
    expect(r.glassAfter).toBe(ctl.state.run!.glass);
    expect(r.mended).toBe(r.glassAfter - r.glassBefore);
    expect(r.mended).toBe(2); // D-032: a win heals 2 (3 when clean)
    expect(r.core).toBe(false);
    expect(r.page).toBeNull();
    expect(r.next).toBe(t('runView.next.boss', { n: 2, of: 2 }));
    expect(r.go).toBe(t('runView.go.boss'));

    const again = makeRun();
    again.ctl.dispatch({ type: 'chooseRegion', region: 'gale-cliffs' });
    // Start this battle with hearts missing, so a clean win has room to mend (one battle a region now).
    const low = structuredClone(again.ctl.state);
    low.run!.glass -= 3;
    low.battle!.glass -= 3;
    again.ctl.reset(low);
    finishBattle(again.ctl, { outcome: 'won' });
    const clean = rewardOf(again.content, again.ctl.state)!;
    expect(clean.clean).toBe(true);
    expect(clean.mended).toBe(3); // D-032: a clean win heals 3
    expect(clean.next).toBe(t('runView.next.boss', { n: 2, of: 2 }));
  });

  it('a region boss pays a core and a page, then the core screen offers three upgrades', () => {
    const { content, ctl } = makeRun();
    ctl.dispatch({ type: 'chooseRegion', region: 'gale-cliffs' });
    for (let i = 0; i < 1; i++) {
      finishBattle(ctl, { outcome: 'won' });
      ctl.dispatch({ type: 'continue' });
    }
    expect(ctl.state.battle?.kind).toBe('boss');
    finishBattle(ctl, { outcome: 'won', housesHit: 2 });
    const r = rewardOf(content, ctl.state)!;
    expect(r.core).toBe(true);
    expect(r.page?.number).toBe(1);
    expect(r.page?.of).toBe(3);
    // The first page found is the guild's first record, whichever region it came from.
    expect(r.page?.page.title).toBe(content.text.records[0]?.title);
    expect(r.next).toBe(t('runView.next.upgrade'));
    expect(r.go).toBe(t('runView.go.upgrade'));

    ctl.dispatch({ type: 'continue' });
    expect(screenOf(ctl.state)).toBe('upgrade');
    const choices = coreChoicesOf(content, ctl.state.run!, ctl.legal());
    // refine3 #9: three upgrades on offer, in squad order, plus the hearts card (full: greyed).
    expect(choices.upgrades).toHaveLength(3);
    const order = ['wren', 'osric', 'hesper'];
    const ws = choices.upgrades.map((u) => order.indexOf(u.wright));
    expect(ws).toEqual(ws.slice().sort((a, b) => a - b));
    expect(choices.upgrades.every((u) => u.open && !u.owned && u.text.length > 0)).toBe(true);
    expect(choices.upgrades.map((u) => u.id).sort()).toEqual(
      offeredUpgrades(content, ctl.state.run!),
    );
    expect(choices.mend === null).toBe(choices.heartsFull);
    expect(choices.skip).not.toBeNull();
    expect(choices.other).toEqual([]);

    const taken = choices.upgrades[0]!.id;
    ctl.dispatch({ type: 'pickUpgrade', upgrade: taken });
    expect(screenOf(ctl.state)).toBe('chooseRegion');
    expect(ctl.state.run!.upgrades).toEqual([taken]);
    const after = regionsOf(content, ctl.state.run!, ctl.legal());
    expect(after.find((x) => x.id === 'gale-cliffs')?.done).toBe(true);
    expect(after.find((x) => x.id === 'gale-cliffs')?.open).toBe(false);
  });

  it('with the glass below the max, the core screen offers Mend the glass (D-020)', () => {
    const { content, ctl } = makeRun();
    ctl.dispatch({ type: 'chooseRegion', region: 'gale-cliffs' });
    for (let i = 0; i < 1; i++) {
      finishBattle(ctl, { outcome: 'won', housesHit: 3 });
      ctl.dispatch({ type: 'continue' });
    }
    finishBattle(ctl, { outcome: 'won', housesHit: 3 });
    ctl.dispatch({ type: 'continue' });
    const run = ctl.state.run!;
    expect(run.glass).toBeLessThan(run.glassMax);
    const choices = coreChoicesOf(content, run, ctl.legal());
    expect(choices.mend).toEqual({ action: { type: 'mendGlass' }, marks: 2 });
    const before = run.glass;
    ctl.dispatch(choices.mend!.action);
    expect(ctl.state.run!.glass).toBe(Math.min(run.glassMax, before + 2));
    expect(ctl.state.run!.cores).toBe(0);
    expect(screenOf(ctl.state)).toBe('chooseRegion');
  });

  it('a whole run: three regions, then the Bay, ends won with totals', () => {
    const { content, ctl } = makeRun('whole-run');
    let guard = 0;
    while (ctl.state.run!.stage !== 'won' && guard++ < 60) {
      const stage = ctl.state.run!.stage;
      if (stage === 'chooseRegion') {
        const open = regionsOf(content, ctl.state.run!, ctl.legal()).filter((r) => r.open);
        ctl.dispatch({ type: 'chooseRegion', region: open[0]!.id });
      } else if (stage === 'battle') finishBattle(ctl, { outcome: 'won' });
      else if (stage === 'reward') ctl.dispatch({ type: 'continue' });
      else if (stage === 'upgrade') {
        const c = coreChoicesOf(content, ctl.state.run!, ctl.legal());
        const pick = c.upgrades.find((u) => u.open);
        ctl.dispatch(pick ? { type: 'pickUpgrade', upgrade: pick.id } : (c.skip as Action));
      }
    }
    const run = ctl.state.run!;
    expect(run.stage).toBe('won');
    expect(run.regionsDone).toHaveLength(4);
    expect(run.totals.battlesWon).toBe(9);
    const rows = totalsOf(run);
    expect(rows.find((r) => r.key === 'battlesWon')?.value).toBe('9');
    expect(rows.find((r) => r.key === 'glass')?.value).toBe('10 / 10');
    expect(rows.find((r) => r.key === 'housesHit')?.label).toBe(t('runView.totals.housesHit'));
    // Hero damage shows only when there was some.
    const dmg = rows.find((r) => r.key === 'wrightDamage');
    if (run.totals.wrightDamage > 0) expect(dmg?.label).toBe(t('runView.totals.wrightDamage'));
    else expect(dmg).toBeUndefined();
  });

  it('a loss ends the run on the lost screen with the reason', () => {
    const { ctl } = makeRun('lose');
    ctl.dispatch({ type: 'chooseRegion', region: 'reedwater' });
    finishBattle(ctl, { outcome: 'lost' });
    expect(ctl.state.battle?.phase).toBe('lost');
    expect(screenOf(ctl.state)).toBe('lost');
    expect(ctl.state.battle?.result).toEqual({ outcome: 'lost', reason: 'glassEmpty' });
  });
});

describe('the reward says why the battle was won (ux10, critic9)', () => {
  it('names the win', () => {
    expect(winWhy({ outcome: 'won', reason: 'shoreCleared' }, false)).toBe(
      t('runView.why.shoreCleared'),
    );
    expect(winWhy({ outcome: 'won', reason: 'survived' }, false)).toBe(t('runView.why.survived'));
    expect(winWhy({ outcome: 'won', reason: 'bossDefeated' }, true)).toBe(t('runView.why.boss'));
    expect(winWhy(null, false)).toBe(t('runView.why.battle'));
  });
});

describe('fix23a: the result says houses kept dry, and why the town healed (panel23 #9)', () => {
  it('a hit house is not "saved": the line counts the houses kept dry', () => {
    const line = housesLine({ houses: 3, housesSaved: 2 });
    expect(line).toBe(t('flow.reward.someSaved', { saved: 2, n: 3 }));
    expect(line).not.toMatch(/saved/i);
    expect(housesLine({ houses: 3, housesSaved: 3 })).toBe(t('flow.reward.allSaved', { n: 3 }));
  });
  it('a healed town gives its reason; a clean win its own; no heal, no reason', () => {
    expect(mendWhy({ mended: 2, clean: false })).toBe(t('runView.mend.why'));
    expect(mendWhy({ mended: 3, clean: true })).toBe(t('runView.mend.whyClean'));
    expect(mendWhy({ mended: 0, clean: false })).toBe('');
    expect(t('runView.mend.why')).not.toBe('');
  });
});
