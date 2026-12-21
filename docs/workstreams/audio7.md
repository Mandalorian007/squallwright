# audio7 — combat audio (wave 7 "Stormlit")

Brief: docs/workstreams/_vibe7.md; spec docs/research/feel7-combat.md §2(d) (D1–D6), plus C1 deaths,
the boss hit and the first-tap AudioContext hitch (docs/workstreams/harden5.md).

## What changed

| Item | Where | What |
|---|---|---|
| D1 thump on the hit-stop | `src/audio/blows.ts`, hook in `src/render/playback.ts` `fire()` | impact7's land frame now calls `blow(kind, dmg, kill, boss, hero, chained)` (positional, no allocation). The layer (`index.ts` `onBlow`) plays `impact.thump` at gain 0.5 / 0.7 / 0.9 for 1 / 2 / 3+ damage (+0.1 on a kill), ×0.8 when chained, a little brighter (rate 1.08) for a hero's blow. Boss: `boss.hit` + a low thump. Shatter: thump rate 1.15. House: thump 0.7. Bump: `bump.thud` + a soft thump (the thud moved from the event planner to the contact frame). Freeze (mode-1, colour `rime`, 0 damage): `ice.grow`. Boss death: `boss.fall`. |
| D2 Rime's own voice | `bank.ts` `rime.cast`, `ice.grow`; `cues.ts` cast | Rime no longer borrows `undo.whoosh`. |
| D3 Gust | `gust.inhale` at the cast, `gust.blast` at `CAST_LEAD.gust` (0.15 s) | A bump that kills adds an octave-down `bump.thud` (rate 0.5) at `BUMP_CONTACT`. |
| D4 music duck on the wind-up | `cues.ts` `WINDUP_DUCK` + `duckShape`; `index.ts` `duck(amount, shape)` | −6 dB (0.72 × `DUCK_DEPTH` 0.7 → gain 0.5), attack over the anticipation (0.18 s), hold 0.25 s, release 0.4 s. Big events keep their own duck. |
| D5 mix | `cues.ts` `capVoices`, `priority`, `VOICE_CAP` 6 | One planned group sends ≤ 6 sfx, by priority kill > damage > crack > thunder > ambience (a walk's steps count as one voice; order kept). Equal hits in a chain step +1 semitone / −1.5 dB each (up to 5); equal blows within 0.3 s do the same on the blow bus (cap 6 steps). Limiter untouched. |
| D6 telegraph growl | `drowned.growl` (80 ms) | Plays at the attack, pitched by size (`voiceRate`), then the attack sound at `ATTACK_LEAD` (0 today; 0.14 when death7's C2 rear lands). |
| C1 deaths | `death.drowned` (sunk, pitched by size), `death.shatter` (after `ice.shatter`), `death.blown` (after `fall.chasm`), `boss.fall` | The cue planner tracks shattered/fell units within the group. |
| Hit timing | `cues.ts` | The per-Drowned hit voice waits `STRIKE_LAND` (0.06 s) for an unchained lightning stroke and `BUMP_CONTACT` (0.1 s) for a bump, so it lands with impact7's frame. |
| First-tap hitch | `src/audio/prewarm.ts`, called in `main.ts` right after `createGame` | `engine.unlock()` runs at boot, behind the loading shell, before the loop starts: the context is created (suspended) and the buses + reverb built then. The engine's gesture listener stays armed; the first tap only resumes. Respects `lazyContext`/mute (the engine's own early return); mute/volume stay on the master bus. |

## Cue designs (offline renders)

Rendered with the engine's `renderSound` in Chromium (OfflineAudioContext), written to WAV and
measured in Python (peak, RMS, time to 90 % peak, audible tail at −40 dB, Goertzel spectrum of
the first 200 ms). No sample reaches 0 dBFS; DC offsets ≤ 0.019.

| Cue | Design | Peak | t90 | Tail | Dominant / centroid | < 150 Hz |
|---|---|---|---|---|---|---|
| `impact.thump` | sine 60→40 Hz 70 ms + octave 120→80 Hz (heard on phone speakers) + 8 ms click bp 2.8 kHz + brown lp 320 | −3.1 dBFS | 2 ms | 0.03 s | 47 / 54 Hz | 100 % |
| `boss.hit` | sine 45→28 Hz, body 110→62 Hz, FM bell at 38 Hz (ratio 1.41, a struck hull), brown lp 380→120, click | −1.9 | 2 ms | 0.36 s | 179 / 118 Hz | 55 % |
| `bump.thud` (existing) | — | −1.4 | 2 ms | 0.12 s | 73 / 74 Hz | 100 % |
| `rime.cast` | two glassy tones swelling up a whole step (0.12 s rise), bp-swept air 5.2→8 kHz, a bell ping at 0.13 s | −3.1 | 116 ms | 0.22 s | 1665 / 1753 Hz | 0 % |
| `ice.grow` | crackle 520/s hp 3.2 kHz swelling, white bp 6.4 kHz, sine 3136→3520 Hz | −3.7 | 11 ms | 0.07 s | 3253 / 4364 Hz | 1 % |
| `gust.inhale` | pink bp 400→1800 Hz swelling 0.14 s (a breath in), brown lp 240, white bp 3.4 kHz | −4.4 | 118 ms | 0.14 s | 179 / 331 Hz | 52 % |
| `gust.blast` | pink hit bp 1600→300 Hz, brown lp 220, white hp 2.6 kHz, sine 90→45 Hz | −1.9 | 3 ms | 0.15 s | 73 / 158 Hz | 87 % |
| `drowned.growl` | sawtooth 70→58 Hz bp 480 q 2.5, 32 Hz tremolo (a gurgle), brown lp 600; 80 ms | −5.2 | 15 ms | 0.05 s | — / 134 Hz | 77 % |
| `death.drowned` (existing) | — | −1.9 | 18 ms | 0.46 s | 179 / 178 Hz | 3 % |
| `death.shatter` | four staggered glass partials stepping down + fine crackle hp 4.2 kHz | −5.1 | 2 ms | 0.38 s | 2082 / 2706 Hz | 19 % |
| `death.blown` | pink bp 2000→600 Hz falling + sine 520→260 Hz (a whistle away) | −4.4 | 31 ms | 0.19 s | 437 / 567 Hz | 1 % |
| `boss.fall` | sine 52→24 Hz over 1.2 s + 104→48, FM bell 33 Hz, pink bp 900→160 with a 7 Hz rumble, brown lp 260 | −1.4 | 14 ms | 1.00 s | 47 / 53 Hz | 99 % |

The thump and the per-Drowned hit voice split the spectrum: thump < 150 Hz (weight), `hit.drowned`
143 Hz body + click (identity). Rime and ice live above 1.5 kHz, apart from the low hits.

## Headroom

`blows.test.ts` sums `gain × normalize` over every layer one blow plays (worst case: every layer
peaking together) and requires < 1.0 for every kind × {1 dmg, 3 dmg kill, boss kill, hero}; the
boss hit's thump and the bump's thump were trimmed to pass (boss 0.75 + 0.35·thump, bump 0.8 + 0.25).
Planned groups are capped at 6 voices and equal hits fall 1.5 dB each; the master limiter
(`master.ts`) stays as it was.

## First tap: before / after

`scripts/repro/first-tap.mjs` (headed Chromium, `--autoplay-policy=user-gesture-required`, a fresh
browser per run because the first AudioContext in a browser is the expensive one, 390×844 touch):
longest frame within 800 ms of a tap on the title, the AudioContext constructor's own time, and
the longest frame after ready.

| | First-tap frame (median, 5 runs) | Range | `new AudioContext()` | Longest frame after ready | Load to ready |
|---|---|---|---|---|---|
| Before | **248 ms** | 216–482 | 216–464 ms, in the tap | 51 ms | 650 ms |
| After | **19 ms** | 19–48 | 122–384 ms, at boot | 33 ms | 919 ms |

The cost moves into the boot (behind the HTML loading shell, before the first frame). A first try
in idle time after boot (`requestIdleCallback`) took the tap to 19 ms too but left a ~350 ms
frozen frame on the title, so it was dropped. After the first tap the context is running (checked; in Playwright's
Chromium it was already running before the tap, so the suspended→resume path was not exercised
there; the engine's armed gesture listener covers it on Safari and real Chrome). Note: Vite's watcher in this worktree served stale modules until restarted, so every
measurement was taken on a fresh dev server.

## Tests

- `src/audio/blows.test.ts` (new): thump gains by damage; boss/death/freeze/bump plays; every
  blow sound is in the bank on `sfx`; worst-case peak < 1.0; step rate/gain per step; bind/unbind.
- `src/audio/cues.test.ts`: `bump` joins the silent set (its thud is the blow's); new
  "combat feel" block: rime.cast, gust inhale→blast at 0.15 s, bump-kill slam, wind-up duck
  shape for all four casts, lightning hit at `STRIKE_LAND` vs chained, ±1 semitone / −1.5 dB
  stepping, voice cap 6 with kills kept and thunder dropped, deaths by cause and size, growl→claw.

## Gate

- `pnpm check`: lint, types, boundaries clean; tests 1102/1102 on one run, 1101/1102 on another:
  `src/game/controller/assist.rough5.test.ts` (a time-budgeted hint search; flaky, passes 2 of 3
  alone, not audio).
- `pnpm build`: ok.
- e2e `tests/e2e/music.spec.ts` + `tests/e2e/battle.spec.ts` via the e2e lock: 25 passed (1.8 m).

## Gaps

- vfx7's cast anticipation and death7's C2 rear were not on main: audio uses the spec's timings
  (bolt hold 0.18 s, gust blast at 0.15 s, rime 0.16 s) and `ATTACK_LEAD` is 0. Set
  `ATTACK_LEAD = 0.14` in `cues.ts` when the rear lands so the claw meets the strike.
- Music is ducked, not cut, on a boss's death; `boss.fall` carries it.
- No ear has heard any of this: designs are verified numerically only.
