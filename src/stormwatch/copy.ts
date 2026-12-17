/**
 * The words for Discord linking and Stormwatch rewards (D-028, docs/workstreams/hub.md "Game-side
 * UX"). UI text, never the world's: no wright, page or line of the story ever names Discord.
 * Plain, short and calm; the player can always ignore every line here.
 *
 * Learned from The Last Rune's UX review: say where a reward goes ("in Stormwatch", "in the
 * Thunderclap Discord"), never ask to link twice in one breath, say what Unlink does before it is
 * pressed, and send a player who must try again to a place that exists (the title; this game has
 * no Settings screen).
 */
export const SW_COPY = {
  link: 'Link Discord',
  /** Under "Link Discord" on the title: what linking gives, in one short line. */
  titleWhy: 'Your battles count in the Thunderclap Discord',
  /** The title once linked: a compact status that opens the Discord panel. */
  titleLinked: (name: string) => `Linked as ${name}`,

  /** The confirm before the page leaves for Discord. */
  confirmTitle: 'Link Discord?',
  confirmBody: 'You’ll sign in with Discord, then come straight back here. Your progress is saved.',
  confirmGo: 'Go to Discord',
  confirmGoing: 'Opening Discord…',
  notNow: 'Not now',

  /** The small Discord panel (the game has no Settings screen). */
  panelTitle: 'Discord',
  linkedAs: (name: string) => `Linked as ${name}.`,
  panelWhy: 'Your battles count in the Thunderclap Discord: XP, achievements and wardrobe pieces.',
  close: 'Close',
  unlink: 'Unlink',
  unlinkTitle: 'Unlink Discord?',
  unlinkBody: 'New battles stop counting in Discord. Rewards you already have stay.',
  unlinkKeep: 'Keep it linked',
  unlinking: 'Unlinking…',
  unlinkedToast: 'Discord unlinked. Rewards you have stay in your wardrobe.',
  /** Unlink couldn't reach the hub: nothing changed. */
  unlinkError: 'Couldn’t reach Stormwatch, so Discord is still linked. Try again later.',

  /** Run-end card. */
  endPitch: 'Rewards go to your Stormwatch wardrobe.',

  /** Toasts. */
  added: (title: string) => `${title} added to your Stormwatch wardrobe.`,
  achievement: (title: string) => `Achievement: ${title}.`,
  waiting: (title: string) => `${title} is waiting in Stormwatch.`,
  /** The calm note for a signed-out player with a reward waiting (with a Link Discord button). */
  waitingNote: 'You have a Stormwatch reward waiting.',
  linkedToast: (name: string) => `Discord linked as ${name}.`,
  /** A link from an earlier visit is no longer honoured (unlinked elsewhere, expired). */
  endedToast: 'Discord is no longer linked here. You can link it again from the title.',
  /** Sign-in came back with an error code (`#sw_error`), said plainly. */
  error: (code: string): string => {
    switch (code) {
      case 'access_denied':
      case 'cancelled':
        return 'Discord sign-in was cancelled. Nothing changed.';
      case 'expired':
      case 'state_expired':
        return 'Discord sign-in took too long, so it stopped. Nothing changed. You can try again from the title.';
      case 'wrong_player':
        return 'That sign-in wasn’t started on this device, so it wasn’t used. Nothing changed.';
      case 'already_linked':
        return 'This game is already linked to a different Discord account. Nothing changed.';
      case 'bad_state':
        return 'Sign-in finished in a different browser. Try again from the title, in this browser.';
      default:
        return 'Couldn’t link Discord just now. You can try again from the title.';
    }
  },
} as const;

/** The rewards to say in one line: wardrobe pieces and achievements, by title. */
export interface RewardSummary {
  readonly items: readonly string[];
  readonly achievements: readonly string[];
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Several rewards in one short line, e.g. "Wright's Oilskin and 2 achievements added to
 * Stormwatch." One reward keeps its own wording. `waiting`: held for a signed-out player ("… are
 * waiting in Stormwatch."). Null when there is nothing to say.
 */
export function rewardsLine(r: RewardSummary, waiting: boolean): string | null {
  const { items, achievements: ach } = r;
  const n = items.length + ach.length;
  if (n === 0) return null;
  if (n === 1) {
    if (items[0]) return waiting ? SW_COPY.waiting(items[0]) : SW_COPY.added(items[0]);
    const a = ach[0] ?? '';
    return waiting ? SW_COPY.waiting(`The ${a} achievement`) : SW_COPY.achievement(a);
  }
  const what = [
    items.length === 1
      ? items[0]
      : items.length > 1
        ? count(items.length, 'wardrobe piece', 'wardrobe pieces')
        : null,
    ach.length ? count(ach.length, 'achievement', 'achievements') : null,
  ]
    .filter(Boolean)
    .join(' and ');
  return waiting ? `${what} are waiting in Stormwatch.` : `${what} added to Stormwatch.`;
}
