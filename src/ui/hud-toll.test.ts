// @vitest-environment happy-dom
/**
 * flow23 (panel23 #3): "Your turn" no longer lands on the enemy turn's house hits. The event
 * queue asks each layer for a lead before a group plays; the HUD holds the "Your turn" step for
 * the turn's toll ("Town −1 / The Brine Beetle hit a house"), after the last hit has played out.
 * A turn that hit nothing holds nothing.
 */
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import type { SwCtx } from '../game/engine';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameEvent, GameState } from '../rules/types';
import { EventQueue, type Player } from '../scenes/event-queue';
import { createHud, type HudLayer } from './hud';
import { HOUSE_S, TOLL_S } from './hud/timing';
import { enemyToll, tollWords } from './hud/toll';
import { battleOf } from './testing';
import { unitName } from './words';

let root: HTMLElement;
let overlay: ReturnType<typeof createOverlay>;
let hud: HudLayer;
let state: GameState;

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  overlay = createOverlay({ parent: root });
  state = { version: 1, run: null, battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]) };
  hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
  hud.sync(state);
});

afterEach(() => {
  hud.dispose();
  overlay.destroy();
  root.remove();
});

const banner = () => root.querySelector('.sw-banner') as HTMLElement;
const title = () => banner().querySelector('.sw-banner__title')?.textContent ?? '';
const note = () => banner().querySelector('.sw-banner__note')?.textContent ?? '';
const step = (s: string, turn = 2) => ({ type: 'step', step: s, turn }) as GameEvent;

function foe() {
  const u = state.battle!.units.find((x) => x.side === 'drowned');
  if (!u) throw new Error('the situation has no Drowned');
  return u;
}

function enemyTurn(hit: boolean): GameEvent[] {
  const u = foe();
  const at = { x: 0, y: 0 };
  return [
    step('drowned'),
    { type: 'attack', unit: u.id, intent: u.intent, tiles: [at] } as unknown as GameEvent,
    ...(hit
      ? [{ type: 'houseHit', at, cause: 'attack', glassBefore: 10, glassAfter: 9 } as GameEvent]
      : []),
    step('player', 3),
  ];
}

/**
 * Play an enemy turn through a real queue with the HUD and a stand-in board layer: the board
 * gives a house hit its beat (HOUSE_S) and notes when "Your turn" (the ribbon) starts.
 */
function playTurn(events: GameEvent[]) {
  const log: { at: number; what: string; title: string; note: string }[] = [];
  let clock = 0;
  const board: Player = {
    play(g) {
      for (const e of g) {
        if (e.type === 'houseHit') log.push({ at: clock, what: 'hit', title: '', note: '' });
        if (e.type === 'step' && e.step === 'player')
          log.push({ at: clock, what: 'yourTurn', title: title(), note: note() });
      }
      return g.some((e) => e.type === 'houseHit') ? HOUSE_S : 0;
    },
    sync() {},
  };
  // The HUD runs ahead of the board, as the scene orders them; its lead is read before both.
  const q = new EventQueue({ players: [hud, board], onBusy: (b) => hud.setBusy(b) });
  hud.heard?.(events);
  q.push(events, state);
  let tollAt = -1;
  let tollWordsSeen = '';
  while (q.busy && clock < 10) {
    clock += 1 / 60;
    q.update(1 / 60);
    if (tollAt < 0 && banner().getAttribute('data-step') === 'toll') {
      tollAt = clock;
      tollWordsSeen = `${title()} ${note()}`;
    }
  }
  return { log, tollAt, tollWordsSeen, clock };
}

describe('the enemy turn toll', () => {
  it('holds "Your turn" until the last house hit has played, then names the loss', () => {
    const { log, tollAt, tollWordsSeen } = playTurn(enemyTurn(true));
    const hit = log.find((l) => l.what === 'hit')!;
    const yours = log.find((l) => l.what === 'yourTurn')!;
    expect(hit).toBeDefined();
    expect(yours).toBeDefined();
    // The toll goes up only once the hit's beat is over (the shake and the town meter's drop).
    expect(tollAt).toBeGreaterThanOrEqual(hit.at + HOUSE_S - 1e-6);
    // "Your turn" waits for the toll's hold on top of that.
    expect(yours.at).toBeGreaterThanOrEqual(hit.at + HOUSE_S + TOLL_S - 1 / 30);
    expect(tollWordsSeen).toContain(t('hud.banner.lossTitle', { n: 1 }));
    expect(tollWordsSeen).toContain(t('hud.banner.hitHouses', { who: unitName(foe().def), n: 1 }));
    // As the ribbon sweeps in, the strip has gone (one announcement at a time).
    expect(banner().hasAttribute('data-on')).toBe(false);
  });

  it('a turn that hit nothing goes straight to "Your turn"', () => {
    const { log, tollAt } = playTurn(enemyTurn(false));
    expect(tollAt).toBe(-1);
    expect(log.find((l) => l.what === 'yourTurn')!.at).toBeLessThan(1 / 30);
  });
});

describe('enemyToll', () => {
  it('counts houses, the town lost and the heroes hurt, and names who did it', () => {
    const u = foe();
    const events = [
      step('weather'),
      { type: 'houseHit', at: { x: 1, y: 1 }, cause: 'squall', glassBefore: 9, glassAfter: 8 },
      step('drowned'),
      { type: 'attack', unit: u.id, intent: u.intent, tiles: [] },
      { type: 'houseHit', at: { x: 0, y: 0 }, cause: 'attack', glassBefore: 8, glassAfter: 7 },
      {
        type: 'damage',
        unit: 'wren',
        at: { x: 2, y: 2 },
        source: 'attack',
        base: 2,
        amount: 2,
        hpBefore: 3,
        hpAfter: 1,
        mods: [],
      },
    ] as unknown as GameEvent[];
    const toll = enemyToll(events, state, null)!;
    expect(toll).toMatchObject({ glass: 2, houses: 2, by: 'mixed', hurt: [{ id: 'wren', n: 2 }] });
    const w = tollWords(toll);
    expect(w.title).toBe(t('hud.banner.lossTitle', { n: 2 }));
    expect(w.note).toContain(t('hud.banner.hitHouses', { who: t('hud.banner.byDrowned'), n: 2 }));
    expect(enemyToll([step('drowned'), step('player', 3)], state, null)).toBeNull();
  });
});
