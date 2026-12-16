/**
 * Boot: the engine, then the scene stack, which opens the title (Start goes to the battle).
 *
 * Without WebGPU the game's screen (game/boot) names the browsers that work, and nothing else
 * runs. A lost device rebuilds once by a reload, then shows a screen; the run's save is kept.
 *
 * Dev routes (inert in production builds; game/routes.ts):
 *   ?scene=<name>      `title`, `battle`, or `scenes/dev/<name>.ts` (each lane adds its own;
 *                      no registration)
 *   ?seed=<n>          the battle's seed
 *   ?situation=<1-9>   a rules situation for the battle, from its start
 *   ?bot=1             the controller's bot plays the battle (read here; not in game/routes.ts)
 *   ?nogpu             show the unsupported-WebGPU screen
 *   window.__sw        the probe: state(), routes, ctx, start(), toTitle() (game/dev.ts), and
 *                      `battle`, the live battle's probe (scenes/battle.ts BattleProbe) or null
 *
 * `#app` carries `data-version` (package version + short commit), `data-ready="true"` once the
 * first scene is up, and `data-scene` (title, battle, dev:<name>) for the tests.
 */
import './game/fonts';
import { createGame, installCrashScreen } from '@thunderclap-engine/engine';
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { loadContent } from './content';
import { guardDevice, showUnsupported } from './game/boot';
import { dailySetup, squallNumber, utcDateKey } from './game/daily';
import { exposeDev, exposeOverflows } from './game/dev';
import { engineOptions, GAME_TITLE, type SwCtx } from './game/engine';
import { keepSaved } from './game/mobile';
import { registerOffline } from './game/offline/register';
import { type DevRoutes, NO_ROUTES, parseDevRoutes } from './game/routes';
import { ensureShellStyles } from './game/styles';
import { resetProgress } from './game/tutorial';
import {
  type BattleOptions,
  type BattleProbe,
  createBattleScene,
  openTutorialStore,
  savedRunLabel,
} from './scenes/battle';
import { openSave } from './scenes/battle-deps';
import { createTitleScene } from './scenes/title';

// Offline play once loaded, in production builds only (game/offline/register.ts).
void registerOffline();

type DevSceneModule = { default: (ctx: SwCtx, routes: DevRoutes) => Scene<unknown, Frame, Camera> };

async function main(root: HTMLElement): Promise<void> {
  const routes = import.meta.env.DEV ? parseDevRoutes(location.search) : NO_ROUTES;
  // Before createGame: the unsupported screen it may show is restyled by this sheet.
  ensureShellStyles(document);

  const ctx = await createGame(engineOptions(root, { forceUnsupported: routes.noGpu }));
  // No WebGPU (no API, adapter or device): the game's screen replaces the engine's (game/boot).
  if (!ctx) {
    dropBootShell();
    showUnsupported(root);
    root.dataset.scene = 'unsupported';
    return;
  }

  const show = async (scene: Scene<unknown, Frame, Camera>, name: string) => {
    ctx.stack.clear();
    await ctx.stack.push(scene);
    root.dataset.scene = name;
  };
  const bot = import.meta.env.DEV && new URLSearchParams(location.search).get('bot') === '1';
  let probe: BattleProbe | null = null;
  const battle = (extra: Partial<BattleOptions> = {}) => {
    const scene = createBattleScene(ctx, {
      seed: routes.seed,
      situation: routes.situation,
      bot,
      ...extra,
      onExit: (to) => {
        if (to.kind === 'title') void toTitle();
        // A daily's "Play it again" stays a daily (no run save, the daily card at the end).
        else void battle({ start: to.state, daily: extra.daily });
      },
    });
    probe = scene.probe;
    return show(scene, 'battle');
  };
  const toBattle = () => battle();
  const toTitle = () => {
    probe = null;
    // Dev runs (situations, bots) never offer to continue the player's save.
    const label = routes.situation || bot ? null : savedRunLabel();
    // The Daily Squall turns over at 00:00 UTC (PD-D1); the title reads the clock as it opens.
    const today = utcDateKey(new Date());
    return show(
      createTitleScene(ctx, {
        version: __APP_VERSION__,
        onStart: () => void battle({ fresh: true }),
        continueLabel: label,
        onContinue: () => void battle(),
        onDaily: () => void battle({ daily: dailySetup(loadContent(), utcDateKey(new Date())) }),
        dailyLabel: `${loadContent().text.daily.title} #${squallNumber(today)}`,
        onReplayTutorial: () => {
          const store = openTutorialStore();
          if (store) resetProgress(store);
        },
      }),
      'title',
    );
  };

  // The run's save store flushes whenever the page goes to the background (D-014).
  const runSave = openSave();
  if (runSave) keepSaved(runSave);
  // Device loss: flush the run, rebuild once by a reload, then a screen (game/boot).
  guardDevice(ctx, root, () => runSave?.flush());
  exposeOverflows(ctx);
  if (import.meta.env.DEV) {
    const handle = {
      state: () => ({
        scene: root.dataset.scene ?? null,
        ready: root.dataset.ready === 'true',
        version: root.dataset.version ?? '',
      }),
      routes,
      ctx,
      start: toBattle,
      toTitle,
      /** The live battle's probe, or null off the battle (scenes/battle.ts). */
      get battle() {
        return probe;
      },
    };
    exposeDev(handle);
  }

  let opened = false;
  if (import.meta.env.DEV && routes.scene) {
    if (routes.scene === 'battle') {
      await toBattle();
      opened = true;
    } else if (routes.scene !== 'title') {
      const mods = import.meta.glob<DevSceneModule>('./scenes/dev/*.ts');
      const load = mods[`./scenes/dev/${routes.scene}.ts`];
      if (load) {
        await show((await load()).default(ctx, routes), `dev:${routes.scene}`);
        opened = true;
      } else {
        const known = Object.keys(mods).join(', ') || 'none';
        console.warn(`no dev scene "${routes.scene}"; known: ${known}`);
      }
    }
  }
  if (!opened) await toTitle();

  ctx.loop.start();
  dropBootShell();
  root.dataset.ready = 'true';
}

/** The HTML's own name and loading line (index.html), up until the game draws. */
function dropBootShell(): void {
  document.getElementById('sw-boot')?.remove();
}

const root = document.getElementById('app');
if (!root) throw new Error('#app missing');
// Which build this is, for a bug report and for the tests ("0.0.1+abc1234").
root.dataset.version = __APP_VERSION__;
main(root).catch((err: unknown) => {
  console.error(err);
  dropBootShell();
  // The engine shows its own message for the cases it knows; anything else gets the crash card.
  if (root.querySelector('.engine-msg')) return;
  const card = installCrashScreen({ root, title: GAME_TITLE, reload: () => location.reload() });
  card.report(err, { fatal: true });
  card.dispose();
});
