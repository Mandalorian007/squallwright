/**
 * In-battle barks (story13): a hero says one short line (≤10 words) when something worth a word
 * happens: the first kill, a kill of two or more, a hero hurt or low, a Drowned frozen, a slam
 * into a wall or off the edge, the battle won. story17: each line is in the hero's own voice and
 * about what just happened: a later kill, three or more at once, a house saved by the move, and a
 * friend calling out a hurt hero by name ("Steady, Wren.").
 *
 * The clarity veto (wave 13): a bark is one slim line under the top bar, never over the board's
 * middle, never takes a tap (pointer-events: none), one at a time, gone after BARK_MS. Each
 * trigger is capped per battle, so barks stay rare enough to be a treat.
 *
 *   barkMoment(input, memory)  pure: which trigger and hero this dispatch earns, or null
 *   pickLine(lines, last, rng) pure: a variant, never the line said last
 *   createBarks({ doc, host }) the DOM line; `hear(...)` after each dispatch has played
 */
import { heroCss, heroMap, heroOf } from '../content/registry';
import { type BarkTrigger, loadStory, NAME_SLOT, type Story, WRIGHTS } from '../content/story';
import type { Action, GameEvent, Unit, WrightId } from '../rules/types';
import { wrightFace } from './glyphs';

/** How long a bark stays up. */
export const BARK_MS = 2200;
/** truth18: the pill's fade-out (its CSS transition); the help line waits it out. */
const BARK_FADE_MS = 240;

/** Per-battle caps: how often each trigger may speak. */
export const BARK_CAPS: Readonly<Record<BarkTrigger, number>> = {
  won: 1,
  triple: 2,
  combo: 3,
  saved: 2,
  overboard: 2,
  firstKill: 1,
  kill: 2,
  allyHurt: 2,
  lowHp: 3,
  slam: 2,
  frozen: 2,
  hurt: 2,
};

/** What one battle remembers between dispatches. */
export interface BarkMemory {
  fired: Partial<Record<BarkTrigger, number>>;
  /** Heroes who already said their low-health line. */
  low: WrightId[];
  /** Drowned beaten so far (any cause). */
  kills: number;
  /** The last line said (no line twice in a row). */
  last: string | null;
}

export const freshMemory = (): BarkMemory => ({ fired: {}, low: [], kills: 0, last: null });

export interface BarkInput {
  /** The action that was dispatched. */
  action: Action | null;
  events: readonly GameEvent[];
  /** Any unit by id, as before or after the action (dead ones included). */
  unitOf(id: string): Pick<Unit, 'def' | 'side'> | undefined;
  /** Heroes still standing after the action. */
  alive: readonly WrightId[];
  /** A standing hero's health after the action. */
  hpOf(who: WrightId): number;
  /**
   * story17: houses the end-turn forecast stopped hitting because of this action (forecast house
   * hits before minus after; 0 or left out when none).
   */
  housesSaved?: number;
}

/** What a dispatch earns: the trigger, who says it and, for `allyHurt`, who it is about. */
export interface BarkPick {
  trigger: BarkTrigger;
  who: WrightId;
  about?: WrightId;
}

const isWright = (d: string | undefined): d is WrightId =>
  d !== undefined && (WRIGHTS as readonly string[]).includes(d);

/**
 * The trigger and speaker this dispatch earns, or null. Priority: won, three or more kills, two,
 * a house saved, a Gust fall into a chasm (fix29b), the first kill, low health, slam, frozen, a later kill, hurt (the hero, or a
 * friend calling out to them). Counts the trigger in `mem` when it returns one; `mem.kills`
 * always.
 */
export function barkMoment(
  input: BarkInput,
  mem: BarkMemory,
  rng: () => number = Math.random,
): BarkPick | null {
  const { action, events, alive } = input;
  let kills = 0;
  let won = false;
  let slam = false;
  // fix29b (panel23e-a: Osric's "One overboard" after a shatter and a rim slam): only a real fall
  // (into a chasm) says overboard.
  let fell = false;
  let frozen = false;
  let hurt: WrightId | null = null;
  for (const e of events) {
    if (e.type === 'death' && e.side === 'drowned') kills++;
    else if (e.type === 'battleWon') won = true;
    else if (e.type === 'bump' || e.type === 'fall' || e.type === 'pushEdge') {
      if (input.unitOf(e.unit)?.side === 'drowned') {
        slam = true;
        if (e.type === 'fall') fell = true;
      }
    } else if (e.type === 'freeze') {
      if (input.unitOf(e.unit)?.side === 'drowned') frozen = true;
    } else if (e.type === 'damage' && e.amount > 0) {
      const d = input.unitOf(e.unit)?.def;
      if (isWright(d) && e.hpAfter > 0) hurt = d;
    }
  }
  const before = mem.kills;
  mem.kills += kills;
  if (alive.length === 0) return null;

  const any = () => alive[Math.floor(rng() * alive.length) % alive.length]!;
  const speaker = (d: string | undefined) => (isWright(d) && alive.includes(d) ? d : null);
  const caster = action?.type === 'ability' ? input.unitOf(action.unit)?.def : undefined;
  const castBy = speaker(caster);
  const can = (t: BarkTrigger) => (mem.fired[t] ?? 0) < BARK_CAPS[t];
  const pick = (t: BarkTrigger, who: WrightId | null, about?: WrightId): BarkPick | null => {
    if (!who || !can(t)) return null;
    mem.fired[t] = (mem.fired[t] ?? 0) + 1;
    return about ? { trigger: t, who, about } : { trigger: t, who };
  };

  if (won) return pick('won', any());
  if (kills >= 3) {
    const r = pick('triple', castBy ?? any());
    if (r) return r;
  }
  if (kills >= 2) {
    const r = pick('combo', castBy ?? any());
    if (r) return r;
  }
  if ((input.housesSaved ?? 0) > 0 && castBy) {
    const r = pick('saved', castBy);
    if (r) return r;
  }
  const slammer = heroOf('gust');
  if (fell && slammer && caster === slammer) {
    const r = pick('overboard', speaker(slammer));
    if (r) return r;
  }
  if (kills >= 1 && before === 0) {
    const r = pick('firstKill', castBy ?? any());
    if (r) return r;
  }
  if (can('lowHp')) {
    for (const w of alive) {
      const hp = input.hpOf(w);
      if (hp > 0 && hp <= 1 && !mem.low.includes(w)) {
        mem.low.push(w);
        return pick('lowHp', w);
      }
    }
  }
  if (slam && slammer && caster === slammer) {
    const r = pick('slam', speaker(slammer));
    if (r) return r;
  }
  const freezer = heroOf('rime');
  if (frozen && freezer) {
    const r = pick('frozen', speaker(freezer));
    if (r) return r;
  }
  if (kills >= 1 && castBy) {
    const r = pick('kill', castBy);
    if (r) return r;
  }
  if (hurt) {
    // Half the time (or once the hero has said their own piece) a friend calls out to them.
    const friends = alive.filter((w) => w !== hurt);
    const self = speaker(hurt);
    if (friends.length && (!self || !can('hurt') || rng() >= 0.5)) {
      const r = pick(
        'allyHurt',
        friends[Math.floor(rng() * friends.length) % friends.length]!,
        hurt,
      );
      if (r) return r;
    }
    return pick('hurt', self);
  }
  return null;
}

/** One of `lines`, never `last` when there is another to say. */
export function pickLine(
  lines: readonly string[],
  last: string | null,
  rng: () => number = Math.random,
): string {
  const pool = lines.length > 1 ? lines.filter((l) => l !== last) : lines;
  return pool[Math.floor(rng() * pool.length) % pool.length]!;
}

/**
 * The line for a moment (remembered as the last said), or null when the hero has none. `about`
 * fills the `{name}` slot (allyHurt).
 */
export function barkLine(
  story: Story,
  trigger: BarkTrigger,
  who: WrightId,
  mem: BarkMemory,
  rng: () => number = Math.random,
  about?: WrightId,
): string | null {
  const lines = story.barks[trigger]?.[who];
  if (!lines?.length) return null;
  const line = pickLine(lines, mem.last, rng);
  mem.last = line;
  return about ? line.split(NAME_SLOT).join(HERO_NAME[about]) : line;
}

// ---- the line on screen ------------------------------------------------------------------

export const HERO_NAME: Readonly<Record<WrightId, string>> = heroMap((h) => h.name);

const CSS = `
.sw-bark { position: fixed; left: 50%; top: var(--sw-bark-top, 66px); z-index: 30;
  transform: translate(-50%, -4px); width: max-content; max-width: min(92vw, 360px); box-sizing: border-box;
  display: flex; align-items: center; gap: 8px; padding: 3px 12px 3px 3px; border-radius: 20px;
  background: var(--sc-glass-solid, rgba(16, 28, 32, 0.92)); border: 2px solid var(--sc-line, #060f12);
  /* polish14: the glass is 97 % opaque, and the help line under the pill read faintly through
     it. A solid colour under the gradient makes the pill opaque. */
  background-color: #0f1b1f;
  box-shadow: 0 3px 0 rgba(2, 8, 10, 0.5); color: var(--sc-text, #f3ecdc);
  font-family: var(--sw-font-body, system-ui, sans-serif); font-size: 15px; line-height: 1.2;
  font-weight: 600; white-space: nowrap; pointer-events: none; opacity: 0; visibility: hidden;
  transition: opacity 220ms ease, transform 220ms ease, visibility 0s linear 220ms; }
.sw-bark[data-on] { opacity: 1; visibility: visible; transform: translate(-50%, 0);
  transition: opacity 220ms ease, transform 220ms ease; }
/* gate36: a hero's line (the win's "Well held") drew over the replay card. Barks speak to the
   board; while a panel is open in their layer they step aside. */
.tc-layer:has(> .tc-panel-host) .sw-bark[data-on] { opacity: 0; visibility: hidden; }
.sw-bark__face { flex: none; width: 28px; height: 28px; border-radius: 50%; background: var(--sc-hero);
  border: 2px solid var(--sc-line, #060f12); overflow: hidden; }
.sw-bark__face svg { display: block; width: 100%; height: 100%; }
.sw-bark__name { flex: none; font-family: var(--sw-font-display, inherit); font-weight: 900; color: var(--sc-hero); }
/* fix30a (panel23f-b #2: at Larger text "Down the hole. Mind your …" was cut): the line wraps to a
   second line in the pill rather than lose its end; the name stays on one. */
.sw-bark__line { min-width: 0; white-space: normal; overflow-wrap: anywhere; display: -webkit-box;
  -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
${heroCss('.sw-bark[data-who="$"]', '--sc-hero: var(--sc-$, $ui);')}
@media (prefers-reduced-motion: reduce) { .sw-bark, .sw-bark[data-on] { transform: translate(-50%, 0); } }
/* polish14: the pill sits on the help line; its words would peek out at both ends, so they step
   aside (the line's box stays, nothing moves) until the bark is gone. */
/* fix25a (panel23c bug 3): every part of the line steps aside, not only its body: the lead and
   the calm turn's bonus words peeked out past the pill's end. Every orientation. */
html[data-sw-bark] .sw-read .sw-read__line > * { visibility: hidden; }
`;

function ensureCss(doc: Document): void {
  if (doc.getElementById('sw-bark-css')) return;
  const s = doc.createElement('style');
  s.id = 'sw-bark-css';
  s.textContent = CSS;
  doc.head.append(s);
}

export interface Barks {
  /** After a dispatch has played: maybe say a line. */
  hear(input: BarkInput): void;
  /** Say this now (tests, shots). */
  say(who: WrightId, text: string): void;
  /** The line showing now, or null. */
  readonly showing: string | null;
  dispose(): void;
}

export function createBarks(opts: {
  doc: Document;
  host: HTMLElement;
  story?: Story;
  rng?: () => number;
}): Barks {
  const { doc, host } = opts;
  const story = opts.story ?? loadStory();
  const rng = opts.rng ?? Math.random;
  ensureCss(doc);
  const el = doc.createElement('div');
  el.className = 'sw-bark';
  el.dataset.testid = 'bark';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  host.append(el);
  const mem = freshMemory();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let back: ReturnType<typeof setTimeout> | null = null;
  let showing: string | null = null;

  /** Under the top bar, whatever the layout: the lowest HUD card that starts at the top. */
  const place = () => {
    let bottom = 56;
    for (const h of doc.querySelectorAll<HTMLElement>('.sw-hud')) {
      const r = h.getBoundingClientRect();
      if (r.height > 0 && r.top < 24 && r.bottom < 140) bottom = Math.max(bottom, r.bottom);
    }
    // integrate16: a banner on the help line (the win's "Shore clear") would sit under the pill,
    // its title cut in half; the pill steps down under it instead.
    for (const b of doc.querySelectorAll<HTMLElement>('.sw-banner[data-on]')) {
      const r = b.getBoundingClientRect();
      if (r.height > 0 && r.top < 160) bottom = Math.max(bottom, r.bottom);
    }
    el.style.setProperty('--sw-bark-top', `${Math.round(bottom + 8)}px`);
  };

  /** Whether the pill (laid out, even while fading in) overlaps the help line's box. */
  const overHelp = () => {
    const p = el.getBoundingClientRect();
    const reads = doc.querySelectorAll<HTMLElement>('.sw-read');
    // No layout (tests without one): keep the old rule, the line steps aside.
    if (p.width === 0 || reads.length === 0) return true;
    for (const r of reads) {
      const b = r.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      if (p.left < b.right && p.right > b.left && p.top < b.bottom && p.bottom > b.top) return true;
    }
    return false;
  };

  const say = (who: WrightId, text: string) => {
    place();
    const face = doc.createElement('span');
    face.className = 'sw-bark__face';
    face.append(wrightFace(who));
    const name = doc.createElement('span');
    name.className = 'sw-bark__name';
    name.textContent = HERO_NAME[who];
    const line = doc.createElement('span');
    line.className = 'sw-bark__line';
    line.textContent = text;
    el.replaceChildren(face, name, line);
    el.dataset.who = who;
    el.dataset.on = '';
    // flow23 (panel23 #10): only a help line the pill sits on steps aside. In landscape the pill
    // hangs under the top bar, clear of the help line (top left), which went blank for nothing.
    if (overHelp()) doc.documentElement.dataset.swBark = '';
    else delete doc.documentElement.dataset.swBark;
    showing = text;
    if (timer) clearTimeout(timer);
    if (back) clearTimeout(back);
    back = null;
    timer = setTimeout(() => {
      delete el.dataset.on;
      showing = null;
      timer = null;
      // truth18 (visual 14-confirm: the help line came back under the fading pill, two lines of
      // words on one): the help line's words return once the pill's 220 ms fade has finished.
      back = setTimeout(() => {
        delete doc.documentElement.dataset.swBark;
        back = null;
      }, BARK_FADE_MS);
    }, BARK_MS);
  };

  return {
    hear(input) {
      const m = barkMoment(input, mem, rng);
      if (!m) return;
      const text = barkLine(story, m.trigger, m.who, mem, rng, m.about);
      if (text) say(m.who, text);
    },
    say,
    get showing() {
      return showing;
    },
    dispose() {
      if (timer) clearTimeout(timer);
      if (back) clearTimeout(back);
      delete doc.documentElement.dataset.swBark;
      el.remove();
    },
  };
}
