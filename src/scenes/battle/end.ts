/**
 * End of battle: the win's hold and a boss's fall, the result panel (retry, onward), the daily's
 * result card and save, the retry store, and leaving the scene (exit to the run, title or map).
 */

import { createSaveStore } from '@thunderclap-engine/engine/save';
import { t } from '../../content/copy';
import { now } from '../../game/clock';
import { discard, writeSave } from '../../game/controller';
import {
  createDailySave,
  type DailySave,
  type DailySetup,
  dailyResult,
  msUntilNextSquall,
  readRecord,
  recordResult,
  streaks,
  utcDateKey,
} from '../../game/daily';
import { mountDailyCard } from '../../game/daily/card';
import { starsOfResult } from '../../game/daily/record';
import { type StreakView, streakView } from '../../game/daily/streak';
import {
  forgetStart,
  type RetryRecord,
  type RetryStore,
  retrySeconds,
  retryStoreOptions,
  startOf,
} from '../../game/retry';
import { recordStars, type StarredRun } from '../../game/stars';
import { celebrate, rainOut } from '../../render/floaters';
import { battleGoals, battleStars, bonusStarAt } from '../../rules/goals';
import type { GameState } from '../../rules/types';
import { bonusLine } from '../../ui/words';
import { runOver } from '../flow';
import type { BattleCore } from './core';
import type { Exit } from './types';

/**
 * How long a won run battle holds its "Shore cleared" banner before the reward screen. feel27:
 * 1.8 -> 1.5, since the storm-break beat before it (render/playback `WIN_BEAT`) now takes 0.5.
 */
const WIN_HOLD_S = 1.5;
/**
 * bossfeel15: a boss's fall holds less: its set-piece banner went up as the boss began to go
 * down (hud `FALL_BANNER_AT`), so it has already been read through the collapse. Blow to reward
 * is about two seconds; a tap during it skips straight on.
 */
const BOSS_WIN_HOLD_S = 0.2;

/** The daily record's slot (`thunderclap:squallwright:daily`), opened once per page. */
let dailySaveSlot: DailySave | null | undefined;
function openDailySave(): DailySave | null {
  if (dailySaveSlot !== undefined) return dailySaveSlot;
  try {
    dailySaveSlot = createDailySave();
  } catch {
    dailySaveSlot = null;
  }
  return dailySaveSlot;
}

/** The retry slot (D-030a), opened once per page; null where storage is unavailable. */
let retryStore: RetryStore | null | undefined;
export function openRetryStore(): RetryStore | null {
  if (retryStore !== undefined) return retryStore;
  try {
    retryStore = createSaveStore<RetryRecord>(retryStoreOptions());
  } catch {
    retryStore = null;
  }
  return retryStore;
}

/** Today's squall (UTC `date`) is in the record already: the title shows it played (launch1). */
export function dailyPlayed(date: string): boolean {
  const save = openDailySave();
  if (!save) return false;
  try {
    return (readRecord(save).days[date]?.attempts ?? 0) > 0;
  } catch {
    return false;
  }
}

/** fix23a: today's best try is a win (the title's tick is for a won day only). */
export function dailyWon(date: string): boolean {
  const save = openDailySave();
  if (!save) return false;
  try {
    return readRecord(save).days[date]?.best.won === true;
  } catch {
    return false;
  }
}

/** hook28: the daily streak as of `date` (the title's flame). No save: no streak. */
export function dailyStreak(date: string): StreakView {
  const save = openDailySave();
  try {
    return streakView(save ? readRecord(save) : null, date);
  } catch {
    return streakView(null, date);
  }
}

export function mountEnd(scene: BattleCore): void {
  scene.battleOver = battleOver;
  scene.tagDaily = tagDaily;
  scene.exit = exit;

  /** Seconds left before a won run battle moves on to the reward screen; 0 when not waiting. */
  scene.winHold = 0;
  scene.resultHold = null;
  /** bossfeel15: a tap skipped the boss set-piece: go on as soon as the battle settles. */
  scene.skipFall = false;
  scene.bossWin = (s: GameState) => {
    const r = s.battle?.result;
    return r?.outcome === 'won' && (r.reason === 'bossDefeated' || r.reason === 'engineBroken');
  };
  /** A boss battle won by the playback now running, on its way to the run's own screen. */
  scene.bossFallNow = () => {
    const s = scene.state();
    const stage = s.run?.stage;
    return (
      scene.bossWin(s) && (stage === 'reward' || (stage === 'won' && s.run?.mode === 'standard'))
    );
  };
  /** Where the result panel's Continue goes, once the battle has ended. */
  scene.onward = null;
  /** D-032: what a loss of this battle offers ("Try again"), fixed at its start. */
  scene.retry = null;
  /** The lost battle's start, while the loss panel offers to play it again. */
  scene.retryState = null;
  /**
   * A loss that offered a retry is not over until the player says so: "Give up run" reports it
   * (Stormwatch) and empties the slot; "Try again" leaves nothing to report (D-032).
   */
  scene.pendingEnd = null;
  /** The daily's glass per turn (the share text's row), its record and its card. */
  scene.track = null;
  let dailySave: DailySave | null = null;
  scene.dailyCard = null;

  /** The HUD shows the result from the battle's last events; this decides where Continue goes. */
  function battleOver(s: GameState) {
    if (scene.ended) return;
    scene.ended = true;
    scene.checkIntros(s);
    // fix29a (panel23e #3): a won battle with its own result panel (the daily, a replay) holds
    // it, as a run's win holds before its reward: the storm break, the "Town safe!" ribbon and
    // the banner first. The panel then opens already chosen (a replay's Replay/Back, the
    // daily's card), since the end is recorded in the same tick, before the next paint.
    const stage = s.run?.stage;
    const toRun = stage === 'reward' || (stage === 'won' && s.run?.mode === 'standard');
    if (s.battle?.phase === 'won' && !toRun && scene.ui.openHeldResult) {
      const left = scene.skipFall ? 0.01 : scene.bossWin(s) ? BOSS_WIN_HOLD_S : WIN_HOLD_S;
      scene.skipFall = false;
      scene.resultHold = {
        left,
        go: () => {
          scene.ui.openHeldResult?.();
          endBattle(s);
        },
      };
      return;
    }
    endBattle(s);
  }

  /** The battle's end, once its result is on screen: juice, records, reports, where to go. */
  function endBattle(s: GameState) {
    // D-032 (juice): confetti and one ping per star on a win; a soft rain on a loss. The run's
    // last battle leaves its win to the run-won screen next, which has its own confetti and
    // sting (run/flow.ts), so the climax plays once.
    if (s.battle?.phase === 'won') {
      // bossfeel15: a run battle's reward screen rings its stars as they pop (run/flow.ts).
      if (s.run?.stage !== 'won' && s.run?.stage !== 'reward')
        celebrate(battleStars(s.battle) || 1, { bonusAt: bonusStarAt(s.battle) });
    } else rainOut();
    if (scene.daily) return dailyOver(s);
    const won = s.battle!.phase === 'won';
    const report = () => {
      try {
        // D-032: lost attempts of this battle (retried) count as played time in its report.
        const carried = scene.retry ? retrySeconds(openRetryStore(), s) : 0;
        scene.opts.onEnded?.(s, {
          playSeconds: scene.liveSeconds + carried,
          tutorial: scene.taught,
          daily: null,
        });
      } catch {
        // A report never stops the battle's end.
      }
    };
    // D-032: stars for a won run battle (★ win, ★★ at most one house hit, ★★★ none), kept on
    // the run so the reward screen, the run map and the run's end all read them.
    if (won && s.run && s.battle) {
      recordStars(s.run, battleStars(s.battle));
      const live = scene.controller.state.run;
      if (live && live !== s.run) (live as StarredRun).stars = (s.run as StarredRun).stars;
      if (scene.save) writeSave(scene.save, s);
    }
    // D-032: any lost run battle can be played again from its start, with the hearts it began
    // with, as often as the player likes. The slot holds that start at once, so a reload or Quit
    // to title comes back to it. Nothing is reported until the player gives up the run.
    const again =
      !won && scene.retry && s.run
        ? (startOf(openRetryStore(), s) ?? structuredClone(scene.startState))
        : null;
    if (again && s.run) {
      scene.retryState = again;
      if (scene.save) writeSave(scene.save, again);
      scene.pendingEnd = () => {
        report();
        forgetStart(openRetryStore());
        if (scene.save && runOver(s)) discard(scene.save);
      };
      scene.onward = { kind: 'run', state: s, lastHits: scene.turnHits };
      return;
    }
    report();
    // A run's battle: the rules have already settled it into the run (reward, lost or won, and
    // the save holds that), so Continue opens the run scene on it.
    if (s.run) {
      // The run ended with this battle: the slot is emptied now, not on the end screen, so a
      // reload from here offers no Continue for a run that is over.
      if (scene.save && runOver(s)) discard(scene.save);
      scene.onward = won
        ? { kind: 'run', state: s }
        : { kind: 'run', state: s, lastHits: scene.turnHits };
      // One win screen (osric9): a won battle that leads to the run's reward screen shows no
      // result panel of its own. The HUD's banner says why it was won; after a beat (or a tap)
      // the scene goes on to the reward, which shows the glass and the spoils.
      // screens5 (critic4 #7): the run's last win goes the same way, straight to the run-won
      // celebration (which has the confetti, the hearts and the stars), after the banner's beat.
      if (won && (s.run.stage === 'reward' || (s.run.stage === 'won' && s.run.mode === 'standard')))
        scene.winHold = scene.skipFall ? 0.01 : scene.bossWin(s) ? BOSS_WIN_HOLD_S : WIN_HOLD_S;
      scene.skipFall = false;
      return;
    }
    // A battle with no run (an old single-battle save): nothing follows it.
    if (scene.save) discard(scene.save);
    // A lost situation (dev) retries; everything else goes to the title.
    scene.onward =
      (!won && scene.situation) || scene.opts.replay
        ? { kind: 'restart', state: scene.restartState() }
        : { kind: 'title' };
  }

  /**
   * The squall is over: record it (best per date, PD-D3), report it (`onEnded`: Stormwatch,
   * inert if the hub URL is null), and show the daily card on the HUD's result panel. Continue
   * goes to the title; the card's second button plays the same squall again.
   */
  function dailyOver(s: GameState) {
    if (!scene.daily || !s.battle) return;
    scene.track?.note(s.battle);
    const result = dailyResult(scene.daily, s.battle, scene.track?.losses() ?? []);
    dailySave ??= openDailySave();
    const record = dailySave ? recordResult(dailySave, result) : null;
    const day = record?.days[result.date];
    try {
      scene.opts.onEnded?.(s, {
        playSeconds: scene.liveSeconds,
        tutorial: false,
        daily: { date: result.date, attempt: day?.attempts ?? 1 },
      });
    } catch {
      // A report never stops the battle's end.
    }
    const dw = scene.words?.daily;
    scene.onward = { kind: 'title' };
    const panel = scene.doc.querySelector<HTMLElement>('.sw-result');
    const host = scene.doc.createElement('div');
    host.className = 'sw-daily';
    host.dataset.testid = 'daily-result';
    // fix30a (panel23f-a): a missed bonus is named under the stars, when the card shows this
    // try (or a best with the same stars) and this try won without it.
    const shown = day?.best ?? result;
    const bonus = s.battle.bonus ? battleGoals(s.battle).find((g) => g.id === 'bonus') : null;
    const missed =
      result.won &&
      bonus?.state === 'missed' &&
      s.battle.bonus &&
      starsOfResult(shown) === starsOfResult(result)
        ? t('battle.bonus.missed', { goal: bonusLine(s.battle.bonus) })
        : null;
    scene.dailyCard = mountDailyCard(host, {
      result: shown,
      missed,
      number: scene.daily.number,
      streaks: record ? streaks(record, utcDateKey(now())) : null,
      // hook28: "come back tomorrow", with the streak and the wait, from the one clock.
      comeback: record
        ? { days: streakView(record, utcDateKey(now())).days, msToNext: msUntilNextSquall(now()) }
        : null,
      attempts: day?.attempts ?? 1,
      // One closing line: the streak, the tries and what a replay does (critic, launch1).
      done: true,
      action: {
        label: dw?.retry ?? t('daily.retry'),
        // Leaving the scene disposes the HUD, which closes its result panel.
        run: () => exit({ kind: 'restart', state: scene.freshState() }),
      },
    });
    if (panel) {
      panel.classList.add('sw-result--daily');
      panel.insertBefore(host, panel.querySelector('.sw-panel__row'));
      // One way out: Continue (to the title). "Quit to title" would say the same thing.
      const row = panel.querySelector('.sw-panel__row');
      const buttons = row ? [...row.querySelectorAll('button')] : [];
      for (const b of buttons.slice(1)) b.hidden = true;
      // fit34: when the card is taller than the room it scrolls above Continue; say so.
      const more = () => {
        host.toggleAttribute(
          'data-more',
          host.scrollHeight - host.scrollTop - host.clientHeight > 4,
        );
      };
      host.addEventListener('scroll', more, { passive: true });
      if (typeof ResizeObserver === 'function') {
        const seen = new ResizeObserver(more);
        seen.observe(host);
        if (host.firstElementChild) seen.observe(host.firstElementChild);
      }
      more();
    } else {
      // No HUD result panel (a stand-in HUD): the card sits over the board on its own.
      host.classList.add('sw-daily--alone');
      scene.ctx.ui.layers.panels.append(host);
    }
  }

  /**
   * The Daily Squall says so all battle long (critic, launch1: nothing in the battle said it was
   * the daily): "Daily Squall #3 · Almanac" on the Almanac card's label on a wide screen.
   * fix25b (panel23c P7): on a phone the weather chip has no room for it (the tab sat on
   * "Next: Frost"), so "Daily #3" is a small tab of its own over the sky, under the help line in
   * portrait and under the town chip in landscape. A stand-in HUD without the card is left alone.
   */
  function tagDaily(d: DailySetup) {
    const label = scene.doc.querySelector<HTMLElement>('.sw-alm > .sw-label');
    if (!label || scene.doc.querySelector('.sw-daily-tag')) return;
    const tag = scene.doc.createElement('span');
    tag.className = 'sw-daily-tag';
    tag.dataset.testid = 'daily-tag';
    const title = scene.words?.daily?.title ?? t('daily.title');
    const full = scene.doc.createElement('span');
    full.className = 'sw-daily-tag__full';
    full.textContent = title;
    const short = scene.doc.createElement('span');
    short.className = 'sw-daily-tag__short';
    short.textContent = title.split(' ')[0] ?? title;
    tag.append(full, short, d.number >= 1 ? ` #${d.number}` : '');
    tag.setAttribute('aria-label', d.number >= 1 ? `${title} #${d.number}` : title);
    const layer = scene.ctx.ui.layers.layout;
    const place = () => {
      const form = scene.doc.querySelector<HTMLElement>('.tc-overlay')?.dataset.formFactor ?? '';
      const anchor = form.startsWith('phone')
        ? scene.doc.querySelector<HTMLElement>(form === 'phone-portrait' ? '.sw-read' : '.sw-glass')
        : null;
      if (!anchor) {
        tag.classList.remove('sw-daily-tag--float');
        tag.style.left = tag.style.top = '';
        if (tag.parentElement !== label) label.prepend(tag);
        return;
      }
      tag.classList.add('sw-daily-tag--float');
      if (tag.parentElement !== layer) layer.append(tag);
      const a = anchor.getBoundingClientRect();
      const host = layer.getBoundingClientRect();
      tag.style.left = `${Math.round(a.left - host.left + 4)}px`;
      tag.style.top = `${Math.round(a.bottom - host.top + 4)}px`;
    };
    place();
    const win = scene.doc.defaultView;
    win?.addEventListener('resize', place);
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    const overlay = scene.doc.querySelector('.tc-overlay');
    if (watch && overlay) watch.observe(overlay);
    for (const sel of ['.sw-read', '.sw-glass']) {
      const el = scene.doc.querySelector(sel);
      if (watch && el) watch.observe(el);
    }
    scene.offs.push(() => {
      win?.removeEventListener('resize', place);
      watch?.disconnect();
      tag.remove();
    });
  }

  function exit(to: Exit) {
    if (to.kind === 'title') scene.save?.flush();
    if (scene.save && to.kind !== 'title' && !runOver(to.state)) writeSave(scene.save, to.state);
    scene.opts.onExit?.(to);
  }
}
