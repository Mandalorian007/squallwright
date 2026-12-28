/**
 * Input: board taps (pick, move, aim, confirm, the double-tap guard and taps held through
 * playback), hover, gestures, Escape/back, the inspect card and the pointer device in use.
 */

import { sting } from '../../audio/stings';
import { t } from '../../content/copy';
import { haptic } from '../../game/settings';
import type { Pick } from '../../game/view';
import type { Action } from '../../rules/types';
import { refusalLine, unitName, unitShort } from '../../ui';
import { wordCount } from '../../ui/hint';
import { outcomeChips } from '../../ui/outcome';
import { theUnit } from '../../ui/words';
import {
  abilitiesOf,
  actionUnder,
  nearestTarget,
  reachOf,
  reachReason,
  resolveTap,
  type Selection,
  selectionAfter,
  settle,
  stepBack,
  type TapResult,
  unitById,
} from '../battle-model';
import { Gestures, type PointerKind } from '../gestures';
import { aimThrough } from '../peek';
import type { BattleCore } from './core';

/** A touch screen is present: the help lines say "tap" even before the first touch. */
export const COARSE =
  typeof matchMedia === 'function' &&
  (matchMedia('(any-pointer: coarse)').matches || matchMedia('(hover: none)').matches);

export function mountInput(scene: BattleCore): void {
  scene.inspect = inspect;
  scene.wouldDoNothing = wouldDoNothing;
  scene.onBack = onBack;

  scene.lastDevice = 'mouse';
  scene.armedAt = null;
  /**
   * What the inspect card is open on. The card is words about the state, so it is read again
   * whenever the state settles (qa: an open Anchor card kept last turn's chain into the next).
   */
  scene.inspected = null;
  function inspect(pick: Pick | null) {
    scene.inspected = pick;
    // hud8: a tile's tip points at the tile, so the HUD gets its centre on the page.
    let at: { x: number; y: number } | null = null;
    if (pick?.kind === 'tile') {
      const r = scene.canvas.getBoundingClientRect();
      const p = scene.render.toScreen(pick.x, pick.y);
      at = { x: r.left + p.px, y: r.top + p.py };
    }
    scene.ui.inspect(pick, scene.state(), at);
    // marks15: the inspected Drowned's own telegraph stays lit, the rest dim (its target tiles).
    scene.render.focusIntent?.(pick?.kind === 'unit' ? pick.unit : null);
  }
  /**
   * camera17 (panel16 itb #6: "taps get eaten"): the playback running is the player's own action
   * (a move, a cast, an undo), not the Drowned's turn, and when it began. A board tap made during
   * it is held (`tapAfter`) and runs once it settles, instead of being refused: the first tap on
   * a hero right after her move used to do nothing. The board no longer moves (D-030d), so the
   * held point still names the tile the player saw.
   */
  scene.ownPlay = false;
  scene.tapAfter = null;
  /** The last board tap the battle acted on: where and when (the double-tap guard's anchor). */
  /**
   * hero30: the picked hero's hit that reaches the Drowned under `pick` without being aimed at
   * it (see `aimThrough`); null when the Drowned can be aimed at outright, or nothing reaches it.
   */
  function through(pick: Pick | null): { x: number; y: number; ability: string } | null {
    const unit = scene.sel.unit;
    const b = scene.state().battle;
    if (!pick || unit === null || !b) return null;
    const foe =
      pick.kind === 'unit'
        ? b.units.find((u) => u.id === pick.unit)
        : b.units.find((u) => {
            const n = u.size ?? 1;
            return (
              u.hp > 0 && pick.x >= u.x && pick.x < u.x + n && pick.y >= u.y && pick.y < u.y + n
            );
          });
    if (!foe || foe.side !== 'drowned' || foe.hp <= 0) return null;
    const legal = scene.legal();
    const n = foe.size ?? 1;
    for (const a of legal) {
      if (a.type !== 'ability' || a.unit !== unit) continue;
      if (scene.sel.ability !== null && a.ability !== scene.sel.ability) continue;
      if (a.x >= foe.x && a.x < foe.x + n && a.y >= foe.y && a.y < foe.y + n) return null;
    }
    return aimThrough(scene.state(), legal, unit, scene.sel.ability, foe.id, (a) =>
      scene.controller.preview(a),
    );
  }

  let lastTap = { px: Number.NaN, py: Number.NaN, t: Number.NEGATIVE_INFINITY };
  /**
   * A tap this soon after, and this close to, the tap before it is the rest of a double tap on the
   * same tile (its move or confirm is playing): dropped, never replayed onto the new state. A
   * quick tap anywhere else (another hero) is held as above.
   */
  const TAP_GUARD_MS = 250;
  const TAP_GUARD_PX = 30;

  // ---- taps and gestures ----------------------------------------------------------------------

  function onTap(px: number, py: number, kind: PointerKind) {
    // A tap during the win's beat goes on to the reward screen at once.
    if (scene.winHold > 0 && scene.onward && !scene.queue.busy) {
      scene.winHold = 0;
      scene.exit(scene.onward);
      return;
    }
    // fix29a: and a tap during a daily's or replay's win beat opens its result at once.
    const held = scene.resultHold;
    if (held && !scene.queue.busy) {
      scene.resultHold = null;
      held.go();
      return;
    }
    // bossfeel15: a tap during a boss's fall (its set-piece) skips the rest and goes on.
    if (scene.queue.busy && scene.bossFallNow()) {
      scene.skipFall = true;
      scene.queue.skip();
      return;
    }
    const t0 = scene.now();
    scene.lastDevice = kind;
    const pick = scene.render.pick(px, py);
    if (scene.gameInputLocked()) {
      if (
        scene.queue.busy &&
        scene.ownPlay &&
        !scene.paused &&
        !scene.ended &&
        !scene.opts.bot &&
        !scene.introPending()
      ) {
        const twin =
          t0 - lastTap.t < TAP_GUARD_MS &&
          Math.hypot(px - lastTap.px, py - lastTap.py) <= TAP_GUARD_PX;
        if (!twin) scene.tapAfter = () => onTap(px, py, kind);
        return;
      }
      if (scene.queue.busy) {
        scene.audio.cue('invalid');
        if (pick) scene.render.tapFlash?.(pick, 'refused');
      }
      return;
    }
    lastTap = { px, py, t: t0 };
    if (pick === null) scene.render.camera.focus(null);
    if (scene.rewindArmed) {
      scene.disarm();
      scene.showPreview(null);
    }
    // A second tap where the first one armed confirms it, even if the camera has eased under the
    // finger since (the select zoom) and the point now lands on the next tile.
    // hint32 (panel23h-a #4: ten taps under the Hint's pin aimed the beetle beside it, through
    // its "Kills" chip): a tap on the pin or inside its tile's diamond means the hinted tile.
    // No chip over it takes the tap, and no step armed a finger's width away is confirmed by it.
    const onHint = scene.hintUnit !== null && pick !== null && !!scene.render.hintHit?.(px, py);
    const armedThere =
      !!scene.sel.armed &&
      'x' in scene.sel.armed &&
      pick !== null &&
      scene.sel.armed.x === pick.x &&
      scene.sel.armed.y === pick.y;
    const again =
      kind !== 'mouse' &&
      scene.sel.armed &&
      scene.armedAt &&
      (!onHint || armedThere) &&
      Math.hypot(px - scene.armedAt.px, py - scene.armedAt.py) <= 24;
    const r: TapResult = again
      ? { kind: 'dispatch', action: scene.sel.armed!, sel: selectionAfter(scene.sel.armed!) }
      : resolveTap(
          scene.state(),
          scene.legal(),
          scene.sel,
          pick,
          kind === 'mouse' ? 'mouse' : 'touch',
          // truth15 (38z): a tap on a target's chip aims at the target, never walks under it.
          // truth18 (casual 24/91: "No effect" from a chip tap): with the ability picked too, the
          // chip sits beside its target, so the tile under the finger is a neighbour.
          // hero30 (panel23f-a #3): so is a tap on the body of a Drowned the hit reaches without
          // being aimed at it (a Bolt through water): it means that hit, not "only goes straight".
          scene.sel.unit !== null && !scene.sel.armed
            ? ((onHint ? null : scene.peekChips?.hit(px, py)) ?? through(pick))
            : null,
        );
    // Polish5 (critic4 #18): a second tap never fires an ability that would do nothing; it is
    // refused with a word, and the armed tile stays armed (its Confirm is greyed, "No effect").
    if (r.kind === 'dispatch' && r.action.type === 'ability' && wouldDoNothing(r.action)) {
      const note = t('battle.nothing', { name: scene.abilityName(r.action.ability) });
      scene.missNote = note;
      scene.showHelp();
      scene.ui.sayNote?.(note);
      scene.ui.nudgeHelp();
      scene.audio.cue('invalid');
      if (pick) scene.render.tapFlash?.(pick, 'refused');
      return;
    }
    // taps2 (D-032, critic-casual #7): resolveTap commits a move on one tap (Undo is unlimited);
    // an ability still previews first, and the second tap on the same target (or Confirm) fires it.
    scene.armedAt = r.kind === 'arm' ? { px, py } : null;
    // No board tap is silent (board4): its tile flashes, bone for a refusal, muted for a move
    // or a pick, charge while an ability is aimed.
    if (pick) {
      const aimed =
        r.kind === 'arm' || r.kind === 'dispatch'
          ? (r.kind === 'arm' ? r.sel.armed : r.action)?.type === 'ability'
          : scene.sel.ability !== null;
      scene.render.tapFlash?.(
        pick,
        r.kind === 'miss' || r.kind === 'none' ? 'refused' : aimed ? 'ability' : 'move',
      );
    }
    switch (r.kind) {
      case 'select':
        inspect(null);
        scene.applySelection(settle(scene.legal(), r.sel));
        scene.audio.cue(r.cue);
        break;
      case 'miss':
        // input12 (critic11 P1): an unlit tile or the sea keeps the aim; the line says what to do
        // (a tile also says why it is unlit, from reachNote).
        scene.missNote =
          r.why === 'unlit' && r.ability !== null && pick === null
            ? t('battle.pickLit', { name: scene.abilityName(r.ability) })
            : r.ability !== null
              ? reachNote(r.ability, r.on ?? null, pick)
              : scene.state().battle?.phase === 'deploy'
                ? t('battle.cantStart', { who: scene.wrightName(scene.sel.unit!) })
                : reachOf(scene.legal(), scene.sel.unit!).length > 0
                  ? t('battle.cantWalk', { who: scene.wrightName(scene.sel.unit!) })
                  : t('battle.moved', { who: scene.wrightName(scene.sel.unit!) });
        {
          const said = scene.missNote;
          scene.showHelp();
          // A waiting move or target holds the readout with its preview: the note goes over it.
          if (scene.sel.armed && said) scene.ui.sayNote?.(said);
        }
        scene.ui.nudgeHelp();
        scene.audio.cue('invalid');
        // input12: a short buzz on a touch refusal, where the phone has one (the tile shakes too).
        if (kind !== 'mouse') haptic(18);
        // hud8 (critic8): an empty tile the wright can't walk to also says what it is (river,
        // wet ground), in the small tip over the tile; the commands below stay as they are.
        if (
          r.ability === null &&
          pick?.kind === 'tile' &&
          scene.state().battle?.phase === 'player'
        ) {
          inspect(pick);
        }
        break;
      case 'arm':
        scene.applySelection(r.sel);
        // audiopass: an aimed hit that would hurt another hero (its amber warning) cautions.
        if (
          r.sel.armed?.type === 'ability' &&
          scene.controller.preview(r.sel.armed).summary.wrightDamage > 0
        )
          sting('ui.warn');
        else scene.audio.cue('tap');
        break;
      case 'dispatch':
        scene.audio.cue('confirm');
        scene.sel = r.sel;
        scene.dispatch(r.action);
        break;
      case 'inspect':
        inspect(pick);
        scene.audio.cue('tap');
        // guide17 (casual 100/108: Wren beside the Dredger, diagonally, and the tap did nothing
        // with no word why): a picked hero tapping a Drowned it can't hit says why, in plain words.
        if (
          scene.sel.unit !== null &&
          scene.sel.ability === null &&
          !scene.sel.armed &&
          pick?.kind === 'unit'
        ) {
          const why = unreachableWhy(pick.unit);
          if (why) {
            scene.missNote = why;
            scene.showHelp();
            scene.ui.nudgeHelp();
          }
        }
        break;
      case 'none':
        inspect(null);
        break;
    }
    scene.mark(t0);
  }

  /** Why the aimed ability can't take this tap (hud5): "Bolt can't reach the beetle: not in a line." */
  /** An ability whose preview changes nothing on the board (its card's chip: "No effect"). */
  function wouldDoNothing(a: Action): boolean {
    if (a.type !== 'ability') return false;
    const b = scene.state().battle;
    if (!b) return false;
    return outcomeChips(b, scene.controller.preview(a).events, 1)[0]?.kind === 'none';
  }

  /**
   * guide17: why the picked hero can't hit this Drowned with any ability it holds now ("Wren's
   * Bolt only goes straight."), or null when it can, or it has acted.
   */
  function unreachableWhy(target: string): string | null {
    const s = scene.state();
    const u = unitById(s, target);
    if (u?.side !== 'drowned' || scene.sel.unit === null) return null;
    const L = scene.legal();
    const abilities = abilitiesOf(L, scene.sel.unit);
    if (abilities.length === 0) return null;
    const ability = abilities[0]!;
    return reachNote(ability, target, null);
  }

  function reachNote(
    ability: NonNullable<Selection['ability']>,
    on: string | null,
    pick: Pick | null,
  ) {
    const s = scene.state();
    const u = on ? unitById(s, on) : undefined;
    const tiles: { x: number; y: number }[] = [];
    if (u) {
      for (let dy = 0; dy < u.size; dy++)
        for (let dx = 0; dx < u.size; dx++) tiles.push({ x: u.x + dx, y: u.y + dy });
    } else if (pick) tiles.push({ x: pick.x, y: pick.y });
    const range = scene.rangeOf(ability) ?? { min: 1, max: 1 };
    const why = reachReason(s, scene.sel.unit!, ability, tiles, range);
    const name = u ? unitName(u.def) : '';
    const what = !u
      ? null
      : u.side === 'wright'
        ? name
        : name.startsWith('The ')
          ? t('words.the', { name: name.slice(4) })
          : theUnit(unitShort(u.def));
    // refine2 #2: flash the nearest tile that works (one that touches this Drowned first).
    const L = scene.legal();
    const near = nearestTarget(L, scene.sel.unit!, ability, tiles, (a) =>
      u ? scene.controller.preview(a).events.some((e) => 'unit' in e && e.unit === u.id) : false,
    );
    if (near) {
      scene.hintOn = true;
      scene.render.highlight?.([near], scene.sel.unit);
    }
    // A blocked line's reason is long enough on its own: it fits two lines at 360 px (polish11).
    const next =
      why.code === 'inTheWay' ? '' : near ? ` ${t('battle.tryGlowing')}` : ` ${t('battle.tapLit')}`;
    // critic3 #9: the rule first, in the ability's words ("Rime only goes straight."), from
    // words.refusalLine.
    // guide17: the hero's name leads ("Wren's Bolt"), the ability's second.
    // Prompts stay at 10 words or fewer: past that, the glowing tile says the rest by itself.
    const who = t('battle.whose', {
      who: scene.wrightName(scene.sel.unit!),
      name: scene.abilityName(ability),
    });
    const rule = refusalLine(who, what, why, range);
    return wordCount(rule + next) <= 10 ? `${rule}${next}` : rule;
  }

  function onHover(p: { px: number; py: number } | null) {
    scene.lastDevice = 'mouse';
    if (scene.gameInputLocked()) return;
    const pick = p ? scene.render.pick(p.px, p.py) : null;
    scene.render.hover(pick ? { x: pick.x, y: pick.y } : null);
    if (scene.sel.armed) return;
    const a = actionUnder(scene.legal(), scene.sel, scene.state(), pick);
    scene.showPreview(a ? scene.controller.preview(a) : null);
  }

  scene.gestures = new Gestures({
    tap: onTap,
    hover: onHover,
    holdStart(px, py) {
      const pick: Pick | null = scene.render.pick(px, py);
      scene.render.setSeeThrough(true);
      inspect(pick);
    },
    holdEnd() {
      scene.render.setSeeThrough(false);
      inspect(null);
    },
    pan: (dx, dy) => scene.render.camera.panBy(dx, dy),
    zoom: (px, py, f) => scene.render.camera.zoomAt(px, py, f),
  });

  function onBack() {
    // Paused: the HUD's panel takes Escape itself (and says resume).
    if (scene.paused || scene.ended) return;
    if (scene.queue.busy) return scene.queue.skip();
    if (scene.rewindArmed) {
      scene.disarm();
      scene.showHelp();
      return;
    }
    if (scene.sel.unit) {
      scene.audio.cue('cancel');
      return scene.applySelection(stepBack(scene.legal(), scene.sel), false);
    }
    scene.openPause();
  }
}
