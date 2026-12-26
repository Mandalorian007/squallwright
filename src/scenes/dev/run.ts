/**
 * `?scene=run`: the screens between battles, on the real rules. A seeded `newRun` (`?seed=<n>`,
 * else a fixed seed) through `createRules` over the content pack, with stand-in regions filling
 * the run out to D-013's shape until content has them (scenes/run/testing.ts). Every action goes
 * through a real controller (no save).
 *
 * While the run is in a battle, a dev stand-in panel replaces the board: win it clean, win it
 * with houses hit, or lose it, each through the real rules, so the run settles as it would.
 *
 * Levers for screenshots and e2e, on `window.__swRun`:
 *   jump(name)        a fresh run played to: chooseRegion, battle, reward, bossReward, page,
 *                     upgrade, secondRegion, bay, won, lost
 *   win(housesHit?)   win the current battle; lose() loses it
 *   hurt(marks)       take hearts off the run (never the last), so a core's Mend is offered
 *   state()           the controller's state
 *
 * Dev only: main.ts loads `scenes/dev/*` behind `import.meta.env.DEV`.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { type Controller, createController } from '../../game/controller';
import type { SwCtx } from '../../game/engine';
import type { DevRoutes } from '../../game/routes';
import { createRules } from '../../rules';
import type { GameState } from '../../rules/types';
import { createRunScene } from '../run';
import { finishBattle, runContent } from '../run/testing';
import { progressOf } from '../run/view';

export type Jump =
  | 'chooseRegion'
  | 'battle'
  | 'reward'
  | 'bossReward'
  | 'page'
  | 'upgrade'
  | 'secondRegion'
  | 'bay'
  | 'won'
  | 'lost';

export interface RunLevers {
  jump(name: Jump): void;
  win(housesHit?: number, heroHp?: Readonly<Record<string, number>>): void;
  lose(): void;
  hurt(marks: number): void;
  state(): GameState;
}

export default function createRunDevScene(
  ctx: SwCtx,
  routes: DevRoutes,
): Scene<unknown, Frame, Camera> {
  const content = runContent();
  const rules = createRules(content);
  const seed = `gallery-${routes.seed ?? 1}`;
  const fresh = () => rules.newRun({ seed, mode: 'standard', date: null });
  const ctl: Controller = createController(rules, { initial: fresh() });
  const scene = createRunScene(ctx, {
    controller: ctl,
    content,
    onNewRun: () => reset(fresh()),
    onQuit: () => reset(fresh()),
  });
  const doc = ctx.ui.layers.panels.ownerDocument;
  let stand: HTMLElement | null = null;
  let offSub: (() => void) | null = null;

  const reset = (g: GameState) => {
    ctl.reset(g);
    sync();
  };

  /** Show the controller's state: the flow, or the battle stand-in. */
  const sync = () => {
    scene.flow?.show(ctl.state);
    drawStandIn();
  };

  const drawStandIn = () => {
    if (!stand) return;
    const g = ctl.state;
    const inBattle = g.run?.stage === 'battle' && !!g.battle;
    stand.style.display = inBattle ? 'flex' : 'none';
    if (!inBattle || !g.run || !g.battle) return;
    const p = progressOf(content, g.run);
    const map = content.maps[g.battle.mapId];
    stand.replaceChildren();
    const h = doc.createElement('p');
    h.textContent = `Battle stand-in · ${p.regionName}, ${p.battleLabel}`;
    h.style.cssText =
      'margin:0;font:700 14px var(--sw-font-display);letter-spacing:.08em;text-transform:uppercase;color:var(--sw-bone)';
    const name = doc.createElement('p');
    name.textContent = `${map?.name ?? g.battle.mapId} (${g.battle.kind}) · glass ${g.battle.glass}/${g.battle.glassMax}`;
    name.style.cssText = 'margin:0;font:600 13px var(--sw-font-body);color:var(--sw-bone)';
    const row = doc.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center';
    const btn = (label: string, id: string, fn: () => void) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.testid = id;
      b.style.cssText =
        'min-height:44px;min-width:44px;padding:0 14px;font:700 14px var(--sw-font-display);letter-spacing:.06em;text-transform:uppercase;background:var(--sw-slate);color:var(--sw-bone);border:1px dashed var(--sw-moss);border-radius:4px;cursor:pointer';
      b.addEventListener('click', fn);
      row.append(b);
    };
    btn('Win clean', 'dev-win', () => levers.win(0));
    btn('Win, 2 houses hit', 'dev-win-hit', () => levers.win(2));
    btn('Lose', 'dev-lose', () => levers.lose());
    stand.append(h, name, row);
  };

  const finish = (how: Parameters<typeof finishBattle>[1]) => {
    finishBattle(ctl, how);
    sync();
  };

  const play = (steps: Jump) => {
    ctl.reset(fresh());
    const win = (hits = 0) => finishBattle(ctl, { outcome: 'won', housesHit: hits });
    const cont = () => ctl.dispatch({ type: 'continue' });
    const region = (id: string) => ctl.dispatch({ type: 'chooseRegion', region: id });
    /** Into region `id` and through its battles before the boss (D-032: their count is data). */
    const toBoss = (id: string) => {
      region(id);
      const n = content.regions[id]?.battles ?? 0;
      for (let i = 0; i < n; i++) {
        win(i === 0 ? 1 : 0);
        cont();
      }
    };
    const clearRegion = (id: string, pick: string | null) => {
      toBoss(id);
      win(2);
      cont();
      const legal = ctl.legal();
      const up = legal.find((a) => a.type === 'pickUpgrade' && a.upgrade === pick);
      const skip = legal.find((a) => a.type === 'skipUpgrade');
      if (up) ctl.dispatch(up);
      else if (skip) ctl.dispatch(skip);
    };
    const free = Object.values(content.regions)
      .filter((r) => r.order === 'free')
      .map((r) => r.id);
    const first = free[0]!;
    switch (steps) {
      case 'chooseRegion':
        break;
      case 'battle':
        region(first);
        break;
      case 'reward':
        region(first);
        win(2);
        break;
      case 'bossReward':
      case 'page':
      case 'upgrade':
        toBoss(first);
        win(2);
        if (steps === 'upgrade') cont();
        break;
      case 'secondRegion':
        clearRegion(first, 'arc');
        break;
      case 'bay':
      case 'won':
        free.forEach((id, i) => {
          clearRegion(id, ['arc', 'headwind', 'splinter'][i] ?? null);
        });
        if (steps === 'won') {
          const last = Object.values(content.regions).find((r) => r.order === 'last');
          if (last) region(last.id);
          win(1);
        }
        break;
      case 'lost':
        region(first);
        if ((content.regions[first]?.battles ?? 0) > 0) {
          win(1);
          cont();
        }
        finishBattle(ctl, { outcome: 'lost' });
        break;
    }
    sync();
    // 'page' is now the boss reward itself: the mid-run lore page is gone (critic3 #10).
  };

  const levers: RunLevers = {
    jump: play,
    win: (housesHit = 0, heroHp) =>
      finish({ outcome: 'won', housesHit, ...(heroHp ? { heroHp } : {}) }),
    lose: () => finish({ outcome: 'lost' }),
    hurt: (marks) => {
      const g = structuredClone(ctl.state) as GameState;
      if (g.run) g.run.glass = Math.max(1, g.run.glass - marks);
      reset(g);
    },
    state: () => ctl.state,
  };

  return {
    name: 'dev:run',
    enter() {
      scene.enter?.(undefined);
      stand = doc.createElement('section');
      stand.className = 'sw-screen';
      stand.dataset.testid = 'dev-battle';
      stand.style.cssText +=
        ';pointer-events:auto;gap:12px;background:radial-gradient(ellipse at 50% 40%, var(--sw-tide) -40%, var(--sw-deep-sea) 70%)';
      stand.style.display = 'none';
      ctx.ui.layers.panels.append(stand);
      offSub = ctl.subscribe(() => drawStandIn());
      (window as unknown as { __swRun: RunLevers }).__swRun = levers;
      drawStandIn();
    },
    exit() {
      offSub?.();
      stand?.remove();
      stand = null;
      scene.exit?.();
    },
    update(dt) {
      scene.update?.(dt);
    },
    render(frame, camera, alpha) {
      scene.render?.(frame, camera, alpha);
    },
  };
}
