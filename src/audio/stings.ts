/**
 * The juice sting bus (D-032). Presentation code that is not an event player (the board's
 * SAVED! callout, the outcome's `celebrate(stars)` and `rainOut()`) asks for a short sting by
 * name; the live audio layer binds the bus when it is made (index.ts). With no audio layer up
 * (tests, the dev scenes) a sting does nothing.
 *
 * Names: `sting.kill`, `sting.combo`, `sting.saved`, `sting.star`, `sting.win`, `sting.rain`
 * (bank.ts), on the sfx bus. hook28: `sting.gale` and `sting.shatter` (the first fall and the
 * first shatter of a battle), `sting.best` (a replay's new best star). audiopass: the HUD's own moments ride the same bus to the ui bus:
 * `ui.ask` (End turn's first tap asks), `ui.warn` (an aimed hit would hurt a hero: the amber chip),
 * `ui.page` (a story line). Each plays on its bank sound's bus.
 */

export type StingName =
  | 'sting.kill'
  | 'sting.combo'
  | 'sting.saved'
  | 'sting.star'
  | 'sting.win'
  | 'sting.rain'
  | 'sting.gale'
  | 'sting.shatter'
  | 'sting.best'
  | 'ui.ask'
  | 'ui.warn'
  | 'ui.page';

type Player = (name: StingName, delay: number, rate: number) => void;

let player: Player | null = null;

/** Route stings to `fn`. Returns the unbind. */
export function bindStings(fn: Player): () => void {
  player = fn;
  return () => {
    if (player === fn) player = null;
  };
}

/** Play a sting `delay` seconds from now, at `rate` (pitch; 1 = as written). */
export function sting(name: StingName, delay = 0, rate = 1): void {
  player?.(name, delay, rate);
}
