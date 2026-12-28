/**
 * hook28: the "one more" card. One concrete next step with a direct button: the cheapest star
 * still to earn (game/one-more.ts `pickOneMore`), how far the stars are from the next unlock, and
 * a tap that replays that battle. Shown at a run's end (scenes/run/flow.ts) and at the top of the
 * Battles list (ui/battle-list.ts). Pure DOM; its words come from text.json `hook.oneMore`.
 */
import { t } from '../content/copy';
import type { OneMore } from '../game/one-more';
import { bonusCount } from '../rules/bonus';
import type { BonusDef } from '../rules/types';
import { iconSvg } from './glyphs';

export interface OneMoreView {
  mapId: string;
  /** "One more? · 4 ★ to unlock Hoarfrost". */
  lead: string;
  /** "Replay Floodmeadow". */
  title: string;
  /** "★ Push a Drowned into a chasm". */
  goal: string;
  /** All three, for a screen reader. */
  aria: string;
}

const CSS = `
.sw-onemore { box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%;
  max-width: 460px; min-height: 60px; margin: 0; padding: 7px 12px; border-radius: 12px;
  font: inherit; text-align: left; cursor: pointer; touch-action: manipulation; flex: none;
  color: var(--sc-text, #f4ecd8); border: 3px solid var(--sc-line, #060f12);
  background: linear-gradient(180deg, rgba(96, 74, 26, 0.96) 0%, rgba(58, 46, 20, 0.96) 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 214, 120, 0.4), inset 0 1px 0 rgba(255, 236, 190, 0.3),
    0 4px 0 rgba(2, 8, 10, 0.75); }
.sw-onemore:active { transform: translateY(3px); }
.sw-onemore:focus-visible { outline: 3px solid var(--sc-text, #f4ecd8); outline-offset: 3px; }
.sw-onemore__words { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.sw-onemore__lead { font-size: 12.5px; font-weight: 800; letter-spacing: 0.05em; line-height: 1.15;
  text-transform: uppercase; color: var(--sc-gold, #ffc83d); }
.sw-onemore__title { font-family: var(--sc-font, inherit); font-weight: 800; font-size: 20px;
  line-height: 1.1; letter-spacing: 0.01em; overflow-wrap: anywhere; }
.sw-onemore__goal { font-size: 14px; font-weight: 700; line-height: 1.2; color: var(--sc-text, #f4ecd8);
  opacity: 0.92; }
.sw-onemore__go { flex: none; display: block; }
.sw-onemore__go .sw-ico { width: 20px; height: 20px; fill: currentColor; stroke: var(--sc-line, #060f12);
  stroke-width: 1.6; stroke-linejoin: round; paint-order: stroke; overflow: visible; }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-onemore { min-height: 46px; padding: 4px 12px; }
  .sw-onemore__words { flex-direction: row; flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
  .sw-onemore__lead { flex: 1 1 100%; font-size: 11.5px; }
  .sw-onemore__title { font-size: 17px; }
  .sw-onemore__goal { font-size: 13px; }
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById('sw-onemore-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-onemore-style';
  st.textContent = CSS;
  doc.head.append(st);
}

/** A goal in full words ("No house hit", "Push a Drowned into a chasm"). */
function goalWords(pick: Pick<OneMore, 'goal' | 'bonus'>): string | null {
  const b: BonusDef | undefined = pick.bonus;
  if (pick.goal === 'bonus' && b) {
    const n = b.kind === 'quick' ? (b.turn ?? 0) : bonusCount(b);
    return t(`battle.bonus.goal.${b.kind}`, { n });
  }
  if (pick.goal === 'houses') return t('battle.goal.houses');
  if (pick.goal === 'heroes') return t('battle.goal.heroes');
  return null;
}

/**
 * The card's words. `unlock`: the next star unlock and the stars toward it (null: all earned);
 * `total`: the stars in the record and the most the list gives (the lead when nothing is left
 * to unlock).
 */
export function oneMoreView(
  pick: OneMore,
  unlock: { got: number; need: number; name: string } | null,
  total: { got: number; of: number },
): OneMoreView {
  const kicker = t('hook.oneMore.kicker');
  const far = unlock
    ? t('hook.oneMore.toUnlock', { n: Math.max(1, unlock.need - unlock.got), name: unlock.name })
    : t('hook.oneMore.allUnlocked', total);
  const lead = `${kicker} \u00b7 ${far}`;
  const title = t('hook.oneMore.replay', { map: pick.name });
  const words = goalWords(pick);
  const goal = words ? t('hook.oneMore.goal', { goal: words }) : t('hook.oneMore.any');
  return { mapId: pick.mapId, lead, title, goal, aria: `${lead}. ${title}. ${goal}` };
}

/** The card: one button. `onGo` gets the battle to replay. */
export function oneMoreCard(
  doc: Document,
  view: OneMoreView,
  onGo: (mapId: string) => void,
): HTMLButtonElement {
  ensureStyle(doc);
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = 'sw-onemore';
  b.dataset.testid = 'one-more';
  b.dataset.map = view.mapId;
  b.setAttribute('aria-label', view.aria);
  const words = doc.createElement('span');
  words.className = 'sw-onemore__words';
  for (const [cls, text] of [
    ['sw-onemore__lead', view.lead],
    ['sw-onemore__title', view.title],
    ['sw-onemore__goal', view.goal],
  ] as const) {
    const s = doc.createElement('span');
    s.className = cls;
    s.textContent = text;
    words.append(s);
  }
  const go = doc.createElement('span');
  go.className = 'sw-onemore__go';
  go.setAttribute('aria-hidden', 'true');
  go.append(iconSvg('play'));
  b.append(words, go);
  let gone = false;
  b.addEventListener('click', () => {
    if (gone) return;
    gone = true;
    onGo(view.mapId);
  });
  return b;
}
