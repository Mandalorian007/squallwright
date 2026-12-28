// @vitest-environment happy-dom
// gap33b (PM: the ★ outlook should not need a Hint tap): the bonus pill carries where following
// the Hint leads a pending goal ("On track", "At risk"), its aria label and card say it, and a
// polite live line says each change once.

import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import type { SwCtx } from '../game/engine';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameState } from '../rules/types';
import { createHud, type HudLayer } from './hud';
import { battleOf } from './testing';

let root: HTMLElement;
let overlay: ReturnType<typeof createOverlay>;
let hud: HudLayer;
let state: GameState;

const q = (sel: string) => root.querySelector(sel) as HTMLElement | null;
const chip = () => q('[data-testid="bonus-chip"]');
const tag = () => chip()?.querySelector('.sw-turn__bonusmiss')?.textContent ?? '';
const said = () => q('[data-testid="bonus-say"]')?.textContent ?? '';

function withBonus(bonus: NonNullable<GameState['battle']>['bonus']): void {
  const b = structuredClone(state.battle!);
  b.bonus = bonus;
  delete b.calm;
  b.phase = 'player';
  state = { ...state, battle: b };
  hud.sync(state);
}

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  overlay = createOverlay({ parent: root });
  state = { version: 1, run: null, battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]) };
  hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
  withBonus({ kind: 'fallKill', n: 2, count: 0 });
});

afterEach(() => {
  hud.dispose();
  overlay.destroy();
  root.remove();
});

describe('gap33b: the ★ outlook on the bonus pill', () => {
  it('no reading: no tag, the old aria state', () => {
    expect(chip()?.dataset.outlook).toBeUndefined();
    expect(tag()).toBe('');
    expect(chip()?.getAttribute('aria-label')).toContain(t('battle.bonus.state.pending'));
  });

  it('on track and at risk show as a short tag, in the aria label and the card', () => {
    hud.setBonusOutlook?.('track');
    expect(chip()?.dataset.outlook).toBe('track');
    expect(tag()).toBe(t('battle.bonus.outlook.track'));
    expect(chip()?.getAttribute('aria-label')).toContain(t('battle.bonus.state.track'));
    hud.setBonusOutlook?.('risk');
    expect(chip()?.dataset.outlook).toBe('risk');
    expect(tag()).toBe(t('battle.bonus.outlook.risk'));
    expect(chip()?.getAttribute('aria-label')).toContain(t('battle.bonus.state.risk'));
    chip()?.click();
    expect(q('[data-testid="bonus-card-progress"]')?.textContent).toContain(
      t('battle.bonus.outlook.risk'),
    );
  });

  it('a settled goal keeps its own words: done ✓, failed "Missed"', () => {
    hud.setBonusOutlook?.('risk');
    withBonus({ kind: 'fallKill', n: 2, count: 2, done: true });
    expect(chip()?.dataset.state).toBe('done');
    expect(chip()?.dataset.outlook).toBeUndefined();
    expect(tag()).toBe('');
    withBonus({ kind: 'fallKill', n: 2, count: 0, failed: true });
    expect(tag()).toBe(t('battle.bonus.state.failed'));
    expect(chip()?.dataset.outlook).toBeUndefined();
  });

  it('the live line says each change once, politely, and not a quiet "on track" start', () => {
    const live = q('[data-testid="bonus-say"]');
    expect(live?.getAttribute('aria-live')).toBe('polite');
    hud.setBonusOutlook?.('track');
    expect(said()).toBe('');
    hud.setBonusOutlook?.('risk');
    const risk = said();
    expect(risk).toContain(t('battle.bonus.state.risk'));
    // Re-renders, and an unknown reading in between, say nothing new.
    hud.sync(state);
    hud.setBonusOutlook?.(null);
    hud.setBonusOutlook?.('risk');
    hud.sync(state);
    expect(said()).toBe(risk);
    hud.setBonusOutlook?.('track');
    expect(said()).toContain(t('battle.bonus.state.track'));
  });

  it('every outlook word has a Spanish string', async () => {
    const es = (await import('../content/data/text.es.json')).default as {
      battle: { bonus: { outlook: Record<string, string>; state: Record<string, string> } };
    };
    for (const k of ['track', 'risk']) {
      expect(es.battle.bonus.outlook[k]).toBeTruthy();
      expect(es.battle.bonus.state[k]).toBeTruthy();
    }
  });
});
