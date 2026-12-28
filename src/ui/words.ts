/**
 * Every player-facing word the HUD says, in one place: names, the weather in plain words, what a
 * tile does, what a Drowned is about to do. D-032: warm, short and casual. "Hearts" (the code's
 * glass), "Weather" (the code's Almanac), "attack" (the code's telegraph). Pure functions of the state they are handed (no DOM),
 * so they are unit-tested in Node.
 *
 * The HUD reads the state and describes it; it never re-derives a rule. Where a sentence needs a
 * number the state does not carry (Bolt's range, Gust's line), the number is the one fixed in
 * docs/rules.md R-4.4.
 */

import { loadContent, type UiTagId } from '../content';
import { hasCopy, t, tx } from '../content/copy';
import { FIRST_HERO, WRIGHT_IDS as HERO_IDS, isHero } from '../content/registry';
import { WRIGHT_PALETTE } from '../game/palette';
import type { RetryOffer } from '../game/retry';
import { SQUALL_DAMAGE } from '../rules/almanac';
import { bonusCount } from '../rules/bonus';
import { attackUnit } from '../rules/drowned';
import { opposite } from '../rules/geom';
import { BattleOver, cloneBattle } from '../rules/state';
import { BUMP_DROWNED, BUMP_HERO } from '../rules/tuning';
import type {
  AbilityId,
  AlmanacCard,
  BattleState,
  BattleStep,
  BonusDef,
  BonusKind,
  BonusProgress,
  Dir,
  GameEvent,
  Intent,
  Tile,
  Unit,
  UpgradeId,
  WeatherKind,
  WrightId,
} from '../rules/types';
import type { ReachReason } from '../scenes/battle-model';

export const WRIGHT_IDS: readonly WrightId[] = HERO_IDS;

export function isWright(id: string): id is WrightId {
  return isHero(id);
}

/**
 * The wrights' identity colours (D-023 PD-W2): material, never light. The HUD uses them for the
 * roster's stripe and name and the inspect card's; never for a glow.
 */
export const WRIGHT_COLOR: Readonly<Record<WrightId, string>> = WRIGHT_PALETTE;

/** Names and copy come from the content pack (src/content/data/*.json and text.json). */
const CONTENT = loadContent();

export const WRIGHT_NAME: Readonly<Record<WrightId, string>> = Object.fromEntries(
  WRIGHT_IDS.map((id) => [id, CONTENT.units[id]?.name ?? id]),
) as Record<WrightId, string>;

export const WRIGHT_ROLE: Readonly<Record<WrightId, string>> = Object.fromEntries(
  WRIGHT_IDS.map((id) => [id, CONTENT.text.units[id]?.title ?? '']),
) as Record<WrightId, string>;

/** Each wright's abilities, in the order the bar shows them (from its unit def). */
export const WRIGHT_ABILITIES: Readonly<Record<WrightId, readonly AbilityId[]>> =
  Object.fromEntries(
    WRIGHT_IDS.map((id): [WrightId, readonly AbilityId[]] => [
      id,
      CONTENT.units[id]?.abilities ?? [],
    ]),
  ) as unknown as Record<WrightId, readonly AbilityId[]>;

const ABILITY_IDS = Object.keys(CONTENT.abilities) as AbilityId[];

export const ABILITY_NAME: Readonly<Record<AbilityId, string>> = Object.fromEntries(
  ABILITY_IDS.map((id) => [id, CONTENT.abilities[id]?.name ?? id]),
) as Record<AbilityId, string>;

/** What the ability does, in one sentence (desktop buttons and the inspect card). */
export const ABILITY_TEXT: Readonly<Record<AbilityId, string>> = Object.fromEntries(
  ABILITY_IDS.map((id) => {
    const a = CONTENT.abilities[id];
    return [id, a?.effect || a?.text || ''];
  }),
) as Record<AbilityId, string>;

/** The same in a few words (content's `action`), for the phone ability bar. */
export const ABILITY_SHORT: Readonly<Record<AbilityId, string>> = Object.fromEntries(
  ABILITY_IDS.map((id) => [id, CONTENT.abilities[id]?.action || ABILITY_NAME[id]]),
) as Record<AbilityId, string>;

/**
 * What an ability needs to have a target, for a button with none (hud4: "No target from here"
 * said nothing of range). Fits two lines of the narrowest ability button.
 */
export function abilityNeed(a: AbilityId): string {
  const key = `words.needs.${a}`;
  return hasCopy(key) ? tx(key) : t('words.needs.none');
}

const UPGRADE_IDS = Object.keys(CONTENT.upgrades) as UpgradeId[];

export const UPGRADE_NAME: Readonly<Record<UpgradeId, string>> = Object.fromEntries(
  UPGRADE_IDS.map((id) => [id, CONTENT.upgrades[id]?.name ?? id]),
) as Record<UpgradeId, string>;

/** What an upgrade does, in one sentence that names its wright (content's `effect`). */
export const UPGRADE_TEXT: Readonly<Record<UpgradeId, string>> = Object.fromEntries(
  UPGRADE_IDS.map((id) => {
    const u = CONTENT.upgrades[id];
    return [id, u?.effect || u?.text || ''];
  }),
) as Record<UpgradeId, string>;

export const UPGRADE_WRIGHT: Readonly<Record<UpgradeId, WrightId>> = Object.fromEntries(
  UPGRADE_IDS.map((id) => [id, CONTENT.upgrades[id]?.wright ?? FIRST_HERO]),
) as Record<UpgradeId, WrightId>;

/** A unit's name for the HUD, from its def. */
export function unitName(def: string): string {
  return CONTENT.units[def]?.name ?? def.charAt(0).toUpperCase() + def.slice(1);
}

/** The short name used inside sentences ("Wren takes 1", "beetle"). */
export function unitShort(def: string): string {
  if (isWright(def)) return WRIGHT_NAME[def];
  const n = unitName(def);
  return n
    .replace(/^The /, 'the ')
    .replace(/^Brine /, '')
    .toLowerCase();
}

/** "the beetle" (i18n2): the article is the copy table's; a name that has one keeps it. */
export function theUnit(short: string): string {
  // fix23a: a name that already opens with one of the locale's articles keeps it ("la draga").
  const first = short.split(' ')[0] ?? '';
  return ARTICLES.has(first) ? short : t('words.the', { name: short });
}

const ARTICLES = new Set(t('words.articles').split(' '));
/** The article a name gets when it has none ("the", es "el"): the one "al"/"del" contract. */
const PLAIN_ARTICLE = t('words.the', { name: '' }).trim().toLowerCase();

/**
 * guard35 (panel23j-b #4: "lanza al la draga"): a name split at its own leading article. `plain`
 * is true when it opens with no article, or with the one "al"/"del" fold in ("el", "the");
 * `rest` is then the name without it. A name led by another article ("la draga") keeps it.
 */
export function splitArticle(name: string): { plain: boolean; rest: string } {
  const [first = '', ...more] = name.split(' ');
  const art = first.toLowerCase();
  if (more.length === 0 || !ARTICLES.has(art)) return { plain: true, rest: name };
  if (art === PLAIN_ARTICLE) return { plain: true, rest: more.join(' ') };
  return { plain: false, rest: `${art} ${more.join(' ')}` };
}

/**
 * "Click" for "Tap" in a line a mouse player reads (i18n2: the words come from the copy table,
 * so a Spanish "Toca" becomes "Haz clic en").
 */
export function mouseWords(line: string): string {
  const swap = (from: string, to: string, s: string): string =>
    s.replace(new RegExp(`(^|[^\\p{L}])${from}(?![\\p{L}])`, 'gu'), `$1${to}`);
  const tap = t('model.tap');
  const click = t('model.click');
  return swap(tap.toLowerCase(), click.toLowerCase(), swap(tap, click, line));
}

/** A boss that ice can't hold says so (the Anchor, the Engine); null for the rest. */
export function coldNote(def: string): string | null {
  const d = CONTENT.units[def];
  if (!d?.boss || d.freezable !== false) return null;
  // kit17: Rime targets no boss but the Anchor, and its weak-spot line already says what the ice
  // does to its chain, so the Anchor needs no cold note.
  return d.exploit === 'chainFreeze' ? null : t('words.coldNote');
}

/**
 * Why an aimed ability can't take a tap, as one line (critic3 #9). `reason` is the input model's
 * reason (reachReason): a code that picks the sentence, and its words ("the beetle in the way takes
 * the gust first"), which some sentences quote; `what`
 * names the tapped thing ("the beetle", "the Engine", "Osric"), or null for a bare tile. The rule
 * comes first, in the ability's own words: "Rime only goes straight."
 */
export function refusalLine(
  ability: string,
  what: string | null,
  reason: ReachReason,
  range: { min: number; max: number },
): string {
  const reach = range.min === range.max ? `${range.max}` : `${range.min}-${range.max}`;
  const tiles = t('words.refusal.tiles', { max: range.max, reach });
  const there = what ?? t('words.refusal.there');
  // copykeys2: the sentence is picked by the reason's code (reachReason), never by its words, so
  // rewording a `model.why.*` line is safe.
  const why = reason.text;
  switch (reason.code) {
    case 'notInLine':
      return t('words.refusal.straight', { ability });
    case 'outOfRange':
      return t('words.refusal.tooFar', { ability, tiles });
    case 'tooClose':
      return t('words.refusal.tooClose', { ability, tiles });
    case 'nothingToFreeze':
      return t('words.refusal.noFreeze', { ability });
    case 'nothingToHurl':
      return t('words.refusal.noHurl', { ability });
    case 'blocked':
      return t('words.refusal.blocked', { ability, what: there });
    // truth18: Rime reached it and refused it (R-4.4k): it says so, not "can't reach".
    case 'refused':
      return t('words.refusal.refused', { ability, what: what ?? t('words.refusal.that'), why });
    default:
      return t('words.refusal.cantReach', { ability, what: there, why });
  }
}

/** Is this unit def a boss (the region bosses, the Maelstrom and the Engine)? */
export function isBossDef(def: string): boolean {
  return CONTENT.units[def]?.boss === true;
}

/** How to beat a Drowned (or use a wright), from text.json. */
export function drownedNote(def: string): string | null {
  return CONTENT.text.units[def]?.tip ?? null;
}

// ---------------------------------------------------------------------------------------------
// The Almanac
// ---------------------------------------------------------------------------------------------

export const WEATHER_NAME: Readonly<Record<WeatherKind, string>> = Object.fromEntries(
  (Object.keys(CONTENT.text.weather) as WeatherKind[]).map((k) => [
    k,
    CONTENT.text.weather[k]?.name ?? k,
  ]),
) as Record<WeatherKind, string>;

/**
 * Directions as the player sees them (clarity, critic C11): the board is a diamond on screen, so
 * the rules' north is up and to the right. The camera pans and zooms but never turns.
 */
const DIR_WORD: Readonly<Record<Dir, string>> = {
  N: t('words.dir.N'),
  E: t('words.dir.E'),
  S: t('words.dir.S'),
  W: t('words.dir.W'),
};

/**
 * marks15: the words painted on a spawn tile's floor (two lines, split at `|`): what the violet
 * ripple means, on the ripple itself, the first time and every time it shows.
 */
export const SPAWN_LABEL = t('words.spawnLabel');

/** fix23a (panel23 P5: "Saves house" in English on a Spanish board): the house chips' words. */
export const HOUSE_CHIP = {
  save: t('battle.peek.chip.savesHouse'),
  hit: t('battle.peek.chip.hitsHouseBang'),
} as const;

export function dirWord(d: Dir): string {
  return DIR_WORD[d];
}

/**
 * A line with each number that ends a phrase held to the word before it by a non-breaking
 * space, so a narrow box never leaves "1" alone on a line ("Wren takes / 1", critic10). A
 * number that leads its words ("2 houses hit") already wraps with them; other spaces break.
 */
export function keepNumbers(t: string): string {
  return t.replace(/ (\d+)(?=\s*[.,;:·)→]|\s*$)/g, '\u00a0$1');
}

/**
 * The sign each banded weather draws on its tiles (board8: a soft wash with blue puddles, arrows or
 * snowflakes; the old stripes are gone). intro9 (critic8 P2: "On stripes" with no stripes in
 * sight): the words name the mark the player can see.
 */
export const BAND_SIGN: Readonly<Record<'rain' | 'gust' | 'frost', string>> = {
  rain: t('words.sign.rain'),
  gust: t('words.sign.gust'),
  frost: t('words.sign.frost'),
};

const bandSign = (card: AlmanacCard): string =>
  card.kind === 'rain' || card.kind === 'gust' || card.kind === 'frost'
    ? BAND_SIGN[card.kind]
    : t('words.sign.other');

/** "On tiles with puddles", "3 marked tiles": what the card touches, as the board shows it. */
export function bandLabel(card: AlmanacCard): string {
  return band(card).label;
}

/** The band label, and whether it is a banded card's "On tiles with" line. */
function band(card: AlmanacCard): { label: string; onTiles: boolean } {
  const no = (label: string) => ({ label, onTiles: false });
  if (card.kind === 'squall') {
    return no(
      card.marks.length === 0
        ? t('words.band.noMarks')
        : t('words.band.markedTiles', { n: card.marks.length }),
    );
  }
  if (card.kind === 'fog')
    return no(
      card.hide === 0
        ? t('words.band.nothingToHide')
        : t('words.band.spawnMarks', { n: card.hide }),
    );
  if (card.kind === 'calm') return no(t('words.band.nextWide'));
  if (card.axis === null || card.bands.length === 0) return no(t('words.band.noTiles'));
  // No row or column numbers: the board shows none. The label names the mark the board draws
  // there (ux10, critic9: "The striped line" was cryptic; intro9: the stripes became puddles,
  // arrows and snowflakes). The chip has its own shorter word (hud chipBand).
  return { label: t('words.band.onTiles', { sign: bandSign(card) }), onTiles: true };
}

/**
 * The Almanac card's band line, a wide card included (polish11, critic10: a wide Fog with nothing
 * to hide read "Nothing to hide, wide"). Only a banded card says "wide": a Squall's and a Fog's
 * counts already carry it.
 */
export function almanacBand(card: AlmanacCard): string {
  const { label, onTiles } = band(card);
  return card.wide && onTiles ? t('words.band.wide', { label }) : label;
}

/** A banded card (Rain, Gust, Frost) with no band on this board. */
const unbanded = (card: AlmanacCard): boolean =>
  (card.kind === 'rain' || card.kind === 'gust' || card.kind === 'frost') &&
  (card.axis === null || card.bands.length === 0);

/**
 * What this turn's weather will do to the units, read from the end-turn forecast's own events
 * (the rules run on a copy, R-13.3): the pushes, bumps and falls between the `weather` event and
 * the next step. A gust's "slide 1" is only the push: on ice a unit keeps going (qa 7), so the
 * card names who moves and how far. Empty when the forecast has no weather in it.
 */
export interface WeatherMove {
  unit: string;
  /** Tiles moved, slides on ice included. */
  steps: number;
  /** A slide carried it past the first tile. */
  slid: boolean;
  fell: boolean;
  bumped: boolean;
}

export function weatherMoves(events: readonly GameEvent[] | null | undefined): WeatherMove[] {
  if (!events) return [];
  const out = new Map<string, WeatherMove>();
  const at = (unit: string): WeatherMove => {
    let m = out.get(unit);
    if (!m) {
      m = { unit, steps: 0, slid: false, fell: false, bumped: false };
      out.set(unit, m);
    }
    return m;
  };
  let inWeather = false;
  for (const e of events) {
    if (e.type === 'weather') inWeather = true;
    else if (e.type === 'step') {
      if (inWeather) break;
    } else if (!inWeather) continue;
    else if (e.type === 'push') {
      const m = at(e.unit);
      m.steps++;
      if (e.cause === 'slide') m.slid = true;
    } else if (e.type === 'fall') at(e.unit).fell = true;
    else if (e.type === 'bump') at(e.unit).bumped = true;
  }
  return [...out.values()];
}

/** What a bump costs this unit (R-6.2, D-082): a Drowned takes more than a hero or a boss. */
export function bumpCost(b: BattleState, id: string): number {
  const u = b.units.find((x) => x.id === id);
  return u && u.side === 'drowned' && !isBossDef(u.def) ? BUMP_DROWNED : BUMP_HERO;
}

/** "Osric slides 3 on ice", "the beetle falls", "Wren bumps, takes 1": one unit's weather move. */
function moveWords(b: BattleState, m: WeatherMove): string {
  const name = cap(whoById(b, m.unit));
  if (m.fell) return t('words.move.falls', { name });
  const n = bumpCost(b, m.unit);
  if (m.steps === 0)
    return m.bumped ? t('words.move.bumps', { name, n }) : t('words.move.stays', { name });
  const slide = t(m.slid ? 'words.move.slidesIce' : 'words.move.slides', { name, steps: m.steps });
  return m.bumped ? t('words.move.slideBumps', { slide, n }) : slide;
}

/**
 * The gust's line for this board: who it moves and how far, from the forecast. null when the
 * forecast is missing (not the player's turn) or the gust moves no one.
 */
export function gustNow(
  b: BattleState,
  events: readonly GameEvent[] | null | undefined,
  max = 2,
): string | null {
  const moves = weatherMoves(events).filter((m) => m.steps > 0 || m.bumped || m.fell);
  if (moves.length === 0) return null;
  // The long slides first: they are the surprise.
  moves.sort((x, y) => y.steps - x.steps);
  const shown = moves.slice(0, max).map((m) => moveWords(b, m));
  const more = moves.length - shown.length;
  const list = shown.join(', ');
  return more > 0
    ? t('words.move.more', { moves: list, n: more })
    : t('words.move.line', { moves: list });
}

const hasIce = (b: BattleState | null | undefined): boolean =>
  !!b && b.tiles.some((t) => t.kind === 'ice');

/**
 * What the card does, in plain words (desktop and the inspect card). With the board and the
 * end-turn forecast, a gust also says who it moves this turn and how far.
 */
export function weatherEffect(
  card: AlmanacCard,
  b?: BattleState | null,
  forecast?: readonly GameEvent[] | null,
): string {
  if (unbanded(card)) return t('words.effect.misses');
  switch (card.kind) {
    case 'rain':
      return t('words.effect.rain');
    case 'gust': {
      const dir = card.dir ? ` ${DIR_WORD[card.dir]}` : '';
      const base = t(hasIce(b) ? 'words.effect.gustIce' : 'words.effect.gust', { dir });
      const now = b ? gustNow(b, forecast, 4) : null;
      return now ? t('words.effect.gustNow', { base, now }) : base;
    }
    case 'frost':
      return t('words.effect.frost');
    case 'squall':
      return card.marks.length === 0
        ? t('words.effect.squallNone')
        : t('words.effect.squall', { n: card.marks.length, damage: SQUALL_DAMAGE });
    // Fog and Calm are cut from play (D-032); a few quiet words while the rules still name them.
    case 'fog':
      return t('words.effect.fog');
    case 'calm':
      return t('words.effect.calm');
  }
}

/** The same in a few words, for a phone's narrow rail. */
export function weatherShort(
  card: AlmanacCard,
  b?: BattleState | null,
  forecast?: readonly GameEvent[] | null,
): string {
  if (unbanded(card)) return t('words.short.misses');
  switch (card.kind) {
    case 'rain':
      return t('words.short.rain');
    case 'gust': {
      const now = b ? gustNow(b, forecast) : null;
      if (now) return now;
      const dir = card.dir ? ` ${DIR_WORD[card.dir]}` : '';
      return t(hasIce(b) ? 'words.short.gustIce' : 'words.short.gust', { dir });
    }
    case 'frost':
      return t('words.short.frost');
    case 'squall':
      return card.marks.length === 0
        ? t('words.short.squallNone')
        : t('words.short.squall', { damage: SQUALL_DAMAGE });
    case 'fog':
      return t('words.short.fog');
    case 'calm':
      return t('words.short.calm');
  }
}

/** When the card resolves, which is the whole point of reading it. */
export const WEATHER_WHEN = t('words.weatherWhen');

/**
 * The line under the current card about the one after it (the draw pile is hidden, R-9). null on
 * the last turn of a timed battle (qa 14): no card follows it.
 */
export function nextCardLine(
  card: AlmanacCard | null,
  wideNext: boolean,
  b?: Pick<BattleState, 'turn' | 'turnLimit'> | null,
): string | null {
  if (b && b.turnLimit > 0 && b.turn >= b.turnLimit) return null;
  if (card?.kind === 'calm' || wideNext) return t('words.nextCard.wide');
  return t('words.nextCard.new');
}

// ---------------------------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------------------------

/** The turn banner's words for each step (docs/design.md "Turn order"). null = no banner. */
export function stepBanner(step: BattleStep): { title: string; note: string } | null {
  if (step === 'roundEnd') return null;
  return {
    title: tx(`words.banner.${step}.title`),
    note: tx(`words.banner.${step}.note`),
  };
}

/** calm16 (R-10.1b): the surface step's banner at the end of the calm opening turn. */
export const FIRST_RISE_BANNER: Readonly<{ title: string; note: string }> = {
  title: t('words.banner.firstRise.title'),
  note: t('words.banner.firstRise.note'),
};

export function turnLabel(
  b: Pick<BattleState, 'turn' | 'turnLimit'> & Partial<Pick<BattleState, 'kind'>>,
): string {
  if (b.turnLimit > 0) return t('words.turn.limited', { turn: b.turn, limit: b.turnLimit });
  // A boss has no turn limit: the slot names the fight instead (refine3 #10, critic2: "1 / no
  // rush" read as odd copy in a Turn slot). "Turn 3 · Boss".
  return b.kind === 'boss'
    ? t('words.turn.boss', { turn: b.turn, boss: BOSS_TURN_WORDS })
    : t('words.turn.plain', { turn: b.turn });
}

export function ordinal(n: number): string {
  const s = n % 100;
  if (s >= 11 && s <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

// ---------------------------------------------------------------------------------------------
// Tiles and units (the inspect card)
// ---------------------------------------------------------------------------------------------

export function tileAt(b: BattleState, x: number, y: number): Tile | null {
  if (x < 0 || y < 0 || x >= b.width || y >= b.height) return null;
  return b.tiles[y * b.width + x] ?? null;
}

export function unitAt(b: BattleState, x: number, y: number): Unit | null {
  for (const u of b.units) {
    if (x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size) return u;
  }
  return null;
}

/** A tile's name and what it does. */
export function tileWords(t: Tile): { name: string; text: string } {
  const words = (k: string, n?: number) => ({
    name: tx(`words.tile.${k}.name`),
    text: tx(`words.tile.${k}.text`, n === undefined ? undefined : { n }),
  });
  if (t.kind === 'ground') return t.wet > 0 ? words('wet', t.wet) : words('moss');
  if (t.kind === 'house') return t.hits > 0 ? words('houseHit', t.hits) : words('house');
  return words(t.kind);
}

/** What stands on a tile, for an intent sentence: "a house", "Wren", "a beetle", "nothing". */
export function targetWords(b: BattleState, x: number, y: number, self: Unit | null): string {
  const tile = tileAt(b, x, y);
  if (!tile) return t('words.target.offBoard');
  const u = unitAt(b, x, y);
  if (u && u !== self) {
    if (isWright(u.def)) return WRIGHT_NAME[u.def];
    return t('words.target.unit', { name: unitShort(u.def) }).replace('a the ', 'the ');
  }
  if (tile.kind === 'house') return t('words.target.house');
  return t('words.target.nothing');
}

/** A Drowned's next attack in words, naming what it will land on. */
export function intentWords(b: BattleState, u: Unit, intent: Intent | null): string {
  if (u.frozen) return t('words.intent.frozen');
  if (!intent) return t('words.intent.none');
  switch (intent.kind) {
    case 'melee': {
      // marks15 (casual panel: "attacks down-right" is meaningless on a diamond board): the board
      // lights this Drowned's line and tile while its card is open, so the words point there.
      const what = targetWords(b, u.x + intent.dx, u.y + intent.dy, u);
      return t('words.intent.melee', { damage: intent.damage, what });
    }
    case 'sweep': {
      // The Raker: the front tile and both beside it. Read on the board as it stands.
      const hit = hitParts(b, attackOutcome(b, u, intent), u);
      return hit.length
        ? t('words.intent.sweepHit', { damage: intent.damage, hit: hit.join(', ') })
        : t('words.intent.sweep', { damage: intent.damage });
    }
    case 'lob': {
      const what = targetWords(b, intent.x, intent.y, u);
      return t('words.intent.lob', { damage: intent.damage, what });
    }
    case 'flood': {
      if (intent.frost) return frostWords(b, attackOutcome(b, u, intent));
      let houses = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          if (tileAt(b, intent.x + dx, intent.y + dy)?.kind === 'house') houses++;
        }
      }
      return houses > 0 ? t('words.intent.floodHouses', { n: houses }) : t('words.intent.flood');
    }
    case 'pull':
      return t('words.intent.pull');
    case 'line': {
      if (intent.drag) {
        if (!intent.both) return chainWords(b, u, intent.dir, attackOutcome(b, u, intent));
        // Thrown both ways: one clause per end, each read on the board the first one leaves.
        return chainOutcomes(b, u, intent)
          .map((o) => chainWords(b, u, o.dir, o.ev))
          .join(' ');
      }
      if (intent.dig) {
        const lead = t('words.intent.dig', { n: intent.length });
        const hit = hitParts(b, attackOutcome(b, u, intent), u);
        const each = intent.damage > 0 ? t('words.intent.digEach', { damage: intent.damage }) : '';
        return hit.length
          ? t('words.intent.digHit', { lead, each, hit: hit.join(', ') })
          : t('words.intent.digNone', { lead });
      }
      return t('words.intent.line', { n: intent.length, damage: intent.damage });
    }
    case 'strikes':
      return t('words.intent.strikes', { n: intent.tiles.length, damage: intent.damage });
  }
}

/**
 * What a Drowned's attack would do if it landed on the board as it stands: the rules' own
 * `attackUnit`, run on a copy (the preview principle), so the words can never disagree with the
 * resolution. Used for the bosses, whose attacks a player can't guess.
 */
export function attackOutcome(b: BattleState, u: Unit, intent: Intent): GameEvent[] {
  const s = cloneBattle(b);
  const me = s.units.find((x) => x.id === u.id);
  if (!me) return [];
  me.intent = { ...intent } as Intent;
  const ctx = { c: CONTENT, s, ev: [] as GameEvent[] };
  try {
    attackUnit(ctx, me);
  } catch (e) {
    if (!(e instanceof BattleOver)) throw e;
  }
  return ctx.ev;
}

/**
 * A chain thrown both ways, one end at a time as the rules resolve it (`dir` first, then the
 * opposite end, on the board the first left), each end's events apart.
 */
function chainOutcomes(
  b: BattleState,
  u: Unit,
  intent: Extract<Intent, { kind: 'line' }>,
): { dir: Dir; ev: GameEvent[] }[] {
  const s = cloneBattle(b);
  const out: { dir: Dir; ev: GameEvent[] }[] = [];
  for (const dir of [intent.dir, opposite(intent.dir)]) {
    const me = s.units.find((x) => x.id === u.id);
    if (!me) break;
    me.intent = { ...intent, dir, both: false };
    const ctx = { c: CONTENT, s, ev: [] as GameEvent[] };
    try {
      attackUnit(ctx, me);
    } catch (e) {
      if (!(e instanceof BattleOver)) throw e;
      out.push({ dir, ev: ctx.ev });
      break;
    }
    out.push({ dir, ev: ctx.ev });
  }
  return out;
}

/** A unit by id in a sentence: "Osric", "the beetle", "the Anchor". */
function whoById(b: BattleState, id: string): string {
  const u = b.units.find((x) => x.id === id);
  return u ? who(u.def) : t('words.who.it');
}

function who(def: string): string {
  if (isWright(def)) return WRIGHT_NAME[def];
  if (CONTENT.units[def]?.boss) return unitName(def).replace(/^The /, 'the ');
  return theUnit(unitShort(def));
}

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Houses hit, then each unit's damage or death, in event order: "1 house hit, Wren takes 1". */
function hitParts(b: BattleState, ev: readonly GameEvent[], self: Unit | null): string[] {
  let houses = 0;
  const hurt = new Map<string, number>();
  const dead = new Set<string>();
  for (const e of ev) {
    if (e.type === 'houseHit') houses++;
    else if (e.type === 'damage' && e.amount > 0 && e.unit !== self?.id)
      hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
    else if (e.type === 'death') dead.add(e.unit);
  }
  const out: string[] = [];
  if (houses) out.push(t('words.hit.houses', { n: houses }));
  for (const [id, n] of hurt)
    out.push(
      dead.has(id)
        ? t('words.hit.dies', { name: whoById(b, id) })
        : t('words.hit.takes', { name: whoById(b, id), n }),
    );
  for (const id of dead) if (!hurt.has(id)) out.push(t('words.hit.dies', { name: whoById(b, id) }));
  return out;
}

/** The Anchor's chain: what it catches first, and where that ends up. */
function chainWords(b: BattleState, u: Unit, dir: Dir, ev: readonly GameEvent[]): string {
  // A boss throws a chain; a small Drowned (the Harpooner) throws a hook.
  const lead = CONTENT.units[u.def]?.boss
    ? t('words.chain.lead', { dir: DIR_WORD[dir] })
    : t('words.chain.hookLead', { dir: DIR_WORD[dir] });
  if (ev.some((e) => e.type === 'houseHit')) return t('words.chain.house', { lead });
  const caught = ev.find(
    (e): e is Extract<GameEvent, { unit: string }> =>
      (e.type === 'push' ||
        e.type === 'pushResisted' ||
        e.type === 'damage' ||
        e.type === 'bump') &&
      e.unit !== u.id,
  );
  if (!caught) return t('words.chain.nothing', { lead });
  const name = whoById(b, caught.unit);
  if (ev.some((e) => e.type === 'pushResisted' && e.unit === caught.unit))
    return t('words.chain.holds', { lead, name });
  const steps = ev.filter((e) => e.type === 'push' && e.unit === caught.unit).length;
  const bump = ev.find((e) => e.type === 'bump' && e.unit === caught.unit);
  let what = t('words.chain.drags', { lead, name, n: steps });
  if (bump?.type === 'bump') {
    const into =
      bump.into.kind === 'unit'
        ? t('words.chain.intoUnit', { name: whoById(b, bump.into.unit) })
        : t('words.chain.intoTile', {
            tile: tileWords({ kind: bump.into.tile, wet: 0, hits: 0 } as Tile).name.toLowerCase(),
          });
    what =
      steps > 0
        ? t('words.chain.dragsInto', { what, into })
        : t('words.chain.pulls', { lead, name, into });
  }
  const fell = ev.some((e) => e.type === 'fall' && e.unit === caught.unit);
  const mired = ev.some((e) => e.type === 'mired' && e.unit === caught.unit);
  const tail = fell
    ? t('words.chain.falls', { name: cap(name) })
    : mired
      ? t('words.chain.jams', { name: cap(name) })
      : '';
  const hit = hitParts(b, ev, null).filter((p) => !(fell && p.startsWith(name)));
  const hitText = hit.length ? t('words.chain.hit', { hit: cap(hit.join(', ')) }) : '';
  return t('words.chain.end', { what, tail, hit: hitText });
}

/** The Choir's frost song: water in the 2×2 turns to ice, and who stands in it freezes. */
function frostWords(b: BattleState, ev: readonly GameEvent[]): string {
  let ice = 0;
  const frozen: string[] = [];
  for (const e of ev) {
    if (e.type === 'tile' && e.cause === 'frost') ice++;
    else if (e.type === 'freeze' && e.cause === 'frost') frozen.push(e.unit);
  }
  if (!ice) return t('words.frost.none');
  const lead = t('words.frost.lead', { n: ice });
  if (!frozen.length) return t('words.frost.leadEnd', { lead });
  const and = (names: string[]): string =>
    names.length === 1
      ? names[0]!
      : t('words.list.and', { list: names.slice(0, -1).join(', '), last: names.at(-1) ?? '' });
  const names = frozen.map((id) => whoById(b, id));
  const froze = t('words.frost.froze', { lead, names: cap(and(names)), n: names.length });
  // The song's ice holds a wright through the next player turn (R-11.7f).
  const held = frozen
    .filter((id) => b.units.find((x) => x.id === id)?.side === 'wright')
    .map((id) => whoById(b, id));
  if (!held.length) return t('words.frost.frozeEnd', { froze });
  const stays = t('words.frost.stays', { n: held.length });
  return held.length === names.length
    ? t('words.frost.allHeld', { froze, stays })
    : t('words.frost.someHeld', { froze, held: cap(and(held)), stays });
}

// ---------------------------------------------------------------------------------------------
// Boss tags and health
// ---------------------------------------------------------------------------------------------

/** The words for the tag chips: content's `text.ui.tags`. */
const tag = (id: UiTagId) => ({ label: tx(`ui.tags.${id}.label`), tip: tx(`ui.tags.${id}.tip`) });
const TAG_WORDS: Readonly<Record<UiTagId, { label: string; tip: string }>> = {
  conducts: tag('conducts'),
  chain: tag('chain'),
  frost: tag('frost'),
  still: tag('still'),
};

export function tagWords(id: UiTagId): { label: string; tip: string } {
  return TAG_WORDS[id];
}

/** End turn's spoken name while it reads Skip or Confirm (content's `text.ui.endTurn`). */
export const END_ARIA: Readonly<{ skip: string; confirm: string }> = {
  skip: t('ui.endTurn.skip'),
  confirm: t('ui.endTurn.confirm'),
};

/**
 * truth15 (ITB critic: armor was invisible, a 3 read as a kill and left it on 1): the inspect line
 * for a unit with armor, "Armor 2: every hit does 2 less, until it is frozen."; null with none.
 */
export function armorWords(def: string): string | null {
  const n = CONTENT.units[def]?.armor ?? 0;
  // depth18: a shatter ignores armor (R-5), so the line says the ice is the way through.
  return n > 0 ? t('words.armor', { n }) : null;
}

/** The tag chips a unit shows in the inspect panel, in a fixed order. */
export function unitTags(u: Unit): UiTagId[] {
  const d = CONTENT.units[u.def];
  if (!d) return [];
  const out: UiTagId[] = [];
  if (d.conductive) out.push('conducts');
  if (d.attack.kind === 'line' && (d.attack.drag ?? 0) > 0) out.push('chain');
  if (d.attack.kind === 'flood' && d.attack.frost) out.push('frost');
  if (d.boss && d.move === 0) out.push('still');
  return out;
}

/**
 * A Drowned's health for the inspect panel. D-032: a boss's attack no longer grows when it is
 * wounded, so there is no wounded line (`woundedAt` is always null; the shape stays for the HUD).
 */
export function healthWords(u: Unit): {
  hp: number;
  maxHp: number;
  wounded: boolean;
  woundedAt: number | null;
  text: string;
} {
  return {
    hp: u.hp,
    maxHp: u.maxHp,
    wounded: false,
    woundedAt: null,
    text: t('words.health', { hp: u.hp, max: u.maxHp }),
  };
}

/**
 * Which boss guards each region, by id: the key into `words.bossName`, `words.bossEnd` and
 * `words.bossFall`. Never read from the words (a reworded boss label must not lose its name).
 */
const REGION_BOSS: Readonly<Record<string, string>> = {
  reedwater: 'dredger',
  'gale-cliffs': 'anchor',
  'rime-fens': 'choir',
  'drowned-bay': 'maelstrom',
};

/** A region boss's key ("anchor"), or "" for no region or one without a boss here. */
export const regionBossKey = (region: string | null | undefined): string =>
  (region ? REGION_BOSS[region] : undefined) ?? '';

/** A region boss's display name (`words.bossName`: "The Anchor"), or null. */
export function bossName(region: string | null | undefined): string | null {
  const key = regionBossKey(region);
  return key && hasCopy(`words.bossName.${key}`) ? tx(`words.bossName.${key}`) : null;
}

/**
 * bossfeel15: the boss set-piece's words (`words.bossFall`). The banner names the fall, then one
 * story beat that leads into the region's boss scene (story.json) without telling it, then one
 * hero's line. Who speaks is not copy: it is fixed here.
 */
const BOSS_FALL_WHO: Readonly<Record<string, WrightId>> = {
  dredger: 'wren',
  anchor: 'osric',
  choir: 'hesper',
  engine: 'osric',
};

/**
 * The set-piece banner for a boss battle won (`bossDefeated` or `engineBroken`), or null for any
 * other win. `alive` are the heroes still standing: a downed hero says nothing, and another
 * standing hero is not handed their line.
 */
export function bossFallWords(
  reason: string,
  region: string | null | undefined,
  alive: readonly WrightId[],
): { title: string; note: string; who: WrightId | null; line: string | null } | null {
  const key =
    reason === 'engineBroken' ? 'engine' : reason === 'bossDefeated' ? regionBossKey(region) : '';
  const who = BOSS_FALL_WHO[key];
  if (!who || !hasCopy(`words.bossFall.${key}.title`)) return null;
  const speaks = alive.includes(who);
  return {
    title: tx(`words.bossFall.${key}.title`),
    note: tx(`words.bossFall.${key}.story`),
    who: speaks ? who : null,
    line: speaks ? tx(`words.bossFall.${key}.line`) : null,
  };
}

/** The battle's end words for the result panel. `region` names the boss that fell. */
export function resultWords(
  outcome: 'won' | 'lost',
  reason: string,
  region?: string | null,
  near = true,
): { title: string; note: string } {
  if (outcome === 'won') {
    if (reason === 'bossDefeated') {
      const name = bossName(region);
      const end = `words.bossEnd.${regionBossKey(region)}`;
      const known = hasCopy(`${end}.verb`);
      if (name)
        return {
          title: t('words.result.bossDown', {
            name,
            verb: known ? tx(`${end}.verb`) : t('words.result.downVerb'),
          }),
          note: known ? tx(`${end}.note`) : t('words.result.tideTurns'),
        };
      return pair('words.result.boss');
    }
    if (reason === 'engineBroken') return pair('words.result.engine');
    if (reason === 'shoreCleared') return pair('words.result.shore');
    return pair('words.result.held');
  }
  // A loss never blames (D-032): "So close!" only for a real near miss (refine3 #10, critic2:
  // it read wrong after nine turns of doing nothing), else plainly that the Drowned held. Then
  // what happened and a way back in. The note is the cause (D-030b, `lossCause`); these are its
  // stand-ins when the battle is not known.
  const title = near ? t('words.result.near') : LOST_TITLE;
  if (reason === 'wrightsDown') return { title, note: t('words.result.wrightsDown') };
  return { title, note: t('words.result.town') };
}

/** A `{ title, note }` pair from the table. */
const pair = (key: string): { title: string; note: string } => ({
  title: tx(`${key}.title`),
  note: tx(`${key}.note`),
});

/** A loss that was not a near miss (refine3 #10). */
export const LOST_TITLE = t('words.result.lost');

/**
 * Was this loss a real near miss (refine3 #10)? The foe was nearly beaten: a boss down to its last
 * quarter of health (2 or less counts too), or a battle lost on its last turn, or with a single
 * Drowned of 2 health or less left on the board. Anything else gets the plain title.
 */
export function nearMiss(b: Pick<BattleState, 'kind' | 'turn' | 'turnLimit' | 'units'>): boolean {
  const foes = b.units.filter((u) => u.side === 'drowned' && u.hp > 0);
  if (b.kind === 'boss') {
    const boss = foes.find((u) => isBossDef(u.def));
    if (!boss) return true;
    return boss.hp <= Math.max(2, Math.ceil(boss.maxHp / 4));
  }
  if (b.turnLimit > 0 && b.turn >= b.turnLimit) return true;
  return foes.length === 0 || (foes.length === 1 && (foes[0]?.hp ?? 0) <= 2);
}

/**
 * What happened, warmly, with one tip for next time (D-030b, D-032: never blame).
 * `lastHits` is the houses hit in the turn that ended it (`b.turn`, its `houseHit` events).
 *   "3 house hits on turn 2 were too much for the town. Tip: End turn warns you first."
 */
export function lossCause(reason: string, b: Pick<BattleState, 'turn'>, lastHits: number): string {
  if (reason === 'wrightsDown') return t('words.loss.wrightsDown', { turn: b.turn });
  if (lastHits <= 0) return t('words.loss.noHits', { turn: b.turn });
  // One hit on a house costs the town 1 (D-032, refine2 #4, hearts18): the same count as the top
  // bar and the "Town hits" stat beside it, so the numbers always add up.
  return t('words.loss.hits', { n: lastHits, turn: b.turn });
}

/** A battle goal's words (i18n22): the rules name it in English; the copy table words it. */
export function goalText(g: {
  id?: string;
  text: string;
  turn?: number;
  kind?: BonusKind;
  n?: number;
}): string {
  if (g.id === 'houses') return t('battle.goal.houses');
  if (g.id === 'heroes') return t('battle.goal.heroes');
  if (g.id === 'quick' && g.turn !== undefined) return t('battle.goal.quick', { n: g.turn });
  if (g.id === 'bonus' && g.kind) return bonusGoalText(g.kind, g.kind === 'quick' ? g.turn : g.n);
  return g.text;
}

/** depth24: a bonus goal in full ("Push 2 Drowned into a chasm"); `n` is a quick goal's turn. */
export function bonusGoalText(kind: BonusKind, n: number | undefined): string {
  return t(`battle.bonus.goal.${kind}`, { n: n ?? 1 });
}

/** depth24: the bonus chip's short words ("Chasm drop 1/2", "By turn 4"). */
export function bonusChipText(p: BonusProgress): string {
  const n = p.kind === 'quick' ? (p.turn ?? 0) : bonusCount(p);
  const label = t(`battle.bonus.chip.${p.kind}`, { n });
  const counted = p.kind !== 'quick' && p.kind !== 'noHurt' && p.kind !== 'multiKill' && n > 1;
  return counted && !p.done
    ? t('battle.bonus.count', { label, count: Math.min(p.count, n), n })
    : label;
}

/** depth24: the bonus goal of a battle in full, from its progress. */
export function bonusLine(p: BonusDef): string {
  return bonusGoalText(p.kind, p.kind === 'quick' ? p.turn : bonusCount(p));
}

/** fix25b (panel23c bug 9): mid-sentence, only the first letter drops ("drop a Drowned off"). */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Stars for a won battle (battles13): ★ the win, +★ per goal met (`battleGoals`). With the goals,
 * the words name what to do next time; without them (an old save), the D-032 house words.
 */
export function starWords(
  stars: 1 | 2 | 3,
  housesHit?: number,
  goals?: readonly {
    id?: string;
    text: string;
    state: string;
    turn?: number;
    kind?: BonusKind;
    n?: number;
  }[],
): string {
  if (goals && goals.length > 0) {
    if (stars === 3) return t('words.stars.three');
    const missed = goals.filter((g) => g.state !== 'met').map((g) => lowerFirst(goalText(g)));
    const n = stars === 2 ? t('words.stars.two') : t('words.stars.one');
    return missed.length > 0
      ? t('words.stars.next', { stars: n, missed: missed.join(t('words.list.joiner')) })
      : t('words.stars.plain', { stars: n });
  }
  if (stars === 3) return t('words.stars.oldThree');
  // critic5 #11: a lost star comes with one plain tip for how to keep it next time.
  const tip = t('words.stars.tip');
  if (stars === 2) return t('words.stars.oldTwo', { tip });
  const hit =
    housesHit && housesHit > 1
      ? t('words.stars.housesN', { n: housesHit })
      : t('words.stars.houses');
  return t('words.stars.oldOne', { hit, tip });
}

/** The Hint button (D-032): free and unlimited. */
export const HINT_WORDS: Readonly<{ label: string; tip: string }> = {
  label: t('words.hint.label'),
  tip: t('words.hint.tip'),
};

/** Undo and Restart turn (D-032): undo anything this turn, step by step. */
export const UNDO_WORDS: Readonly<{
  label: string;
  tip: string;
  none: string;
  restart: string;
  restartTip: string;
}> = {
  label: t('words.undo.label'),
  tip: t('words.undo.tip'),
  none: t('words.undo.none'),
  restart: t('words.undo.restart'),
  restartTip: t('words.undo.restartTip'),
};

/** Beside a boss battle's bare turn number (no turn limit): "Turn 3 · Boss" (refine3 #10). */
export const BOSS_TURN_WORDS = t('words.bossTurn');

/**
 * hearts18: one health story. The run's health (the code's glass) is the town's: each house hit
 * costs the town 1, shown with the house icon and the word "Town". Hearts are the heroes' alone
 * (the ♥ on a portrait, the coloured pips over a hero).
 */
export const TOWN_WORD = t('words.town');

/** The town's health in words: "Town 7 of 10". */
export function townWords(n: number, max: number): string {
  return t('words.townLine', { town: TOWN_WORD, n, max });
}

/** One hero's health at the end of a battle. */
export interface HeroHealth {
  id: WrightId;
  hp: number;
  max: number;
  /** Fallen, eaten or at 0: out for the rest of the battle. */
  down: boolean;
}

/** The heroes who fought this battle, with their health as it ended (roster order). */
export function heroHealth(
  b: Pick<BattleState, 'units' | 'roster'>,
  maxOf: (id: WrightId) => number = () => 3,
): HeroHealth[] {
  const ids = (b.roster ?? WRIGHT_IDS) as readonly WrightId[];
  return ids.map((id) => {
    const u = b.units.find((x) => x.id === id && x.side === 'wright');
    const max = u?.maxHp ?? maxOf(id);
    const hp = u ? Math.max(0, u.hp) : 0;
    return { id, hp, max, down: !u || hp <= 0 };
  });
}

/**
 * hearts18 (casual panel 17: "Hearts full!" after Osric was hit): the heroes' health, true.
 * "All heroes unhurt" only when it is; else each hurt hero by name: "Osric hurt (2/3)",
 * "Hesper down". Hero health comes back in full next battle, so this is a report, not a cost.
 */
export function heroHealthLine(heroes: readonly HeroHealth[]): { text: string; hurt: boolean } {
  const hurt = heroes.filter((h) => h.down || h.hp < h.max);
  if (hurt.length === 0)
    return {
      text:
        heroes.length === 1
          ? t('words.heroes.unhurt', { name: WRIGHT_NAME[heroes[0]!.id] })
          : t('words.heroes.allUnhurt'),
      hurt: false,
    };
  return {
    text: hurt
      .map((h) =>
        h.down
          ? t('words.heroes.down', { name: WRIGHT_NAME[h.id] })
          : t('words.heroes.hurt', { name: WRIGHT_NAME[h.id], hp: h.hp, max: h.max }),
      )
      .join(' · '),
    hurt: true,
  };
}

export interface ResultStat {
  label: string;
  value: string;
  tone?: 'bad';
}

export interface ResultPanel {
  title: string;
  note: string;
  stats: ResultStat[];
  /** The town repaired, or a clean win: the one good line. */
  good: string | null;
  /** hearts18: the heroes' health, by name ("All heroes unhurt", "Osric hurt (2/3)"). */
  heroes: { text: string; hurt: boolean };
  /** What happens to the run now. null when there is nothing true to say (a battle with no run). */
  foot: string | null;
  /** The primary button. */
  go: string;
  /** D-030a: the retry button's words when this loss can be played again, else null. */
  retry: string | null;
  /**
   * With a retry: the words of the button that ends the run instead (it raises `continue`), or
   * null when nothing ends the run here (the battle the tutorial teaches).
   */
  end: string | null;
}

/**
 * Everything the result panel says, from the finished battle and the run it settled into.
 *  - Houses (qa 11, hud5): a house is never knocked down, only hit, and each hit is one mark of
 *    glass. So the panel counts hits only ("Houses hit"), beside the glass they cost; a count of
 *    houses ("untouched 1 / 2" beside "hit 7") read as if the numbers disagreed.
 *  - Wrights (qa 10): a wright eaten or felled is counted as down; "Health lost" alone read 0
 *    after all three were eaten.
 *  - The run (qa 9, 16): "Saved" only when a standard run goes on; a finished run offers its end.
 */
export function resultPanel(
  outcome: 'won' | 'lost',
  reason: string,
  b: BattleState,
  run: { glass: number; glassMax: number; stage: string; mode: string } | null,
  mended: number,
  loss: { lastHits?: number; retry?: RetryOffer } = {},
): ResultPanel {
  const base = resultWords(
    outcome,
    reason,
    b.kind === 'boss' ? b.regionId : null,
    outcome === 'lost' ? nearMiss(b) : true,
  );
  // D-030b: a loss says what lost it, in one line.
  const words =
    outcome === 'lost' && loss.lastHits !== undefined
      ? { ...base, note: lossCause(reason, b, loss.lastHits) }
      : base;
  const retry = outcome === 'lost' ? (loss.retry ?? null) : null;
  const lost = b.stats.housesHit;
  // The glass as the battle left it, then the mending on its own line (polish7, critic6 P2-1):
  // "Glass left 3 / 7" beside "Houses hit 4", then "mends 1 → 4 / 7", so the numbers add up.
  const max = run ? run.glassMax : b.glassMax;
  const after = run ? run.glass : b.glass;
  const left = Math.max(0, after - mended);
  const stats: ResultStat[] = [
    // Each hit on a house costs the town 1 (D-032, refine2 #4, hearts18), so the panel counts the
    // town, as the top bar does: "Town hits 4" beside "Town left 6 / 10".
    {
      label: t('words.stats.townHits'),
      value: String(lost),
      ...(lost > 0 ? { tone: 'bad' as const } : {}),
    },
    {
      label: t('words.stats.townLeft'),
      value: t('words.stats.of', { n: left, max }),
    },
    { label: t('words.stats.beaten'), value: String(b.stats.kills) },
  ];
  const down = b.stats.wrightsDown;
  if (down > 0) {
    stats.push({
      label: t('words.stats.heroesDown'),
      value: t('words.stats.of', { n: down, max: b.roster?.length ?? WRIGHT_IDS.length }),
      tone: 'bad',
    });
  }
  // hearts18: harm to the heroes is not the town's. It is its own line, by name and true:
  // "All heroes unhurt", or "Osric hurt (2/3)" (no bare "Hero damage 3" to add up).
  const heroes = heroHealthLine(heroHealth(b));
  const good =
    mended > 0
      ? t(lost === 0 ? 'words.good.mendedClean' : 'words.good.mended', {
          town: TOWN_WORD,
          n: mended,
          after,
          max,
        })
      : outcome === 'won' && lost === 0
        ? t('words.good.clean')
        : null;
  const over = run?.stage === 'won' || run?.stage === 'lost';
  const standard = run?.mode === 'standard';
  const foot = !run
    ? null
    : over
      ? !standard
        ? null
        : run.stage === 'lost'
          ? t('words.foot.runLost')
          : t('words.foot.runWon')
      : standard && outcome === 'won'
        ? t('words.foot.saved')
        : null;
  // One word on the way out (the e2e suites and the daily card find it by name); the foot line
  // says where it leads. A lost run's way out leads to its summary, and says so (hud4).
  const go = standard && run?.stage === 'lost' ? t('words.go.seeRun') : t('words.go.continue');
  // D-032: a lost battle can be tried again, as often as you like, from its start.
  if (retry === 'tutorial')
    return {
      ...words,
      stats,
      good,
      heroes,
      foot: t('words.foot.practice'),
      go,
      retry: RETRY_LABEL,
      end: null,
    };
  if (retry)
    return {
      ...words,
      stats,
      good,
      heroes,
      foot: t('words.foot.retry'),
      go,
      retry: RETRY_LABEL,
      end: GIVE_UP_LABEL,
    };
  return { ...words, stats, good, heroes, foot, go, retry: null, end: null };
}

/** The loss panel's retry button (D-030a, D-032). */
export const RETRY_LABEL = t('words.retry');

/** The loss panel's quiet way out: the only way a run ends now (D-032). */
export const GIVE_UP_LABEL = t('words.giveUp');

/**
 * The blow that breaks a boss into its next shape (the Maelstrom into the Engine, R-11.8): the
 * readout's two parts and the banner that marks the moment. `next` is the def it becomes.
 */
/** The boss as one name: the Choir's three singers dive and rise together. */
const bossWho = (def: string): string => (def === 'singer' ? t('words.who.choir') : who(def));

/** "The Dredger dives" (bosses14): the boss sinks at half health and calls Drowned up. */
export function diveWords(def: string): { title: string; note: string } {
  return { title: t('words.dive.title', { name: cap(bossWho(def)) }), note: t('words.dive.note') };
}

/**
 * "The Dredger rises" (bosses14): its called Drowned are gone. polish14: it marks its next blow in
 * the coming Drowned turn and lands it the turn after, so the note says that, not "next turn".
 */
export function riseWords(def: string): { title: string; note: string } {
  return { title: t('words.rise.title', { name: cap(bossWho(def)) }), note: t('words.rise.note') };
}

export function phaseWords(next: string): {
  breaks: string;
  wakes: string;
  title: string;
  note: string;
} {
  const prev = Object.values(CONTENT.units).find((u) => u.nextPhase === next);
  const name = who(next);
  const a = CONTENT.units[next]?.attack;
  const note =
    a?.kind === 'strikes'
      ? t('words.phase.strikes', { n: a.count, damage: a.damage })
      : t('words.phase.newShape');
  return {
    breaks: prev ? t('words.phase.breaks', { name: who(prev.id) }) : t('words.phase.breaksIt'),
    wakes: t('words.phase.wakes', { name }),
    title: t('words.phase.title', { name: cap(name) }),
    note: prev ? t('words.phase.note', { prev: cap(who(prev.id)), note }) : note,
  };
}

/** A one-line tip for a weather card, from text.json ("Bolt a soggy crowd."). */
export function weatherTip(kind: WeatherKind): string | null {
  return CONTENT.text.weather[kind]?.tip ?? null;
}

/** The deploy help line. D-032: wrights auto-deploy, so it only says they are ready. */
export const DEPLOY_HELP = t('words.deployHelp');

/**
 * fix29b / fix30a / polish31 (panel23g-a #2: "6/15" in Records, "★ 3/6" on the cards, "9 ★ away"
 * at none): one wording everywhere, the stars still to earn, "6 ★ to unlock Dusk". That count is
 * the same whether read off the meter (pips − lit) or the record (need − got), so the reward's
 * pips, the replay card, the one-more card and Records never disagree.
 */
export function unlockWords(next: {
  got: number;
  need: number;
  name: string;
  pips?: number;
  lit?: number;
}): string {
  return t('flow.reward.unlockNext', { n: starsToGo(next), name: next.name });
}

/** polish31: the stars still to earn for an unlock (at least 1 while it is not earned). */
export function starsToGo(next: { got: number; need: number }): number {
  return Math.max(1, next.need - next.got);
}

/** feel27: the most unlock pips the reward draws; a longer stretch shows the line alone. */
export const UNLOCK_PIPS_MAX = 14;
