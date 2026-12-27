/**
 * Small HUD wording helpers that read state: the weather chip's band (`chipBand`, `CHIP_FROST`),
 * "Click" or "Tap" (`clickWord`), why an ability has no target (`whyNothing`), the loss panel's
 * easy-retry label, the turn number and a boss's weak spot. Most player copy lives in ../words.ts.
 */

import type { UiTagId } from '../../content';
import { t } from '../../content/copy';
import type { AlmanacCard } from '../../rules/types';
import { BAND_SIGN } from '../words';

/**
 * The device has no mouse at all (launch1: a finger never reads "Click"): no pointer that can
 * hover. A touch laptop with a trackpad still clicks.
 */
/** The frost chip's band: the snowflake as text (U+FE0E), never a colour emoji. */
export const CHIP_FROST = t('hud.chip.frost');

/**
 * The weather chip's band word: the shortest true one, so name and band sit on two lines in the
 * top bar at 360 px (hud5, uxa11y #2, critic4 #9). The long label ("3 marked tiles") stays in the
 * chip's accessible name and in the sheet a tap opens.
 */
/**
 * hud17 (casual 101): a boss card's second line, its weak spot in a few words: what lightning,
 * or ice does to it. Null when nothing marks one (the "Beat it" line then says it all).
 */
export function bossWeakSpot(def: string, tags: readonly UiTagId[]): string | null {
  if (tags.includes('conducts')) return t('hud.boss.weakConducts');
  // kit17: the Anchor is the only boss Rime can freeze (its chain stops for a turn).
  if (def === 'anchor') return t('hud.boss.weakAnchor');
  return null;
}

export function chipBand(card: AlmanacCard): string {
  if (card.kind === 'squall') {
    const n = card.marks.length;
    return t('hud.chip.marks', { n });
  }
  if (card.kind === 'fog')
    return card.hide === 0 ? t('hud.chip.hidesNone') : t('hud.chip.hides', { n: card.hide });
  if (card.kind === 'calm') return t('hud.chip.nextWide');
  if (card.axis === null || card.bands.length === 0) return t('hud.chip.noTiles');
  // intro9 (critic8 P2): the board draws puddles, arrows or snowflakes now, never stripes.
  // intro10 (critic9 P2: "On snowfla…" at 390): the chip's band has ~55 px at 360, so frost says
  // its sign as the glyph ("On ❄ tiles", text presentation) and a wide card says "Wide band"
  // (the sheet a tap opens names its sign: "On tiles with puddles (wide)").
  if (card.wide) return t('hud.chip.wide');
  if (card.kind === 'frost') return CHIP_FROST;
  return t('hud.chip.on', { sign: BAND_SIGN[card.kind === 'gust' ? 'gust' : 'rain'] });
}

function touchOnly(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return !matchMedia('(any-hover: hover)').matches && matchMedia('(any-pointer: coarse)').matches;
}

/**
 * "Click" or "Tap" (launch1): the most recent pointerdown decides, and touch wins on a device
 * with no mouse whatever a synthetic event says. Nothing pressed yet: "Tap".
 */
/** i18n2: the word itself for a `clickWord` marker, from the copy table ("Toca", "Haz clic en"). */
export const tapText = (marker: 'Click' | 'Tap'): string =>
  t(marker === 'Click' ? 'model.click' : 'model.tap');

export function clickWord(lastPointer: string, noMouse: boolean = touchOnly()): 'Click' | 'Tap' {
  return lastPointer === 'mouse' && !noMouse ? 'Click' : 'Tap';
}

/** The loss panel's second offer (battles13): the same battle with fewer Drowned coming. */
export const EASY_RETRY_WORDS = t('hud.easyRetry');

/**
 * The turn slot's count: "3 of 5" (refine1: calmer than "3/5"; the word "Turn" sits above it), or
 * just "3" when the battle has no limit. Built from the numbers, never cut out of a label.
 */
export const turnNumber = (turn: number, turnLimit: number): string =>
  turnLimit > 0 ? t('hud.turn.count', { turn, limit: turnLimit }) : String(turn);

/**
 * Why an ability's button can do nothing useful, in its own short words (rime1), or null.
 * `empty`: no legal target at all; `noFoe`: targets, but no Drowned among them.
 */
export function whyNothing(empty: boolean, noFoe: boolean, canMove: boolean): string | null {
  // critic3 #8: never "walk first" for an ability that works here; say which it is.
  if (empty) return canMove ? t('hud.why.empty') : null;
  if (noFoe) return canMove ? t('hud.why.noFoeMove') : t('hud.why.noFoe');
  return null;
}
