/**
 * The Hint (D-032, lane help): one tap and the suggested next action is outlined on the board,
 * with a line for the help bubble ("Try: Wren bolts the beetle"). Unlimited and free.
 *
 * This module is pure words and DOM: the scene asks the controller for the plan (`hintPlan` in
 * src/game/controller/assist.ts) and hands it here to describe and outline.
 * The button itself is the skin lane's (`data-action="hint"` in the HUD's bottom bar); if the HUD
 * has none, `bindHintButton` adds a fallback so the feature is never missing.
 */

import { t } from '../content/copy';
import type { Action, Coord, GameState, Unit } from '../rules/types';
import {
  HINT_WORDS,
  splitArticle,
  unitName,
  unitShort,
  WRIGHT_ABILITIES,
  WRIGHT_NAME,
} from './words';

/**
 * The Hint's plan as this module reads it: the shape `hintPlan` (controller/assist.ts) returns.
 * Declared here because ui/ must not import the controller.
 */
export interface HintPlan {
  kind: 'step' | 'safe' | 'helpless';
  action: Action | null;
  follow: Action | null;
  risk: number;
  after: number;
  kills: number;
  /**
   * refine3 #4 (rules3): the health each wright pays for the step, `{ unit, damage }` per wright
   * that pays. Optional: a plan without it (or empty) reads as free.
   */
  cost?: readonly { unit: string; damage: number; next?: boolean; by?: string }[] | null;
  /**
   * refine4 #5: what the plan does, counted the way the ability card's chips and the board's
   * "Saves house" badges count it. Optional: without it the words fall back to risk/after/kills.
   */
  gain?: {
    win: boolean;
    saved: number;
    housesHit: number;
    kills: number;
    /** fix30a: kills the coming Drowned turn makes because of the plan ("Sets up a kill"). */
    setsUp?: number;
    hits: number;
    shields: readonly { unit: string; damage: number }[];
    rule: 'dredger' | 'choir' | 'maelstrom' | 'anchor' | null;
    ruleCount: number;
    /** fix26a: the plan's effect on the bonus goal (`bonusShift`, as the preview's tag). */
    bonus?: 'earns' | 'plus' | 'loses' | null;
    /** hint34: the health each hero loses to the steps themselves, as the board's chip shows it. */
    hurt?: readonly { unit: string; damage: number }[];
    /** words36: the def of the one Drowned killed, when it is not the unit aimed at. */
    killedOther?: string | null;
  } | null;
  /** refine4 #2: 2 when this step finishes the plan the last hint made. */
  part?: 1 | 2;
  /** A free step closer to the Drowned (nothing can be hit this turn, nothing threatens). */
  approach?: boolean;
  /** critic5 #10: on safe/helpless, the heroes who could still act but have nothing useful. */
  idle?: readonly string[];
  /** hint9: on safe/helpless, the heroes ending the turn now would lose (weather or Drowned). */
  doomed?: readonly { unit: string; falls: boolean }[];
  /**
   * daily31: the plan reaches for the bonus goal beyond its own step: it sets the goal up for
   * another hero or the next turn (`setup`, `keeps`), or (on `safe`) ends the turn with the
   * Drowned left standing so the goal can still be met (`hold`).
   */
  route?: 'setup' | 'keeps' | 'hold';
  /** daily31: the goal is open and the Hint sees no safe way to it: it says so, once. */
  bonusOut?: boolean;
  /** hint32: the Hint said so, and the goal has come back into reach: it says that, once. */
  bonusBack?: boolean;
}

/**
 * hint9: "Wren will fall!", "Osric will go down!", "Wren and Osric will go down!": the warning
 * for heroes the coming turn takes off the board. Shared by the Hint, the readout and End turn.
 */
export function doomWords(doomed: readonly { unit: string; falls: boolean }[]): string | null {
  if (doomed.length === 0) return null;
  if (doomed.length === 1) {
    const d = doomed[0]!;
    return t(d.falls ? 'hint.doom.fall' : 'hint.doom.down', { who: wrightName(d.unit) });
  }
  const names = doomed.map((d) => wrightName(d.unit));
  return t('hint.doom.many', { list: names.slice(0, -1).join(', '), last: names.at(-1) ?? '' });
}

/** hint9: where a doomed hero's warning points instead of End turn. */
export const DOOM_UNDO = t('hint.undo');

/**
 * The doom lines' shapes, built from their copy keys (`hint.doom.*`) with every name a hole:
 * the test follows the copy table, so a reworded or translated warning still reads red.
 */
const DOOM_SHAPES: readonly RegExp[] = (
  ['hint.doom.fall', 'hint.doom.down', 'hint.doom.many'] as const
).map((key) => {
  const HOLE = '\u0001';
  const words = t(key, { who: HOLE, list: HOLE, last: HOLE });
  const body = words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(HOLE, '.+?');
  return new RegExp(body);
});

/** A help line that warns of a hero lost (hint9): the readout shows it in threat red. */
export const isDoomLine = (text: string | null | undefined): boolean =>
  !!text && DOOM_SHAPES.some((re) => re.test(text));

/** What the board shows for a hint: the wright to ring, the tiles to pulse, the selection. */
export interface HintFocus {
  /** The help bubble's line. */
  text: string;
  /** The wright to outline (null: End turn). */
  unit: string | null;
  /**
   * The tiles to pulse: the move's end, or the ability's target. Never the target a move sets up
   * (fix29b: that read as the place to walk). Empty for End turn.
   */
  tiles: Coord[];
  /**
   * What the scene should select so the step shows as it would by hand: the wright, the ability
   * (for an ability step) and the action to arm, so its preview chip and ghost show at once and
   * one more tap on the target does it. null: End turn.
   */
  select: { unit: string; ability: string | null; armed: Action | null } | null;
  /** The plan's kind: a step to take, nothing threatened, or nothing that helps. */
  kind: HintPlan['kind'];
  /** hint9: ending the turn now loses a hero: the scene must not point at End turn. */
  doomed?: boolean;
  /**
   * hint37: the ★ note leading `text` ("Hint skips ★: needs …"), when this tap says it. The
   * focus is then the move's own (pin, tiles, selection), as for a second tap.
   */
  note?: string;
}

/** The ability's one name (Bolt, Gust, Rime). */
const ABILITY: Record<string, string> = {
  bolt: t('hint.ability.bolt'),
  gust: t('hint.ability.gust'),
  rime: t('hint.ability.rime'),
  draft: t('hint.ability.draft'),
};

/** What each bonus goal needs, in three words (the goals a kill counts toward). */
const NEED: Partial<Record<string, string>> = {
  multiKill: t('hint.need.multiKill'),
  weatherKill: t('hint.need.weatherKill'),
  fallKill: t('hint.need.fallKill'),
  bumpKill: t('hint.need.bumpKill'),
  crushKill: t('hint.need.crushKill'),
  shatterKill: t('hint.need.shatterKill'),
  chainKill: t('hint.need.chainKill'),
  feedKill: t('hint.need.feedKill'),
};

/**
 * words36 (panel23k-a #1: "Try Osric. Hint won't get ★: needs a water-bolt kill." when only
 * Wren bolts): the abilities that can earn each bonus goal, so the ★ note names the hero who
 * can earn it, or no hero at all. Goals any hero can make (a double kill, a shatter, the
 * weather) name nobody.
 */
const NEED_ABILITY: Partial<Record<string, readonly string[]>> = {
  chainKill: ['bolt'],
  fallKill: ['gust', 'draft'],
  crushKill: ['gust', 'draft'],
  bumpKill: ['gust', 'draft'],
  feedKill: ['gust', 'draft'],
};

/** words36: the one hero on the board who can earn this goal, or null (none, or several). */
export function bonusHero(state: GameState, kind: string): string | null {
  const need = NEED_ABILITY[kind];
  if (!need) return null;
  const able = (state.battle?.units ?? []).filter(
    (u) =>
      u.side === 'wright' &&
      u.hp > 0 &&
      (WRIGHT_ABILITIES as Record<string, readonly string[]>)[u.def]?.some((a) => need.includes(a)),
  );
  return able.length === 1 ? wrightName(able[0]!.id) : null;
}

const wrightName = (id: string): string =>
  (WRIGHT_NAME as Record<string, string>)[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

function unitOn(state: GameState, x: number, y: number): Unit | undefined {
  return state.battle?.units.find(
    (u) => x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size,
  );
}

/**
 * "the beetle", "Osric", "the Anchor", as the object of the step's verb. fix24a (panel23b N3):
 * es words it with its preposition ("al escarabajo", "a Osric"), so the verb never needs one
 * and "a el" never shows; en reads the same as before.
 */
function nameOf(u: Unit): string {
  const n = unitShort(u.def);
  if (u.side === 'wright') return t('hint.to.name', { name: n });
  // guard35: "la draga" takes "a la draga", never "al la draga"; "el ancla" folds to "al ancla".
  const { plain, rest } = splitArticle(n);
  return plain ? t('hint.to.the', { name: rest }) : t('hint.to.name', { name: rest });
}

/** The Drowned nearest (x, y), for "the water by the beetle". */
function nearestFoe(state: GameState, x: number, y: number): Unit | undefined {
  let best: Unit | undefined;
  let d = Number.POSITIVE_INFINITY;
  for (const u of state.battle?.units ?? []) {
    if (u.side !== 'drowned') continue;
    const dx = Math.max(u.x - x, 0, x - (u.x + u.size - 1));
    const dy = Math.max(u.y - y, 0, y - (u.y + u.size - 1));
    if (dx + dy < d) {
      d = dx + dy;
      best = u;
    }
  }
  return best;
}

/** What an ability is aimed at, in a few plain words: "the beetle", "the water by the beetle". */
function targetWords(
  state: GameState,
  a: Extract<Action, { type: 'ability' }>,
  /** fix26a: just the place ("the lit tile"), so the line has room for its outcome. */
  bare = false,
): string {
  const there = unitOn(state, a.x, a.y);
  // fix29b (panel23e-a: "Wren: Bolt Hesper" read as zapping a friend): a bolt aimed at a hero
  // chains through her. hint37 (panel23l-a #1: "Bolt through Osric" still read as Osric being
  // the target): the line names the tile ("Bolt Osric's tile"), and the gain that follows says
  // why; the hero's own price comes after it.
  if (there && there.id !== a.unit && there.side === 'wright' && a.ability === 'bolt')
    return t('hint.to.tileOf', { name: unitShort(there.def) });
  if (there && there.id !== a.unit) return nameOf(there);
  const b = state.battle;
  const tile = b?.tiles[a.y * (b?.width ?? 0) + a.x];
  // words36 (panel23k-a nit: "Bolt the lit tile" beside "Bolt the water"): wet ground carries
  // the Bolt like water, so it is named for what it is.
  const place =
    tile?.kind === 'water'
      ? t('hint.to.water')
      : tile?.kind === 'ground' && tile.wet > 0
        ? t('hint.to.wet')
        : t('hint.to.litTile');
  const foe = bare ? undefined : nearestFoe(state, a.x, a.y);
  return foe ? t('hint.by', { place, foe: nameOf(foe) }) : place;
}

/**
 * refine4 #4: the boss rule a step plays, in the words of the boss's intro tip, so the hint
 * teaches it ("Bolt the water it dug": "The water zaps the Dredger.").
 */
export function ruleWords(rule: NonNullable<HintPlan['gain']>['rule'], count = 1): string {
  switch (rule) {
    case 'dredger':
      return t('hint.rule.dredger');
    case 'choir':
      return t('hint.rule.choir', { n: Math.max(count, 1) });
    case 'maelstrom':
      return t('hint.rule.maelstrom', { n: Math.max(count, 1) });
    case 'anchor':
      return t('hint.rule.anchor');
    default:
      return '';
  }
}

/**
 * What the step wins, in at most two short phrases so the line fits on a phone (refine4 #5):
 * the win, else houses saved (the board's "Saves house" badges), the Drowned it sinks (the skull
 * chip), the boss rule it plays, the damage it deals (the sword chip), the hero it shields. Every
 * number is the chips' own: the hint never claims what the board doesn't show.
 */
export function gains(plan: HintPlan, compact = false): string {
  const g = plan.gain;
  if (!g) {
    const saved = plan.risk - plan.after;
    if (saved > 0) return ` ${t('hint.saves', { n: saved })}`;
    if (plan.kills > 0) return ` ${t('hint.kills', { n: plan.kills })}`;
    return '';
  }
  // fix26a (panel23d bug 1): a win that forfeits the bonus says so; one that earns it says that.
  if (g.win) {
    if (g.bonus === 'loses') return ` ${t(compact ? 'hint.winNoBonusShort' : 'hint.winNoBonus')}`;
    if (g.bonus === 'earns') return ` ${t('hint.winBonus')}`;
    return ` ${t('hint.win')}`;
  }
  const out: string[] = [];
  // fix26a (bug 6): the bonus first when the step earns it, so the short line keeps it.
  if (g.bonus === 'earns') out.push(t('hint.earns'));
  // daily31: a step that only makes sense for the star says so ("Sets up the ★.").
  else if (plan.route === 'setup' || plan.route === 'keeps') out.push(t('hint.bonusSetup'));
  if (g.saved > 0) out.push(t('hint.saves', { n: g.saved }));
  // words36 (panel23k-a nit: "Bolt the dredger. Kills one." when the beetle died): a lone
  // kill that is not the unit aimed at is named.
  if (g.kills === 1 && g.killedOther)
    out.push(t('hint.killsThe', { name: killName(g.killedOther) }));
  else if (g.kills > 0) out.push(t(compact ? 'hint.killsShort' : 'hint.kills', { n: g.kills }));
  // fix30a: a Drowned the coming turn sinks is set up, not killed: the cast's chips say "Hits for
  // 2 · freezes", and "Kills one." over them read as a promise the cast does not keep.
  else if ((g.setsUp ?? 0) > 0) out.push(t('hint.setsUp', { n: g.setsUp ?? 0 }));
  if (g.rule) out.push(ruleWords(g.rule, g.ruleCount));
  if (g.hits > 0) out.push(t('hint.hits', { n: g.hits }));
  const shield = g.shields.find((c) => c.damage > 0);
  if (shield) out.push(t('hint.shields', { who: wrightName(shield.unit), n: shield.damage }));
  return out.length ? ` ${out.slice(0, 2).join(' ')}` : '';
}

/** words36: "the beetle" (es "al escarabajo"), "a la draga": the unit a kill names. */
function killName(def: string): string {
  const { plain, rest } = splitArticle(unitShort(def));
  return plain ? t('hint.to.the', { name: rest }) : t('hint.to.name', { name: rest });
}

/** A Drowned in a sentence: "the Anchor" (a boss keeps its capital), "the beetle" (es "del"). */
const foe = (def: string): string => {
  const n = unitName(def);
  // A boss keeps its capital ("the Anchor", "del Ancla"); guard35: "de la Draga", never "del la".
  const lead = splitArticle(n);
  const { plain, rest } = lead.rest !== n ? lead : splitArticle(unitShort(def));
  return plain ? t('hint.from', { name: rest }) : t('hint.fromName', { name: rest });
};

/**
 * What the step costs the heroes, after its gains so it reads as the price: " Osric takes 2."
 * Empty when the plan pays nothing or says nothing (refine3 #8, hud3).
 */
export function costWords(plan: Pick<HintPlan, 'cost'>): string {
  const paid = (plan.cost ?? []).filter((c) => c && c.damage > 0);
  if (paid.length === 0) return '';
  // skip12 (critic11 P1): health lost on the Drowned's turn says so, and whose attack takes it
  // ("Hesper takes 2 from the Anchor next turn"), so it never reads as the step's own price.
  const parts = paid.map((c) => {
    const who = wrightName(c.unit);
    if (!c.next) return t('hint.cost.now', { who, n: c.damage });
    if (c.by) return t('hint.cost.nextFrom', { who, n: c.damage, foe: foe(c.by) });
    return t('hint.cost.next', { who, n: c.damage });
  });
  const line = andList(parts);
  return ` ${line}.`;
}

/**
 * Words and marks for the Hint's plan (`hintPlan` in src/game/controller/assist.ts). null:
 * nothing to show (not the player's turn). It never goes quiet while a house is threatened: a
 * step names the wright, the tile or target and what it saves; with no step it says why.
 */

export function describeHint(
  state: GameState,
  plan: HintPlan | null,
  /** Kept for the call sites: the Hint never arms or confirms now (flow15). */
  _confirm = true,
  /**
   * flow15 (panel: hint-confirm-confirm won every battle): the Hint teaches, it never plays.
   * Stage 1 rings the hero to use ("Try Wren."); stage 2 shows where and on what. Neither arms
   * the action: the player still taps the target and Confirm.
   */
  stage: 1 | 2 = 2,
): HintFocus | null {
  if (state.battle?.phase !== 'player' || !plan) return null;
  const a = plan.action;
  if (plan.kind !== 'step' || !a || (a.type !== 'move' && a.type !== 'ability')) {
    // hint9 (critic8 P0): never "Every house is safe. Tap End turn." over a hero the weather or
    // the Drowned will take: say who, and point back at Undo, not End turn.
    const doom = doomWords(plan.doomed ?? []);
    if (doom) {
      const text = `${doom} ${DOOM_UNDO}`;
      return { text, unit: null, tiles: [], select: null, kind: plan.kind, doomed: true };
    }
    // calm16 (R-10.1b): the calm opening turn's button reads Ready, and nothing can hit yet.
    if (state.battle.calm) {
      return { text: t('hint.calm'), unit: null, tiles: [], select: null, kind: plan.kind };
    }
    // daily31: the Drowned are left standing on purpose: the goal needs them next turn.
    if (plan.route === 'hold') {
      return { text: t('hint.hold'), unit: null, tiles: [], select: null, kind: plan.kind };
    }
    // critic5 #10: a hero still standing by has nothing useful, so ending with them is a choice.
    const idle = (plan.idle ?? []).map(wrightName);
    const names = idle.length > 1 ? andList(idle) : idle[0];
    const head =
      plan.kind === 'helpless'
        ? t('hint.helpless', { n: plan.risk === 1 ? 1 : 2 })
        : t('hint.safe');
    // hint34 (panel23i-a #4: "Every house is safe. Tap End turn." over two heroes free to act,
    // then End turn's own "2 can act"): the heroes still free are always named, so the line
    // never reads as "nobody is left". Past ten words the shorter wording keeps the names and
    // says why ending is fine; three names past ten words say "No hero has anything useful
    // left." The bare "Tap End turn." is only for a turn with nobody free.
    const n = idle.length > 1 ? 2 : 1;
    const text = !names
      ? t('hint.endTurn', { head })
      : ((wordCount(t('hint.idle', { head, names, n })) <= 10
          ? t('hint.idle', { head, names, n })
          : null) ??
        // words36 (panel23k-a #3): the short and the all-heroes lines end "Tap End turn." too;
        // the short line drops the head to fit, since naming the idle heroes matters more.
        (wordCount(t('hint.idleShort', { names, n })) <= 10
          ? t('hint.idleShort', { names, n })
          : null) ??
        t('hint.idleAll', { head }));
    return { text, unit: null, tiles: [], select: null, kind: plan.kind };
  }
  const who = wrightName(a.unit);
  if (stage === 1) {
    // daily31 (panel23g-b #1): no safe way to the bonus goal is said early, in one short line,
    // not left for the last turn's "Wins, no ★".
    // words36 (panel23k-a #1): the ★ note never says "Try Osric" over a goal only Wren can
    // earn. It names the hero who can earn it ("… by Wren."), or no hero.
    // hint37 (panel23l-a #3: the note was a tap of its own, with no pin, over Wren selected
    // under a line about Osric): the same tap shows the move too, pin and all, with the note
    // leading the move's own line. The scene marks the board as for a second tap.
    const kind = state.battle.bonus?.kind ?? '';
    const need = plan.bonusOut ? NEED[kind] : null;
    if (need) {
      const earner = bonusHero(state, kind);
      const note = earner ? t('hint.tryOutBy', { need, hero: earner }) : t('hint.tryOut', { need });
      const where = describeHint(state, { ...plan, bonusOut: false }, _confirm, 2);
      if (where) return { ...where, text: `${note} ${where.text}`, note };
    }
    return {
      text: plan.bonusBack ? t('hint.tryBack', { who }) : t('hint.try', { who }),
      unit: a.unit,
      tiles: [],
      select: { unit: a.unit, ability: null, armed: null },
      kind: 'step',
    };
  }
  if (a.type === 'move' && plan.approach) {
    return {
      text: t('hint.approach', { who }),
      unit: a.unit,
      tiles: [{ x: a.x, y: a.y }],
      select: { unit: a.unit, ability: null, armed: null },
      kind: 'step',
    };
  }
  if (a.type === 'move') {
    const then = plan.follow?.type === 'ability' ? plan.follow : null;
    const ability = then ? (ABILITY[then.ability] ?? then.ability) : '';
    // polish31 (panel23g-a #4: "Move Osric to the arrow, then Gust." said nothing of why): a
    // shorter wording ("Move Osric there, then Gust.") leaves room for what it does.
    // hint37 (panel23l-a #4: "Osric to the arrow, then Gust." was the one move line without
    // "Move"): one wording; the gain's compact form ("Kills 2.") makes the room instead.
    const lines = then ? [t('hint.moveThen', { who, ability })] : [t('hint.move', { who })];
    return {
      text: short(lines, plan, lastHero(state, a.unit)),
      unit: a.unit,
      // fix29b (panel23e-a F2: "Move Wren to the arrow" and six "can't walk there" taps): only
      // the tile to walk to is marked. The follow-up's target pulsed too, and its arrow was the
      // one the eye found; step 2 marks the target once she stands there.
      tiles: [{ x: a.x, y: a.y }],
      select: { unit: a.unit, ability: null, armed: null },
      kind: 'step',
    };
  }
  return {
    // guide17: the hero's name leads ("Bolt the water" alone read as a fourth hero).
    text: short(
      [false, true].map((bare) =>
        t('hint.step', {
          who,
          ability: ABILITY[a.ability] ?? a.ability,
          target: targetWords(state, a, bare),
        }),
      ),
      plan,
      lastHero(state, a.unit),
    ),
    unit: a.unit,
    tiles: [{ x: a.x, y: a.y }],
    select: { unit: a.unit, ability: a.ability, armed: null },
    kind: 'step',
  };
}

/** "Wren, Osric and Hesper". */
function andList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return t('hint.and', { list: names.slice(0, -1).join(', '), last: names.at(-1) ?? '' });
}

/**
 * hint37 (panel23l-a #1): a Hint line is ten words at most, but its gain and its price are
 * never the part dropped to fit: a line that keeps both may run to this many words. The worst
 * case is a move-then line ("Move Wren to the arrow, then Bolt.", 7), a four-word gain and a
 * house with three heroes ("House −1, Wren −1, Osric −1, Hesper −1."). The words are short: the
 * read bar's two lines hold it (tests/e2e/hint37.spec.ts measures the line on the board).
 */
export const HINT_KEPT_WORDS = 19;

/** The words in a line. */
export const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

/**
 * flow15: the hint's line and its first gain, kept to 10 words. fix26a (panel23d bug 6): the
 * outcome is never the part dropped. Tried in order: each wording of the line (longest first)
 * with the gain, then with the gain's compact form; only a line with no room at all goes bare.
 */
/**
 * guard35 (panel23j-b, boss T4: the last hero's "Move Osric to the arrow, then Gust. Hits for 3."
 * left a beetle on a house, and End turn already read "1 house hit"): no other hero is free to
 * act after this one, so the houses the coming turn hits after the step are the line's price.
 */
function lastHero(state: GameState, unit: string): boolean {
  return !(state.battle?.units ?? []).some(
    (u) => u.side === 'wright' && u.id !== unit && u.hp > 0 && !u.acted && !u.frozen,
  );
}

function short(lines: readonly string[], plan: HintPlan, last = false): string {
  const firstOf = (gain: string) => gain.trim().split(/(?<=[.!])\s+/)[0] ?? '';
  const full = firstOf(gains(plan));
  const compact = firstOf(gains(plan, true));
  // polish31 (panel23g-b #7: on B3 T2 the Hint's Gust threw the beetle into a house, Town −1,
  // and the line only said what it saved): a line whose own steps hit a house says so, and that
  // price is never the part dropped to fit.
  const g = plan.gain;
  // hint32 (panel23h-b: on B3 T2 "Bolt the lit tile. Saves a house." hit Osric for 1 and only
  // the preview said so): a line whose own steps hurt a hero names the hero and the health,
  // as the board's chip does ("Osric −1."), and that is never dropped either.
  // hint34 (panel23i-a #1): every hero the steps hurt, by name and with the chip's own number
  // (`gain.hurt`, gross: `cost` is net of the coming turn, so a hit that replaced one the hero
  // would have taken anyway went unnamed). Two or more read "Osric −1, Hesper −1." A winning
  // blow names it too: health carries on through a run, so the price is real after the win.
  const own = (g?.hurt ?? (plan.cost ?? []).filter((c) => c && !c.next)).filter(
    (c) => c && c.damage > 0,
  );
  const hero = heroPrice(own);
  // guard35: the last free hero's line also names the houses the turn end hits after it.
  const hit = g && !g.win ? Math.max(g.housesHit, last ? plan.after : 0) : 0;
  const house = hit > 0 ? t('hint.costsHouse', { n: hit }) : '';
  const price = [house, hero].filter(Boolean).join(' ');
  // Both prices and a two-step line: "House −1, Wren −1." keeps it to ten words.
  const tight = house && hero ? t('hint.costsBoth', { n: hit, hero }) : '';
  // guard35 (panel23j-a #3: "Wren: Bolt the water." under "★ needs a water bolt") : a first gain
  // too long for the line ("The water zaps and jams the Dredger.") gives way to the next one
  // ("Hits for 3."), so the line still says what the bolt does, not only that it bolts.
  const rest = gains(plan)
    .trim()
    .split(/(?<=[.!])\s+/)
    .slice(1)
    .filter(Boolean);
  const gain = !!(full || compact || rest.length);
  const tails = price
    ? [
        full && `${full} ${price}`,
        compact && `${compact} ${price}`,
        ...rest.map((r) => `${r} ${price}`),
        price,
        tight,
      ].filter(Boolean)
    : [full, compact, ...rest];
  for (const tail of tails) {
    // hint37 (panel23l-a #1: "Wren: Bolt through Osric. Osric −1, Hesper −1." over a Bolt that
    // saved a house): a tail that is only the price never stands in for a gain the step has.
    if (price && gain && (tail === price || tail === tight)) break;
    for (const line of lines) {
      const both = tail ? `${line} ${tail}` : line;
      if (wordCount(both) <= 10) return both;
    }
  }
  // hint37: the benefit always leads the costs, even when the two run a word or two past ten:
  // the shortest wording, its shortest gain, then the price.
  const shortest = lines.at(-1) ?? '';
  if (gain) {
    const shortGain = [compact, full, ...rest]
      .filter(Boolean)
      .sort((x, y) => wordCount(x) - wordCount(y))[0];
    const priceShort = tight && wordCount(tight) < wordCount(price) ? tight : price;
    return [shortest, shortGain, priceShort].filter(Boolean).join(' ');
  }
  return price ? `${shortest} ${tight || price}` : shortest;
}

/** hint34: "Osric −1.", or "Osric −1, Hesper −1." for more than one; "" for none. */
export function heroPrice(hurt: readonly { unit: string; damage: number }[]): string {
  if (hurt.length === 0) return '';
  if (hurt.length === 1)
    return t('hint.costsHero', { who: wrightName(hurt[0]!.unit), n: hurt[0]!.damage });
  const list = hurt.map((c) => t('hint.costsItem', { who: wrightName(c.unit), n: c.damage }));
  return t('hint.costsHeroes', { list: list.join(', ') });
}

/** The selector the skin lane gives the Hint button. */
export const HINT_SELECTOR = '[data-action="hint"]';

/** The HUD's own Hint button (`hud.ts`), which raises its own intent rather than this binding's. */
export const HUD_HINT_SELECTOR = '.sw-ctl__hint';

const FALLBACK_CSS = `
.sw-hint-fallback { position: fixed; z-index: 30; left: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px));
  min-width: 56px; min-height: 48px; padding: 6px 14px; border-radius: 14px; border: 3px solid #0f1830;
  background: #2b3d6e; color: #fff6df; font: 700 16px/1 system-ui, sans-serif; letter-spacing: 0.02em;
  box-shadow: 0 4px 0 #0f1830; cursor: pointer; pointer-events: auto; touch-action: manipulation; }
.sw-hint-fallback:active { transform: translateY(3px); box-shadow: 0 1px 0 #0f1830; }
.sw-hint-fallback[disabled] { opacity: 0.45; cursor: default; }
`;

/**
 * Wire every Hint button under `root` (event delegation, so a HUD rebuilt later still works).
 * When the HUD shows none, a fallback button is added to `host`. Returns a dispose function and
 * a setter to switch the button(s) on and off with the turn.
 */
export function bindHintButton(
  doc: Document,
  root: HTMLElement,
  host: HTMLElement,
  fire: () => void,
): { dispose(): void; setEnabled(on: boolean): void } {
  let fallback: HTMLButtonElement | null = null;
  let style: HTMLStyleElement | null = null;
  let disposed = false;
  const onClick = (e: Event) => {
    const t = e.target as Element | null;
    const btn = t?.closest?.(HINT_SELECTOR);
    if (!btn || (btn as HTMLButtonElement).disabled) return;
    // The HUD's own Hint button raises `{ kind: 'hint' }`, which the scene already answers:
    // firing here too would run the hint search (and its cue) twice for one tap.
    if (btn.matches(HUD_HINT_SELECTOR)) return;
    e.preventDefault();
    fire();
  };
  root.addEventListener('click', onClick);
  // Give the skin's HUD a frame to mount before adding the fallback. A scene that exits within
  // that frame must not get a button afterwards, so the frame checks `disposed`.
  const win = doc.defaultView;
  const raf = win?.requestAnimationFrame?.bind(win) ?? ((f: () => void) => setTimeout(f, 16));
  raf(() => {
    if (disposed || root.querySelector(HINT_SELECTOR)) return;
    style = doc.createElement('style');
    style.textContent = FALLBACK_CSS;
    doc.head.append(style);
    fallback = doc.createElement('button');
    fallback.type = 'button';
    fallback.className = 'sw-hint-fallback';
    fallback.dataset.action = 'hint';
    fallback.dataset.testid = 'hint';
    fallback.setAttribute('aria-label', `${HINT_WORDS.label}: ${HINT_WORDS.tip}`);
    fallback.textContent = HINT_WORDS.label;
    host.append(fallback);
    if (!root.contains(fallback)) fallback.addEventListener('click', onClick);
  });
  return {
    dispose() {
      disposed = true;
      root.removeEventListener('click', onClick);
      fallback?.remove();
      style?.remove();
    },
    setEnabled(on) {
      for (const b of root.querySelectorAll<HTMLButtonElement>(HINT_SELECTOR)) b.disabled = !on;
      if (fallback) fallback.disabled = !on;
    },
  };
}
