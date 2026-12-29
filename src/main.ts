/**
 * Boot: the engine, then the scene stack, which opens the title.
 *
 * The game between scenes (R-14, D-024):
 *   title, New run: the run scene (choose a region), then its battle, then the run scene again
 *   (reward, the core, the next region), and so on to the run's end, won or lost, then the title.
 *   Continue opens the saved state where it is: the battle mid-fight, else the run scene.
 *   The Daily Squall is one battle from the title and back (no run, no save).
 *   levels21: the title's Battles list replays any won battle (no run, no run save); its result
 *   offers Replay and Back (to the list). Every won battle keeps its best stars (game/battles).
 * Each scene gets the state from the one before; the run slot mirrors it after every action.
 *
 * Without WebGPU the game's screen (game/boot) names the browsers that work, and nothing else
 * runs. A lost device rebuilds once by a reload, then shows a screen; the run's save is kept.
 *
 * Dev routes (inert in production builds; game/routes.ts):
 *   ?scene=<name>      `title`, `battle` (the saved battle, else a new run's first Reedwater
 *                      battle), or `scenes/dev/<name>.ts` (each lane adds its own; no registration)
 *   ?seed=<n>          the run's seed (`seed-<n>`), for New run and `?scene=battle`
 *   ?situation=<1-9>   a rules situation for the battle, from its start
 *   ?bot=1             the controller's bot plays the battles (read here; not in game/routes.ts);
 *                      such a run never touches the player's save
 *   ?nogpu             show the unsupported-WebGPU screen
 *   window.__sw        the probe: state(), routes, ctx, start(), toTitle() (game/dev.ts),
 *                      `battle`, the live battle's probe (scenes/battle.ts BattleProbe) or null,
 *                      and `run`, the run scene's probe (`run.state()`) or null
 *
 * `#app` carries `data-version` (package version + short commit), `data-ready="true"` once the
 * first scene is up, and `data-scene` (title, run, battle, dev:<name>) for the tests.
 */
import './game/locale-boot';
import './game/fonts';
import { createGame, installCrashScreen } from '@thunderclap-engine/engine';
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { prewarmAudio } from './audio/prewarm';
import { loadContent, SANDBOX_MAP, setupForMap } from './content';
import { type CopyKey, t } from './content/copy';
import { STORY_FOLLOWS } from './content/story';
import { unlockTable } from './content/unlocks';
import {
  type BattleRecord,
  type BattlesSave,
  battleList,
  bestOf,
  createBattlesSave,
  listTotal,
  loadBattles,
  noteWin,
  starSum,
  type WinNote,
  withRunStars,
} from './game/battles';
import { clampPassRects, guardDevice, quietWarmDraws, showUnsupported } from './game/boot';
import { now } from './game/clock';
import { createController, discard, resume, takeLostSave, writeSave } from './game/controller';
import { createCrashGuard, exposeCrashProbe, isChunkLoadError } from './game/crash';
import { dailySetup, squallNumber, utcDateKey } from './game/daily';
import { exposeDev, exposeOverflows } from './game/dev';
import { engineOptions, GAME_TITLE, type SwCtx } from './game/engine';
import { noteBattleWon, watchInstall } from './game/install';
import { keepSaved } from './game/mobile';
import { registerOffline } from './game/offline/register';
import { pickOneMore } from './game/one-more';
import {
  battleEnds,
  bestDailyStreak,
  createRecordsSave,
  loadRecords,
  noteEnd,
  type RecordsSave,
  recordsView,
  runStart,
} from './game/records';
import { type DevRoutes, NO_ROUTES, parseDevRoutes } from './game/routes';
import { migrateSaveKeys } from './game/save-migration';
import { migrateCasualSave } from './game/save-migration-casual';
import { showLostSaveNotice } from './game/save-notice';
import { bootSettings, readSettings } from './game/settings';
import { ensureShellStyles } from './game/styles';
import { loadProgress, resetProgress } from './game/tutorial';
import {
  activeTint,
  chooseScheme,
  createUnlocksSave,
  earnedSchemes,
  extrasFor,
  loadUnlocks,
  markSeen,
  nextUnlock,
  revealOf,
  type UnlocksSave,
  unlockMeter,
  unlockRows,
  unseenUnlocks,
} from './game/unlocks';
import { heroTint, heroTintedCount, setHeroTint } from './render/units/scheme';
import { runDifficulty, withDifficulty } from './rules/difficulty';
import { battleGoals, battleStars } from './rules/goals';
import type { GameState, MapId, RunState, UpgradeId } from './rules/types';
import type { BattleEndInfo } from './scenes/battle';
import {
  type BattleOptions,
  type BattleProbe,
  createBattleScene,
  dailyPlayed,
  dailyStreak,
  dailyWon,
  openTutorialStore,
  savedRunLabel,
} from './scenes/battle';
import { contentAndRules, openSave } from './scenes/battle-deps';
import { continuePlan, newRunState, runOver, tutorialRunBattle } from './scenes/flow';
import { createRunScene } from './scenes/run';
import { createStoryScene, nextStormNudge, storyDue } from './scenes/story';
import { createTitleScene } from './scenes/title';
import {
  battleKey,
  createGameReporter,
  dailyKey,
  installStormwatch,
  usingFakeHub,
} from './stormwatch';
import { installDiscordUi } from './stormwatch/ui';
import { decorateReplayResult, LEVELS_FALLBACK, openBattleList } from './ui/battle-list';
import { type OneMoreView, oneMoreView } from './ui/one-more';
import { LIFETIME_FALLBACK, openRecordsPage, type UnlocksSection } from './ui/records-page';
import { openDifficultyPicker } from './ui/settings';
import { noteStoryWin, openStoryStore, storyWins } from './ui/story-card';
import { bossName } from './ui/words';

// The rename to Squallwright: old save keys move to the new name before any store opens.
migrateSaveKeys();
// settings20: the player's text size and motion choice, on every stylesheet from the first.
bootSettings();

// Stormwatch (D-028): built before anything reads the URL, so a sign-in's `#sw_session` /
// `#sw_error` leaves the address bar first (awaited before createGame). The real client since D-029;
// the no-op client if the hub URL is set back to null.
const stormwatch = installStormwatch();

// Offline play once loaded, in production builds only (game/offline/register.ts).
void registerOffline();
// pwa20: keep the browser's install prompt for the title's "Add to home screen" chip.
watchInstall();

type DevSceneModule = { default: (ctx: SwCtx, routes: DevRoutes) => Scene<unknown, Frame, Camera> };

async function main(root: HTMLElement): Promise<void> {
  const routes = import.meta.env.DEV ? parseDevRoutes(location.search) : NO_ROUTES;
  // Before createGame: the unsupported screen it may show is restyled by this sheet.
  ensureShellStyles(document);
  // harden5 P2.7: no "vertex count of 0" warning from the engine's pipeline warm-up on Chromium.
  quietWarmDraws();
  // death7: a rotate can leave one frame's scissor larger than its new target (onboard1 flake).
  clampPassRects();

  await stormwatch;
  const ctx = await createGame(
    // The game's error boundary decides (game/crash): its own screen for a scene that throws,
    // "New version available" for a stale chunk, nothing for noise or Stormwatch's failures.
    engineOptions(root, { forceUnsupported: routes.noGpu, crash: { isFatal: crash.isFatal } }),
  );
  // No WebGPU (no API, adapter or device): the game's screen replaces the engine's (game/boot).
  if (!ctx) {
    dropBootShell();
    showUnsupported(root);
    root.dataset.scene = 'unsupported';
    return;
  }
  // audio7: the AudioContext is built now, behind the loading shell, so the first tap only
  // resumes it (no ~300 ms stall on the first gesture).
  prewarmAudio(ctx.audio);

  const show = async (scene: Scene<unknown, Frame, Camera>, name: string) => {
    ctx.stack.clear();
    await ctx.stack.push(scene);
    root.dataset.scene = name;
  };
  const bot = import.meta.env.DEV && new URLSearchParams(location.search).get('bot') === '1';
  // Dev runs (situations, bots) never touch the player's run slot.
  const slot = () => (routes.situation || bot ? null : openSave());
  // What Stormwatch is told (D-028): null while it is off, and for dev runs (dev scenes,
  // situations, bots), which never report; a bot reports only to the dev fake hub (e2e). The
  // tutorial's battle and the sandbox don't report either.
  const devRun = !!routes.scene || !!routes.situation || (bot && !usingFakeHub());
  const report = devRun ? null : createGameReporter(loadContent());
  const reportBattle = (s: GameState, info: BattleEndInfo) => {
    const b = s.battle;
    if (!report || !b) return;
    if (info.daily) {
      if (b.mapId === SANDBOX_MAP) return;
      const { date, attempt } = info.daily;
      report.battleEnded({
        key: dailyKey(date, attempt),
        battle: b,
        run: null,
        playSeconds: info.playSeconds,
        dailyDate: date,
      });
      return;
    }
    if (!s.run) return;
    if (!info.tutorial && b.mapId !== SANDBOX_MAP) {
      report.battleEnded({
        key: battleKey(s.run, b),
        battle: b,
        run: s.run,
        playSeconds: info.playSeconds,
      });
    }
    if (runOver(s)) report.runEnded(s.run);
  };
  let probe: BattleProbe | null = null;
  let runProbe: { state(): GameState } | null = null;

  // levels21: the best-stars record (game/battles.ts). Dev runs (situations, bots) never write it.
  let battlesSlot: BattlesSave | null | undefined;
  const battlesSave = (): BattlesSave | null => {
    if (routes.situation || bot) return null;
    if (battlesSlot === undefined) {
      try {
        battlesSlot = createBattlesSave();
      } catch {
        battlesSlot = null;
      }
    }
    return battlesSlot;
  };
  // records21: the lifetime record (game/records.ts); the same dev runs never write it.
  let recordsSlot: RecordsSave | null | undefined;
  const recordsSave = (): RecordsSave | null => {
    if (routes.situation || bot) return null;
    if (recordsSlot === undefined) {
      try {
        recordsSlot = createRecordsSave();
      } catch {
        recordsSlot = null;
      }
    }
    return recordsSlot;
  };
  // unlocks21: star unlocks (game/unlocks.ts). Earned ones come from the star total; the slot keeps
  // only the chosen hero colours and which unlocks were revealed. The same dev runs never write it.
  let unlocksSlot: UnlocksSave | null | undefined;
  const unlocksSave = (): UnlocksSave | null => {
    if (routes.situation || bot) return null;
    if (unlocksSlot === undefined) {
      try {
        unlocksSlot = createUnlocksSave();
      } catch {
        unlocksSlot = null;
      }
    }
    return unlocksSlot;
  };
  const unlocks = () => unlockTable(loadContent().upgrades);
  const totalStars = () => starSum(loadBattles(battlesSave()));
  /** The chosen hero colours (if earned) onto the unit tint. */
  const applyScheme = () =>
    setHeroTint(activeTint(unlocks(), totalStars(), loadUnlocks(unlocksSave())));
  /** Upgrades a new run may offer beyond the base six (none for bots and situations). */
  const runExtras = () => (bot || routes.situation ? [] : extrasFor(unlocks(), totalStars()));
  const upgradeName = (id: string) => loadContent().upgrades[id as UpgradeId]?.name ?? id;
  const heroOf = (id: string) => {
    const w = loadContent().upgrades[id as UpgradeId]?.wright;
    return w ? (loadContent().units[w]?.name ?? w) : '';
  };
  const schemeName = (id: string) => t(`unlocks.schemes.${id}` as CopyKey);
  /** depth24: the reward's "★ 14/15 to unlock …" line: the next unlock and the stars so far. */
  /** feel27: the stars the last battle added to the record (the meter's fresh pips). */
  let lastGain = 0;
  const unlockNext = () => {
    const got = totalStars();
    const u = nextUnlock(unlocks(), got);
    const m = unlockMeter(unlocks(), got, lastGain);
    if (!u || !m) return null;
    const name = u.upgrade
      ? upgradeName(u.upgrade)
      : t('unlocks.schemeName', { name: schemeName(u.scheme ?? '') });
    return { got, need: u.stars, name, pips: m.pips, lit: m.lit, fresh: m.fresh };
  };
  /** hook28: the one next step (the cheapest star still to earn), for a run's end and Battles. */
  const oneMore = (skip?: MapId | null): OneMoreView | null => {
    if (bot || routes.situation) return null;
    const list = battleList(loadContent(), loadBattles(battlesSave()), bossName);
    const pick = pickOneMore(list, skip);
    return pick ? oneMoreView(pick, unlockNext(), listTotal(list)) : null;
  };
  /** fix29b: the height a one-line unlock toast needs under the run screen's buttons. */
  const UNLOCK_TOAST_ROOM_PX = 44;
  /** "New: …" for each unlock crossed and not yet revealed, then marked seen. */
  const revealUnlocks = (delay: number) => {
    const save = unlocksSave();
    if (!save) return;
    const fresh = unseenUnlocks(unlocks(), totalStars(), loadUnlocks(save));
    const said = revealOf(fresh);
    if (!said) return;
    markSeen(
      save,
      fresh.map((u) => u.id),
    );
    const { lead, more } = said;
    const name = lead.upgrade ? upgradeName(lead.upgrade) : schemeName(lead.scheme ?? '');
    // One toast, always: several new unlocks at once (an old save's stars) become one summary.
    const line =
      more > 0
        ? t('unlocks.newMany', { name, more })
        : lead.upgrade
          ? t('unlocks.newUpgrade', { name, hero: heroOf(lead.upgrade) })
          : t('unlocks.newScheme', { name });
    window.setTimeout(() => {
      try {
        // Under a calm screen's header (the run strip), as the hub's toast queue places them;
        // fix29b: on a reward card that would cover its heading ("You held on"), so it goes under
        // the screen's buttons instead when there is room there for it.
        const stack = (ctx.ui.toasts as { element?: HTMLElement }).element;
        const below = document.querySelector<HTMLElement>('[data-testid="run-strip"]');
        const layer = stack
          ? ((stack.offsetParent as HTMLElement | null) ?? stack.parentElement)
          : null;
        if (stack && below?.isConnected && layer) {
          const lr = layer.getBoundingClientRect();
          const scale = layer.offsetHeight > 0 ? lr.height / layer.offsetHeight : 1;
          const foot = document.querySelector<HTMLElement>('.sw-run__foot');
          const fb = foot?.isConnected ? foot.getBoundingClientRect().bottom : Number.NaN;
          const under =
            fb + UNLOCK_TOAST_ROOM_PX <= lr.bottom ? fb : below.getBoundingClientRect().bottom;
          const top = (under - lr.top) / (scale || 1) + 6;
          stack.style.top = `${Math.max(0, Math.round(top))}px`;
          window.setTimeout(() => {
            if (stack.style.top === `${Math.max(0, Math.round(top))}px` && !stack.dataset.swCalm)
              stack.style.removeProperty('top');
          }, 6000);
        }
        const span = document.createElement('span');
        span.className = 'sw-disc-toast';
        span.dataset.testid = 'unlock-toast';
        span.textContent = line;
        ctx.ui.toasts.show(span, { tone: 'success', duration: 5200 });
      } catch {
        // A toast that can't show is never the player's problem.
      }
    }, delay);
  };
  /** The Records page's Unlocks section. */
  const unlocksSection = (): UnlocksSection => {
    const table = unlocks();
    const stars = totalStars();
    return {
      got: stars,
      rows: unlockRows(table, stars).map((r) => ({
        id: r.id,
        name: r.kind === 'upgrade' ? upgradeName(r.of) : schemeName(r.of),
        line:
          r.kind === 'upgrade'
            ? t('unlocks.upgradeLine', { hero: heroOf(r.of) })
            : t('unlocks.schemeLine'),
        stars: r.stars,
        earned: r.earned,
      })),
      schemes: earnedSchemes(table, stars).map((id) => ({ id, name: schemeName(id) })),
      chosen: loadUnlocks(unlocksSave()).scheme,
      onScheme: (id) => {
        chooseScheme(unlocksSave(), unlocks(), totalStars(), id);
        applyScheme();
      },
    };
  };
  const levelsWords = () => loadContent().text.levels ?? LEVELS_FALLBACK;
  /** A won battle (a run's or a replay; never the daily or the sandbox) keeps its best stars. */
  const keepBest = (s: GameState, daily: boolean): WinNote | null => {
    const b = s.battle;
    if (daily || !b || b.phase !== 'won' || b.mapId === SANDBOX_MAP) return null;
    const save = battlesSave();
    // fix26b: with the goals this win met, so the Battles list can name the one still to earn.
    const met = battleGoals(b).flatMap((g) => (g.state === 'met' ? [g.id] : []));
    return save ? noteWin(save, b.mapId, battleStars(b), met) : null;
  };
  /** Stars a saved run earned before the record existed, folded in once at boot. */
  const keepRunStars = (run: RunState | null | undefined) => {
    const save = battlesSave();
    if (!save || !run) return;
    const rec: BattleRecord = loadBattles(save);
    const next = withRunStars(rec, run, (r) => loadContent().regions[r]?.bossMap);
    if (starSum(next) === starSum(rec)) return;
    try {
      save.set(next);
      save.flush();
    } catch {
      // Best effort.
    }
  };

  /**
   * story13: a story scene not yet seen plays first (the prologue before a run's first battle,
   * "The Eye" before the final; a boss's scene or the ending after), then `next`. Never for bots,
   * situations or the daily.
   */
  const withStory = (
    state: GameState | null | undefined,
    when: 'before' | 'after',
    next: () => Promise<void>,
  ): Promise<void> => {
    const id = !state || bot || routes.situation ? null : storyDue(state, when);
    if (!id) return next();
    probe = null;
    runProbe = null;
    return show(
      createStoryScene(ctx, {
        id,
        state: state ?? null,
        // story21: a scene with a follow-up (the ending's "Same time next storm?") plays it next.
        onDone: () => void (STORY_FOLLOWS[id] ? withStory(state, when, next) : next()),
      }),
      'story',
    );
  };

  const battle = (extra: Partial<BattleOptions> = {}): Promise<void> =>
    extra.daily ? openBattle(extra) : withStory(extra.start, 'before', () => openBattle(extra));

  const openBattle = (extra: Partial<BattleOptions> = {}) => {
    runProbe = null;
    const scene = createBattleScene(ctx, {
      seed: routes.seed,
      situation: routes.situation,
      bot,
      ...extra,
      onEnded: (s, info) => {
        // pwa20: the first won battle makes the title's "Add to home screen" chip due.
        if (!devRun && s.battle?.phase === 'won') noteBattleWon();
        const had = totalStars();
        const best = keepBest(s, !!info.daily);
        lastGain = Math.max(0, totalStars() - had);
        // records21: lifetime counts and the local achievements.
        for (const e of battleEnds(s, info, loadContent(), SANDBOX_MAP)) noteEnd(recordsSave(), e);
        // levels21: a replay's result reads Replay / Back, with the best stars under its own.
        if (extra.replay && s.battle) {
          const mapId = s.battle.mapId;
          decorateReplayResult(
            document,
            best ?? { best: bestOf(loadBattles(battlesSave()), mapId), improved: false },
            levelsWords(),
            s.battle,
            // fix26d: the stars' progress to the next unlock, as on a first clear.
            s.battle.phase === 'won' && !bot ? unlockNext() : null,
          );
        }
        if (report) reportBattle(s, info);
      },
      onExit: (to) => {
        // levels21: a replay's Replay plays it again; Back (or Quit) returns to the list.
        if (extra.replay) {
          if (to.kind === 'restart')
            void openBattle({ start: to.state, noSave: true, replay: true });
          else void toTitle({ battles: true });
        } else if (to.kind === 'title') void toTitle();
        // A run's battle is over: its reward, or the run's end, on the run scene.
        else if (to.kind === 'run') void toRun(to.state, true, to.lastHits);
        // A daily's "Play it again" stays a daily (no run save, the daily card at the end).
        else void battle({ start: to.state, daily: extra.daily });
      },
    });
    probe = scene.probe;
    return show(scene, 'battle');
  };
  const toBattle = () => battle();

  /**
   * The run's screens between battles. `fromBattle`: the battle that led here has played its
   * sounds (the run's end stinger among them).
   */
  const toRun = (state: GameState, fromBattle = false, lastHits?: number): Promise<void> =>
    fromBattle
      ? withStory(state, 'after', () => openRun(state, fromBattle, lastHits))
      : openRun(state, fromBattle, lastHits);

  const openRun = (given: GameState, fromBattle = false, lastHits?: number) => {
    probe = null;
    // unlocks21: a threshold the last win crossed, said on the calm run screen (not over the board).
    if (fromBattle) revealUnlocks(700);
    const save = slot();
    // The run is over: its end screen is the last of it, and the slot is emptied.
    const over = runOver(given);
    // difficulty20: a level changed in Settings applies from the run's next battle.
    const state = over || bot ? given : withDifficulty(given, readSettings().difficulty);
    if (save && over) discard(save);
    // story21: a won run turns the title's line into "Same time next storm?".
    if (over && given.run?.stage === 'won' && given.run.mode === 'standard' && !bot)
      noteStoryWin(openStoryStore(), runDifficulty(given.run));
    const controller = createController(contentAndRules().rules, {
      initial: state,
      save: over ? null : save,
    });
    runProbe = { state: () => controller.state };
    return show(
      createRunScene(ctx, {
        controller,
        content: loadContent(),
        endStingerPlayed: fromBattle,
        ...(lastHits !== undefined ? { lastHits } : {}),
        onBattle: (s) => void battle({ start: s }),
        onNewRun: () => void pickThenNewRun(),
        onQuit: () => void toTitle(),
        ...(bot ? {} : { unlockNext }),
        ...(over || bot
          ? {}
          : { level: (g: GameState) => withDifficulty(g, readSettings().difficulty) }),
        oneMore: () => oneMore(),
        onOneMore: (id) => void replayBattle(id),
      }),
      'run',
    );
  };

  /**
   * difficulty20: "How stormy?" is asked once, at the first new run after a run has been played
   * (never on a first-timer's tutorial run), then new runs start at the saved level; Settings
   * changes it. Back returns to the title and asks again next time. Bot runs never ask.
   */
  const pickThenNewRun = () => {
    const due = !bot && !readSettings().seenPicker && loadRecords(recordsSave()).runsStarted >= 1;
    if (!due) return newRun();
    openDifficultyPicker({
      stack: ctx.ui.stack,
      doc: ctx.ui.layers.panels.ownerDocument,
      onPick: () => void newRun(),
      onBack: () => void toTitle(),
    });
  };

  /** A new run at its region map (`?seed=<n>` fixes its seed in dev), at the saved level. */
  const newRun = () => {
    const seed = routes.seed !== null ? `seed-${routes.seed}` : `run-${Date.now().toString(36)}`;
    const rules = contentAndRules().rules;
    const level = readSettings().difficulty;
    const save = slot();
    // A first-timer goes straight into the battle that teaches (clarity, critic C4): the region
    // map means nothing before one battle is played. It opens once the tutorial has been finished.
    // Bot runs (dev) keep the map.
    // The run this one replaces (Stormwatch: abandoned after a battle won counts as lost).
    const previous = report && save ? (resume(save)?.run ?? null) : null;
    const store = openTutorialStore();
    if (!bot && store && !loadProgress(store).finished) {
      // D-030a: the first battle is the one built to teach (Millrace, one house in reach).
      const first = tutorialRunBattle(rules, seed, level);
      if (first.run) report?.runBegun(first.run, previous);
      if (first.run) noteEnd(recordsSave(), runStart(first.run));
      if (save) writeSave(save, first);
      return battle({ start: first });
    }
    const state = newRunState(rules, seed, level, runExtras());
    if (state.run) report?.runBegun(state.run, previous);
    if (state.run) noteEnd(recordsSave(), runStart(state.run));
    if (save) writeSave(save, state);
    return toRun(state);
  };

  /** levels21: one won battle again, outside any run (no run save, Town health untouched). */
  const replayBattle = (mapId: MapId): Promise<void> => {
    const pack = loadContent();
    const map = pack.maps[mapId];
    if (!map) return toTitle({ battles: true });
    const region = pack.regions[map.region];
    const seed = `replay-${mapId}-${Date.now().toString(36)}`;
    const level = bot ? 'squall' : readSettings().difficulty;
    const setup = {
      ...setupForMap(pack, mapId, { seed }),
      // As a run plays it: the map's own deck and Drowned, else its region's.
      ...(region
        ? { deck: map.deck ?? region.deck, enemyPool: map.enemyPool ?? region.enemyPool }
        : {}),
      // polish31 (panel23g-b #4): at the level set in Settings, as a run's battle plays it (its
      // TEMPEST tag and no Hint on Tempest, halved waves on Calm). Bot replays stay at Squall.
      ...(level !== 'squall' ? { difficulty: level } : {}),
    };
    const battle = contentAndRules().rules.newBattle(setup);
    return openBattle({ start: { version: 1, run: null, battle }, noSave: true, replay: true });
  };

  /** Continue: the saved state, exactly where it is. */
  const resumeRun = () => {
    const save = slot();
    const saved = save ? resume(save) : null;
    // cont34: the same plan the title's label reads (scenes/battle/save.ts savedRunLabel).
    const plan = continuePlan(loadContent(), saved);
    if (!saved || !plan) return newRun();
    return plan.scene === 'run' ? toRun(saved) : battle({ start: saved });
  };

  const toTitle = (opts: { battles?: boolean } = {}) => {
    // unlocks21: the hero colours, and any unlock not yet revealed (stars from before, a Continue).
    applyScheme();
    revealUnlocks(700);
    probe = null;
    runProbe = null;
    // Dev runs (situations, bots) never offer to continue the player's save.
    const label = routes.situation || bot ? null : savedRunLabel();
    // The Daily Squall turns over at 00:00 UTC (PD-D1); the title reads the clock as it opens.
    const today = utcDateKey(now());
    // hook28: the daily streak for the flame on the Daily button.
    const streak = bot || routes.situation ? null : dailyStreak(today);
    // "Replay the tutorial" only for a player who has met it (onboard1): to a first-timer it
    // offers to repeat something they have never seen.
    const tutStore = openTutorialStore();
    const tut = tutStore ? loadProgress(tutStore) : null;
    const metTutorial = !!tut && (tut.finished || tut.seen.length > 0);
    // levels21: the Battles list, once a battle is won; its button carries the star total.
    const words = levelsWords();
    const list = battleList(loadContent(), loadBattles(battlesSave()), bossName);
    const total = listTotal(list);
    const view = recordsView(
      loadRecords(recordsSave()),
      loadBattles(battlesSave()),
      bestDailyStreak(),
      loadContent().regions,
    );
    const lifetime = loadContent().text.lifetime ?? LIFETIME_FALLBACK;
    return show(
      createTitleScene(ctx, {
        version: __APP_VERSION__,
        onStart: () => void pickThenNewRun(),
        continueLabel: label,
        onContinue: () => void resumeRun(),
        onDaily: () => void battle({ daily: dailySetup(loadContent(), today) }),
        dailyLabel: `${loadContent().text.daily.title} #${squallNumber(today)}`,
        dailyPlayed: dailyPlayed(today),
        dailyWon: dailyWon(today),
        streak,
        dailyPlayedLabel: t('title.replayDaily', { n: squallNumber(today) }),
        ...(total.got > 0
          ? {
              battles: {
                label: words.title,
                stars: total.got,
                // es37: "of" through copy ("Batallas. Estrellas: 3 de 72").
                starsLabel: t('words.stars.totalAria', {
                  stars: words.stars,
                  got: total.got,
                  of: total.of,
                }),
                openNow: !!opts.battles,
                onOpen: (o) =>
                  openBattleList(ctx.ui.stack, document, {
                    list,
                    total,
                    words,
                    oneMore: oneMore(),
                    onPick: (id) => void replayBattle(id),
                    instant: !!o?.instant,
                  }),
              },
            }
          : {}),
        ...(view.due
          ? {
              records: {
                label: lifetime.title,
                onOpen: () =>
                  openRecordsPage(ctx.ui.stack, document, {
                    ...view,
                    words: lifetime,
                    unlocks: unlocksSection(),
                  }),
              },
            }
          : {}),
        nudge: nextStormNudge(storyWins(openStoryStore())),
        ...(metTutorial
          ? {
              onReplayTutorial: () => {
                if (tutStore) resetProgress(tutStore);
              },
            }
          : {}),
      }),
      'title',
    );
  };

  // The run's save store flushes whenever the page goes to the background (D-014).
  const runSave = openSave();
  // D-032 (flow lane hook): an old 7-glass, 10-fight run is converted to the casual run once.
  migrateCasualSave(runSave, contentAndRules().content, contentAndRules().rules);
  // harden5 P2.5: a save naming a region, map or unit this build doesn't have is dropped here, once,
  // like a corrupt one, so the title never offers to "Continue" into it.
  const booted = runSave ? resume(runSave, { known: contentAndRules().content }) : null;
  // levels21: stars the saved run already earned count in the best-stars record.
  keepRunStars(booted?.run);
  if (runSave) keepSaved(runSave);
  // crash20: a run slot that couldn't be used was backed up and cleared; the title says so once.
  const lostSave = runSave ? takeLostSave(runSave) : false;
  // The crash screen's Back to title, and Vite's stale-chunk event (game/crash).
  crash.setTitle(toTitle);
  crash.watchChunks(window);
  exposeCrashProbe(window);
  // The Discord entry, the run-end line and reward toasts (stormwatch/ui.ts), over the client
  // installed above; nothing at all while Stormwatch is off. Linking flushes the run first.
  installDiscordUi(stormwatch, { ui: ctx.ui, flush: () => runSave?.flush() });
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
      /** The run scene's probe, or null off the run scene. */
      get run() {
        return runProbe;
      },
      /** story21: the run screens as a battle ending at `s` opens them (its story scene first). */
      afterBattle: (s: GameState) => toRun(s, true),
      /** unlocks21: the hero colour tint in effect, and hero instances drawn with one so far. */
      heroTint: () => ({ tint: heroTint(), drawn: heroTintedCount() }),
      /** Write a state into the player's run slot (tests stage a save, then Continue). */
      keep: (state: GameState) => {
        const save = openSave();
        if (save) writeSave(save, state);
      },
    };
    exposeDev(handle);
  }

  applyScheme();
  let opened = false;
  if (import.meta.env.DEV && routes.scene) {
    if (routes.scene === 'battle') {
      await toBattle();
      opened = true;
    } else if (routes.scene !== 'title') {
      const mods = import.meta.glob<DevSceneModule>('./scenes/dev/*.ts');
      const load = mods[`./scenes/dev/${routes.scene}.ts`];
      if (load) {
        const scene = (await load()).default(ctx, routes);
        // A dev scene that is a battle (`?scene=maps`) shows its probe as `__sw.battle` too.
        if ('probe' in scene) probe = (scene as { probe: BattleProbe }).probe;
        await show(scene, `dev:${routes.scene}`);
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
  if (lostSave) showLostSaveNotice(root);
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
/** The game's error boundary (game/crash): one per page, before the engine boots. */
const crash = createCrashGuard({
  root,
  // "Your run is saved" only when there is a run and it reached real storage.
  flush: () => {
    const save = openSave();
    return !!save && save.flush() && save.get().state !== null;
  },
});
main(root).catch((err: unknown) => {
  console.error(err);
  dropBootShell();
  // A stale deploy (a chunk gone from the server) is not a crash: offer the new version.
  if (isChunkLoadError(err)) {
    crash.showUpdate();
    return;
  }
  // The engine shows its own message for the cases it knows; anything else gets the crash card.
  if (root.querySelector('.engine-msg')) return;
  const card = installCrashScreen({ root, title: GAME_TITLE, reload: () => location.reload() });
  card.report(err, { fatal: true });
  card.dispose();
});
