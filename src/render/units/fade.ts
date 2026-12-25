/**
 * input12 (critic11 P1, "Hesper's base is a black disc"): how solid a ghosted unit is, for what
 * stands under it. A unit the occlusion pass ghosts (`setFade`, down to `UNIT_FADE_ALPHA`) is
 * drawn blended and without depth, and it drops its hero keyline, so anything dark under it
 * shows through its body. hero10's dark base plate (0.7 ink) did: a wright in front of a target
 * (Gust armed: a friendly hurl lights Wren, so Hesper in front of her ghosts) read as a black
 * disc, and it blinked black as previews and playback moved the fade. The plate goes with the
 * body: full at a solid unit, gone at a full ghost.
 *
 * `fade` is the unit's eased alpha (1 solid), `ghost` the alpha a full ghost eases to.
 */
export function solidShare(fade: number, ghost: number): number {
  if (!(fade < 1)) return 1;
  if (ghost >= 1) return 1;
  return Math.max(0, Math.min(1, (fade - ghost) / (1 - ghost)));
}
