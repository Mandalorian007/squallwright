/**
 * Peek chips (clarity12): the chips over the picked hero's live targets, where they keep off, the
 * help line that points at them, and the "can this hero help" cache.
 */

import { t } from '../../content/copy';
import { HOUSE_H, ROOF_H } from '../../render/layout';
import type { GameEvent } from '../../rules/types';
import { type PeekRect, peekBoxes } from '../../ui/peek-chips';
import { helpCache } from '../guide-truth';
import { chipsNameKills, type PeekTarget, peekLabel, peekTargets } from '../peek';
import type { BattleCore } from './core';
import { COARSE } from './input';

/**
 * i18n22: is `line` the "tap a lit tile to move" line (model.moveTo), in whatever language the
 * table is in? Its fixed words, around the holes, all appear in it.
 */
function isMoveLine(line: string): boolean {
  const HOLE = '\u0001';
  return t('model.moveTo', { tap: HOLE, who: HOLE })
    .split(HOLE)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
    .every((s) => line.includes(s));
}

/** fix29a: the clear margin, in px, a peek chip keeps around a threat marker. */
const THREAT_PAD = 5;

export function mountPeek(scene: BattleCore): void {
  scene.peekHint = peekHint;
  scene.hurtWrights = hurtWrights;
  scene.peekNow = peekNow;

  /** clarity12: the chips over the picked hero's live targets (null in tests without a DOM). */
  scene.peekChips = null;
  scene.peekAt = (x, y, height) => scene.render.toScreen(x, y, height);
  /**
   * hud17: what a peek chip keeps off: every standing unit's body (the acting hero's first of
   * all), and the plates and badges in the same layer.
   */
  scene.peekAvoid = (): PeekRect[] => {
    const out = peekBoxes(scene.ctx.ui.layers.layout, '.sw-hp, .sw-bdg');
    // fix29a (panel23e #5: an "Elimina" tag clipped a house's red threat marker): the threat
    // markers again, grown by their drop shadow and a gap and counted twice, so a chip that must
    // cover something covers a plate or a body before it touches a threat.
    const host = scene.ctx.ui.layers.layout;
    for (const r of peekBoxes(host, '[data-badge="threat"], .sw-bdg--threat')) {
      const m = THREAT_PAD;
      out.push({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
    }
    for (const u of scene.state().battle?.units ?? []) {
      if (u.hp <= 0) continue;
      const n = u.size ?? 1;
      const cx = u.x + (n - 1) / 2;
      const cy = u.y + (n - 1) / 2;
      const c = scene.render.toScreen(cx, cy);
      const top = scene.render.toScreen(cx, cy, 0.9);
      const half = Math.abs(scene.render.toScreen(cx + 1, cy).px - c.px) * 0.64 * n;
      out.push({ x: c.px - half, y: top.py, w: 2 * half, h: c.py - top.py + half * 0.3 });
    }
    // fix26c (panel23d: "Kills" drawn over a house): every house's walls and roof too, so a chip
    // never hides a house the player is guarding, nor its hit badge's spot over the roof.
    const b = scene.state().battle;
    if (b) {
      for (let i = 0; i < b.tiles.length; i++) {
        if (b.tiles[i]!.kind !== 'house') continue;
        const x = i % b.width;
        const y = (i - x) / b.width;
        const c = scene.render.toScreen(x, y);
        const top = scene.render.toScreen(x, y, HOUSE_H + ROOF_H);
        const half = Math.abs(scene.render.toScreen(x + 1, y).px - c.px) * 0.55;
        out.push({ x: c.px - half, y: top.py, w: 2 * half, h: c.py - top.py + half * 0.5 });
      }
    }
    // Integration (fix26c): pushed off the houses, a "Kills" chip could land on a lit move tile,
    // and a tap there (the tutorial's "tap a lit tile") armed the ability instead of moving.
    // The picked hero's move tiles are kept clear too.
    const unit = scene.sel.unit;
    if (unit !== null) {
      for (const a of scene.legal()) {
        if (a.type !== 'move' || a.unit !== unit) continue;
        const c = scene.render.toScreen(a.x, a.y);
        const half = Math.abs(scene.render.toScreen(a.x + 1, a.y).px - c.px) * 0.4;
        out.push({ x: c.px - half, y: c.py - half * 0.6, w: 2 * half, h: half * 1.2 });
      }
    }
    // hint32 (panel23h-a #4: a "Kills ⚠ Wren −1" chip lay over the tile the Hint pointed at):
    // the Hint's pin and its tile, counted twice like a threat: a chip steps aside from them
    // before anything else it could cover.
    const pin = scene.hintUnit !== null ? scene.render.hintRect?.() : null;
    if (pin) {
      const box = { x: pin.x, y: pin.y, w: pin.w, h: pin.h };
      out.push(box, box);
    }
    return out;
  };
  /**
   * The picked hero's live targets while nothing else is chosen: a bare pick in the player's
   * turn, not the bot, no ability aimed and nothing waiting for Confirm.
   */
  /**
   * clarity12: a picked hero whose ability has Drowned marked on the board says so: "tap a lit
   * tile to move, or a marked Drowned to Gust it", not "Gust to act here" (which never said where).
   */
  function peekHint(line: string | null): string | null {
    if (!line || scene.sel.unit === null || scene.sel.ability !== null || scene.sel.armed)
      return line;
    const all = peekNow();
    if (all.length === 0) return line;
    const tap = t(
      scene.lastDevice === 'mouse' && !COARSE ? 'battle.peek.click' : 'battle.peek.tap',
    );
    const names = new Set(all.map((t) => scene.abilityName(t.ability)));
    const what = names.size === 1 ? [...names][0]! : t('battle.peek.act');
    // guide17 (casual 032: "tap the marked Drowned" onto a throw that slammed into a house): the
    // line never sends the player to a chip that costs a heart. Only house-hits marked: say so.
    const peek = all.filter((t) => (t.houses ?? 0) === 0);
    if (peek.length === 0) {
      return isMoveLine(line) ? t('battle.peek.house', { tap, what }) : line;
    }
    // guide17 (casual 017: "tap the marked Drowned" over a chip on a water tile): name what the
    // chip stands on. One chip: its own words ("“Kills”"); every chip on a Drowned: "a marked
    // Drowned"; else "a marked tile".
    const b = scene.state().battle;
    const onFoe = (t: PeekTarget) =>
      !!b?.units.some((u) => {
        if (u.side !== 'drowned' || u.hp <= 0) return false;
        const n = u.size ?? 1;
        return t.x >= u.x && t.x < u.x + n && t.y >= u.y && t.y < u.y + n;
      });
    const one =
      peek.length === 1
        ? `“${peekLabel(peek[0]!, chipsNameKills(b))}”`
        : peek.every(onFoe)
          ? t('battle.peek.markedFoe')
          : t('battle.peek.markedTile');
    // flow15 (≤10 words): "Move: tap a lit tile. Bolt: tap a marked Drowned."
    if (isMoveLine(line)) return t('battle.peek.line', { tap, what, one });
    // i18n22: the lit-target words come from the copy table, so this reads in any language.
    const lit = t('model.litTarget');
    return line.includes(lit) ? line.replace(lit, one) : line;
  }

  /** guide17: can this hero do some good this turn (cached per state, scenes/guide-truth)? */
  scene.canHelpNow = helpCache(scene.rules);

  /** guide17: heroes the end-turn forecast hurts, with the damage, for the "All set" line. */
  function hurtWrights(events: readonly GameEvent[]): { unit: string; damage: number }[] {
    const b = scene.state().battle;
    const out = new Map<string, number>();
    for (const e of events) {
      if (e.type !== 'damage' || e.amount <= 0) continue;
      if (b?.units.find((u) => u.id === e.unit)?.side !== 'wright') continue;
      out.set(e.unit, (out.get(e.unit) ?? 0) + e.amount);
    }
    return [...out].map(([unit, damage]) => ({ unit, damage }));
  }

  function peekNow(): PeekTarget[] {
    if (scene.opts.bot || scene.sel.unit === null || scene.sel.armed) return [];
    if (scene.state().battle?.phase !== 'player' || scene.queue.busy) return [];
    const all = peekTargets(scene.state(), scene.legal(), scene.sel.unit, (a) =>
      scene.controller.preview(a),
    );
    // Aiming: the chips stay on the Drowned this ability can hit, so the lit tiles that matter
    // stand out from the rest of its lines (input12: Gust's target was hard to find).
    return scene.sel.ability === null ? all : all.filter((t) => t.ability === scene.sel.ability);
  }
}
