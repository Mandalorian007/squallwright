// refine3 #9: the core screen offers three upgrades (plus +2 hearts), chosen by the run's seed.

import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules, MEND_CORE, offeredUpgrades, UPGRADE_OFFER } from './index';
import type { GameState, RunState, UpgradeId } from './types';

const content = loadContent();
const rules = createRules(content);

/** A run at the core screen with `cores` cores and `glass` hearts, right after `bosses` bosses. */
function atCoreScreen(seed: string, cores = 1, glass = 10, bosses = 1): GameState {
  const g = rules.newRun({ seed, mode: 'standard', date: null });
  const run = g.run as RunState;
  run.stage = 'upgrade';
  run.cores = cores;
  run.glass = glass;
  run.regionsDone = (Object.keys(content.regions) as RunState['regionsDone']).slice(0, bosses);
  return g;
}

describe('the upgrade offer (refine3 #9)', () => {
  it('offers three open upgrades, the same ones every time for the same run', () => {
    const g = atCoreScreen('offer-a');
    const offer = offeredUpgrades(content, g.run!);
    expect(offer).toHaveLength(UPGRADE_OFFER);
    expect(new Set(offer).size).toBe(UPGRADE_OFFER);
    expect(offeredUpgrades(content, atCoreScreen('offer-a').run!)).toEqual(offer);
    const picks = rules
      .legalActions(g)
      .filter((a) => a.type === 'pickUpgrade')
      .map((a) => (a.type === 'pickUpgrade' ? a.upgrade : null));
    expect(picks).toEqual(offer);
  });

  it('varies with the seed and with the bosses beaten', () => {
    const offers = new Set<string>();
    for (let i = 0; i < 20; i++)
      offers.add(offeredUpgrades(content, atCoreScreen(`s${i}`).run!).join());
    expect(offers.size).toBeGreaterThan(3);
    const first = offeredUpgrades(content, atCoreScreen('offer-b', 1, 10, 1).run!).join();
    const later = [2, 3].map((n) =>
      offeredUpgrades(content, atCoreScreen('offer-b', 1, 10, n).run!).join(),
    );
    expect(later.some((o) => o !== first)).toBe(true);
  });

  it('spreads the offer across the heroes: no hero twice while another has one left', () => {
    for (let i = 0; i < 40; i++) {
      const offer = offeredUpgrades(content, atCoreScreen(`spread${i}`, 1, 10, 1 + (i % 3)).run!);
      const heroes = offer.map((u) => content.upgrades[u].wright);
      expect(new Set(heroes).size).toBe(offer.length);
    }
  });

  it('refuses an upgrade that is not on offer', () => {
    const g = atCoreScreen('offer-c');
    const offer = offeredUpgrades(content, g.run!);
    const off = (Object.keys(content.upgrades) as UpgradeId[]).find((u) => !offer.includes(u))!;
    expect(() => rules.applyAction(g, { type: 'pickUpgrade', upgrade: off })).toThrow(RangeError);
  });

  it('never offers an owned upgrade; a second core moves the next in line up', () => {
    const g = atCoreScreen('offer-d', 2);
    const offer = offeredUpgrades(content, g.run!);
    const taken = offer[0]!;
    const p = rules.previewAction(g, { type: 'pickUpgrade', upgrade: taken });
    const r = rules.applyAction(g, { type: 'pickUpgrade', upgrade: taken });
    expect(JSON.stringify(p.state)).toBe(JSON.stringify(r.state));
    const next = offeredUpgrades(content, r.state.run!);
    expect(next).toHaveLength(UPGRADE_OFFER);
    expect(next).not.toContain(taken);
    for (const u of offer.slice(1)) expect(next).toContain(u);
  });

  it('offers +2 hearts below the max, and it heals exactly that much', () => {
    const g = atCoreScreen('offer-e', 1, 6);
    expect(rules.legalActions(g)).toContainEqual({ type: 'mendGlass' });
    const p = rules.previewAction(g, { type: 'mendGlass' });
    const r = rules.applyAction(g, { type: 'mendGlass' });
    expect(MEND_CORE).toBe(2);
    expect(r.state.run!.glass).toBe(8);
    expect(JSON.stringify(p)).toBe(JSON.stringify({ ...r, summary: p.summary }));
    expect(rules.legalActions(atCoreScreen('offer-e', 1, 10))).not.toContainEqual({
      type: 'mendGlass',
    });
  });
});
