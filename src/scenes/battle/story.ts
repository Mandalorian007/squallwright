/**
 * Story beats in the battle: a hero's bark after an action settles (story13, src/ui/barks.ts) and
 * the "Now: <weather>" ribbon when the weather turns mid-battle.
 */

import { ribbon } from '../../render/floaters';
import type { GameEvent, GameState, WrightId } from '../../rules/types';
import { flashWeatherChip, weatherChanged, weatherRibbonText } from '../../ui/weather-flash';
import type { BattleCore } from './core';

/** refine3 #7: the weather-change ribbon waits this long after the settle (the turn ribbon's sweep). */
const WEATHER_RIBBON_DELAY_S = 0.6;

export function mountStory(scene: BattleCore): void {
  scene.hearBark = hearBark;
  scene.noteWeather = noteWeather;
  scene.tickWeatherRibbon = tickWeatherRibbon;

  /** story13: the heroes' one-liners, and what the last dispatch was played from. */
  scene.barks = null;
  scene.barkFrom = null;
  /** story17: house hits in an end-turn forecast (a bark knows when a move saved a house). */
  scene.houseDoom = (p: { events: readonly GameEvent[] }) =>
    p.events.reduce((n, e) => n + (e.type === 'houseHit' ? 1 : 0), 0);
  /** refine3 #7: the weather kind on the chip at the last settle, to spot a mid-battle change. */
  scene.lastWeather = null;
  /** Seconds until the weather-change ribbon plays (after the turn's own ribbon); 0 when none. */
  scene.weatherRibbonIn = 0;
  scene.weatherRibbonKind = null;

  /** story13: a hero may say one short line about what just played (src/ui/barks.ts). */
  function hearBark(s: GameState) {
    const from = scene.barkFrom;
    scene.barkFrom = null;
    // bossfeel15: a boss's fall has its hero line in the set-piece banner; no second pill.
    if (!scene.barks || !from || scene.bossWin(s)) return;
    const units = [...(from.before.battle?.units ?? []), ...(s.battle?.units ?? [])];
    const now = s.battle?.units ?? [];
    const alive = now.filter((u) => u.side === 'wright' && u.hp > 0).map((u) => u.def as WrightId);
    scene.barks.hear({
      action: from.action,
      events: scene.settledEvents,
      unitOf: (id) => units.find((u) => u.id === id),
      alive,
      hpOf: (w) => now.find((u) => u.def === w)?.hp ?? 0,
      housesSaved:
        from.doom > 0 && s.battle?.phase === 'player'
          ? Math.max(0, from.doom - scene.houseDoom(scene.controller.forecast()))
          : 0,
    });
  }

  /**
   * refine3 #7: the weather turned into another kind mid-battle. The chip pulses now; the ribbon
   * waits out the "Your turn" sweep that just played, so the two never cover each other.
   */
  function noteWeather(s: GameState) {
    const k = s.battle?.almanac.current?.kind ?? null;
    const changed = weatherChanged(scene.lastWeather, k);
    scene.lastWeather = k;
    if (!changed || !k || scene.opts.bot) return;
    flashWeatherChip(scene.doc);
    scene.weatherRibbonKind = k;
    scene.weatherRibbonIn = WEATHER_RIBBON_DELAY_S;
  }

  /** The "Now: <weather>" ribbon's wait (noteWeather starts it), counted down each live frame. */
  function tickWeatherRibbon(dt: number) {
    if (scene.weatherRibbonIn > 0) {
      scene.weatherRibbonIn -= dt;
      if (scene.weatherRibbonIn <= 0 && scene.weatherRibbonKind) {
        // A card is up (a boss's, say): the ribbon waits for it, never sweeps under it.
        if (scene.intros?.open()) {
          scene.weatherRibbonIn = 0.25;
          // final5: the weather's own card (or section, intro9) names the weather already.
          if (scene.intros.kinds().includes(`weather:${scene.weatherRibbonKind}`)) {
            scene.weatherRibbonKind = null;
            scene.weatherRibbonIn = 0;
          }
        } else {
          ribbon(weatherRibbonText(scene.weatherRibbonKind), 'gold');
          scene.weatherRibbonKind = null;
        }
      }
    }
  }
}
