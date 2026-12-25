/**
 * sync10 (critic9 P1 "damage pops before the hit"): every blow has one contact time, and the
 * number pops at it, not at the cast. Each ability is driven by real rules events (the
 * situation fixtures), split into beats as the game plays them; the pop's board time must be at
 * or after the fx layer's contact for that blow (the stroke grown, the lance arrived, the brace
 * given, the wall met, the lunge or glob landed), and within ~60 ms of it.
 */
import { describe, expect, it } from 'vitest';
import { beats } from '../fx/beats';
import {
  BOLT_GROW,
  BUMP_CONTACT,
  HURL_CONTACT,
  LANCE_HEAD,
  LANCE_LIFE,
  LOB_FLIGHT,
} from '../fx/contact';
import { hurlSteps, isHurl, pushStep, shoveLean } from '../fx/durations';
import { runLine } from '../rules/test/scenario';
import type { GameEvent, GameState } from '../rules/types';
import type { Floaters } from './floaters';
import { BoardModel } from './model';
import { ATTACK_LEAD, Playback } from './playback';

/** The pop may trail its contact by up to this much (a frame and change), s. */
const SLACK = 0.06;

type Hit = Extract<GameEvent, { type: 'damage' } | { type: 'houseHit' }>;

/**
 * When the fx layer shows this blow land, s into its beat — from the fx constants, as fx/index
 * schedules them (bolts' grow, the lance's head, the brace, a bump after its slide, the lunge,
 * the glob's flight).
 */
function fxContact(e: Hit, beat: readonly GameEvent[]): number {
  const cause = e.type === 'damage' ? e.source : e.cause;
  const before = beat.slice(0, beat.indexOf(e));
  const slides = (unit: string) => {
    let t = 0;
    let first = true;
    for (const x of beat)
      if (x.type === 'push' && x.unit === unit) {
        t += pushStep(x.cause, first, hurlSteps(beat, unit));
        first = false;
      }
    return t;
  };
  // fx11: a beat of kit11's Gust (a hurl): its slam lurch is `HURL_SLAM_DUR`, half to contact.
  const hurlBeat = beat.some(
    (x) => (x.type === 'push' && isHurl(x.cause)) || (x.type === 'damage' && x.source === 'gust'),
  );
  switch (cause) {
    case 'bolt':
    case 'squall':
    case 'engine':
      if (before.some((x) => x.type === 'chain')) return 0; // a link: its arc is drawn whole
      return before.some((x) => x.type === 'strike') ? BOLT_GROW : 0;
    case 'rime':
      return LANCE_LIFE * LANCE_HEAD;
    case 'gust':
    case 'draft': {
      if (e.type !== 'damage') return 0;
      const push = beat.find((x) => x.type === 'push' && x.unit === e.unit);
      if (push && push.type === 'push') return shoveLean(push.cause, true);
      return hurlBeat ? HURL_CONTACT : BUMP_CONTACT; // nowhere to go: it slams where it stands
    }
    case 'bump': {
      const bump = beat.find(
        (x) =>
          x.type === 'bump' &&
          ((x.at.x === e.at.x && x.at.y === e.at.y) ||
            (x.into.at.x === e.at.x && x.into.at.y === e.at.y)),
      );
      if (!bump || bump.type !== 'bump') return BUMP_CONTACT;
      // fx11: a hurl's slam lands faster (its lurch is `HURL_SLAM_DUR`, half of it to contact).
      return slides(bump.unit) + (hurlBeat ? HURL_CONTACT : BUMP_CONTACT);
    }
    case 'attack': {
      const a = beat.find((x) => x.type === 'attack');
      if (a?.type !== 'attack') return 0;
      return a.intent.kind === 'melee' ? ATTACK_LEAD : a.intent.kind === 'lob' ? LOB_FLIGHT : 0;
    }
    default:
      return 0;
  }
}

interface Pop {
  word: string;
  t: number;
}

/** Play a situation line beat by beat; the damage numbers that popped in each, by board time. */
function playLine(si: number, li: number) {
  const { start, events } = runLine(si, li);
  const m = new BoardModel();
  m.sync(start.battle);
  const pb = new Playback(m);
  let pops: Pop[] = [];
  pb.juice = {
    pop: (_kind: string, word: string) => pops.push({ word, t: pb.popTime }),
    ribbon: () => {},
  } as unknown as Floaters;
  const state = { battle: start.battle } as GameState;
  const out: { beat: GameEvent[]; t0: number; pops: Pop[] }[] = [];
  for (const beat of beats(events)) {
    pops = [];
    const t0 = pb.time;
    pb.play(beat, state);
    for (let t = 0; t < 4 && pb.busy; t += 1 / 60) {
      pb.impact.frame();
      pb.update(1 / 60);
    }
    out.push({ beat, t0, pops });
  }
  return out;
}

const NUMBER = /^[-+]\d/;

/** Every blow in the line pops its number at its contact (and never before). */
function expectOnContact(si: number, li: number, want: Hit['type'][] = ['damage']) {
  const played = playLine(si, li);
  let checked = 0;
  for (const { beat, t0, pops } of played) {
    const hits = beat.filter(
      (e): e is Hit =>
        (want as string[]).includes(e.type) &&
        (e.type === 'houseHit' || (e.type === 'damage' && e.amount > 0)), // grounded: no number
    );
    if (hits.length === 0) continue;
    const contacts = hits.map((e) => fxContact(e, beat)).sort((a, b) => a - b);
    const nums = pops.filter((p) => NUMBER.test(p.word)).map((p) => p.t - t0);
    expect(nums.length, `beat ${beat.map((e) => e.type).join(',')}`).toBeGreaterThan(0);
    for (const t of nums) {
      // Some blow of the beat landed at most SLACK before this number, and none after it.
      const fit = contacts.some((c) => t >= c - 1e-6 && t <= c + SLACK);
      expect(fit, `pop at ${t.toFixed(3)} s vs contacts ${contacts.join(', ')}`).toBe(true);
      checked++;
    }
    // The first number waits for the first contact.
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(contacts[0]! - 1e-6);
  }
  expect(checked).toBeGreaterThan(0);
  return played;
}

describe('sync10: the number pops at the blow, not the cast', () => {
  it('Bolt: as the stroke reaches the target', () => {
    const played = expectOnContact(0, 0);
    // The cast's beat (the wind-up) pops no number of its own.
    const cast = played.find((p) => p.beat.every((e) => e.type === 'cast'));
    expect(cast?.pops.filter((p) => NUMBER.test(p.word)) ?? []).toEqual([]);
    const hit = played.find((p) => p.beat.some((e) => e.type === 'strike'))!;
    expect(hit.pops[0]!.t - hit.t0).toBeGreaterThanOrEqual(BOLT_GROW - 1e-6);
    expectOnContact(7, 0);
  });

  it('chains: each link pops on its own arc', () => {
    expectOnContact(1, 0);
    expectOnContact(5, 0);
  });

  it('Gust and Draft: as the wind shoves (the brace gives), not ~0.7 s before the push', () => {
    expectOnContact(2, 1);
    expectOnContact(4, 1);
    expectOnContact(6, 2);
  });

  it('Gust into a wall: the bump numbers at the wall', () => {
    expectOnContact(6, 1, ['damage', 'houseHit']);
  });

  it('Rime: as the lance arrives', () => {
    expectOnContact(6, 0);
    expectOnContact(2, 2);
  });

  it('a Drowned attack: the house -1 on the strike after the wind-up (melee and lob)', () => {
    expectOnContact(0, 1, ['houseHit']);
    expectOnContact(5, 0, ['houseHit']);
  });
});
