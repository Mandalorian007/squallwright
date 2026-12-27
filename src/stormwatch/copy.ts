/**
 * The words for Discord linking and Stormwatch rewards (D-028, docs/hub.md "Game-side
 * UX"). UI text, never the world's: no wright, page or line of the story ever names Discord.
 * Plain, short and calm; the player can always ignore every line here.
 *
 * Learned from The Last Rune's UX review: say where a reward goes ("in Stormwatch", "in the
 * Thunderclap Discord"), never ask to link twice in one breath, say what Unlink does before it is
 * pressed, and send a player who must try again to a place that exists (the title; this game has
 * no Settings screen).
 */
import { t } from '../content/copy';

export const SW_COPY = {
  get link() {
    return t('stormwatch.link');
  },
  /** Under "Link Discord" on the title: what linking gives, in one short line. */
  get titleWhy() {
    return t('stormwatch.titleWhy');
  },
  /** The title once linked: a compact status that opens the Discord panel. */
  titleLinked: (name: string) => t('stormwatch.titleLinked', { name }),

  /** The confirm before the page leaves for Discord. */
  get confirmTitle() {
    return t('stormwatch.confirm.title');
  },
  get confirmBody() {
    return t('stormwatch.confirm.body');
  },
  get confirmGo() {
    return t('stormwatch.confirm.go');
  },
  get confirmGoing() {
    return t('stormwatch.confirm.going');
  },
  get notNow() {
    return t('stormwatch.notNow');
  },

  /** The small Discord panel (the game has no Settings screen). */
  get panelTitle() {
    return t('stormwatch.panel.title');
  },
  linkedAs: (name: string) => t('stormwatch.panel.linkedAs', { name }),
  get panelWhy() {
    return t('stormwatch.panel.why');
  },
  get close() {
    return t('stormwatch.panel.close');
  },
  get unlink() {
    return t('stormwatch.panel.unlink');
  },
  get unlinkTitle() {
    return t('stormwatch.unlink.title');
  },
  get unlinkBody() {
    return t('stormwatch.unlink.body');
  },
  get unlinkKeep() {
    return t('stormwatch.unlink.keep');
  },
  get unlinking() {
    return t('stormwatch.unlink.going');
  },
  get unlinkedToast() {
    return t('stormwatch.unlink.done');
  },
  /** Unlink couldn't reach the hub: nothing changed. */
  get unlinkError() {
    return t('stormwatch.unlink.error');
  },

  /** Run-end card. */
  get endPitch() {
    return t('stormwatch.endPitch');
  },

  /** Toasts. */
  added: (title: string) => t('stormwatch.added', { title }),
  achievement: (title: string) => t('stormwatch.achievement', { title }),
  waiting: (title: string) => t('stormwatch.waiting', { title }),
  /** The calm note for a signed-out player with a reward waiting (with a Link Discord button). */
  get waitingNote() {
    return t('stormwatch.waitingNote');
  },
  linkedToast: (name: string) => t('stormwatch.linkedToast', { name }),
  /** A link from an earlier visit is no longer honoured (unlinked elsewhere, expired). */
  get endedToast() {
    return t('stormwatch.endedToast');
  },
  /** Sign-in came back with an error code (`#sw_error`), said plainly. */
  error: (code: string): string => {
    switch (code) {
      case 'access_denied':
      case 'cancelled':
        return t('stormwatch.error.cancelled');
      case 'expired':
      case 'state_expired':
        return t('stormwatch.error.expired');
      case 'wrong_player':
        return t('stormwatch.error.wrongPlayer');
      case 'already_linked':
        return t('stormwatch.error.alreadyLinked');
      case 'bad_state':
        return t('stormwatch.error.badState');
      default:
        return t('stormwatch.error.other');
    }
  },
} as const;

/** The rewards to say in one line: wardrobe pieces and achievements, by title. */
export interface RewardSummary {
  readonly items: readonly string[];
  readonly achievements: readonly string[];
}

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
    return waiting
      ? SW_COPY.waiting(t('stormwatch.rewards.theAchievement', { title: a }))
      : SW_COPY.achievement(a);
  }
  const parts = [
    items.length === 1
      ? items[0]
      : items.length > 1
        ? t('stormwatch.rewards.pieces', { n: items.length })
        : null,
    ach.length ? t('stormwatch.rewards.achievements', { n: ach.length }) : null,
  ].filter((p): p is string => !!p);
  const what =
    parts.length === 2
      ? t('stormwatch.rewards.both', { a: parts[0] ?? '', b: parts[1] ?? '' })
      : (parts[0] ?? '');
  return t(waiting ? 'stormwatch.rewards.waiting' : 'stormwatch.rewards.added', { what });
}
