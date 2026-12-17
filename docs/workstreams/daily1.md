# daily1 (launch wave 1): Daily Squall framing and title buttons

Brief: `_launch1.md` row daily1, port 5486. Rules: `_common.md`.

## Log

### 2026-12-16

**What landed**
- `src/scenes/battle.ts`
  - In the battle, the Almanac card's label reads "Daily Squall #N · Almanac". On phone landscape, where the card is about 80 px wide, it reads "Daily #N". The tag is lamp gold and is added by `tagDaily`. A stand-in HUD without the card is left alone.
  - The result card has one closing line. The separate `sw-daily__note` is gone.
  - In landscape, the result grid makes room for the legend, and the stat labels stay on one line.
  - New export: `dailyPlayed(date)`.
- `src/game/daily/setup.ts`
  - The daily map pool skips `DAILY_SKIPS_REGION = 'reedwater'`, which is where a run's battle 1 and the tutorial are drawn. That leaves 10 maps across Gale Cliffs and Rime Fens.
  - If a trimmed content pack would leave the pool empty, it falls back to every region.
  - The cycle shuffle key is bumped from `v1` to `v2`.
  - `dailySeed` (rules/rng.ts) is untouched, so loadout and weather draws keep their meaning. The map for every past and future date changes once. Dates and squall numbers are unchanged.
- `src/game/daily/share.ts`
  - The share text keeps one row of squares, the turns. The glass row is dropped: on a lost day it was the all-black row, and the glass left is already a number on the line above.
  - New `SHARE_LEGEND`. `glassRow` stays exported.
- `src/game/daily/card.ts`
  - The legend sits under the share text, and each entry stays on one line.
  - `streakLine(w, st, attempts, done?)`: with `done` it ends on `text.daily.done`.
  - New card option `done?: boolean`.
  - Stat labels are `nowrap`.
- `src/content/data/text.json` (`text.daily`)
  - `labels.houses` changes from "Houses untouched" to "Houses safe".
  - The streak lines no longer say "Come back tomorrow".
  - `done` now reads "Replay as often as you like: your best try counts. A new squall blows in at midnight UTC."
  - The tries line reads "Showing your best of N tries."
- `src/scenes/title.ts`
  - Quiet buttons (New run, Daily) have an opaque deep-sea fill. Inside the title, the Discord entry has one too, through a title-scoped `.sw-title .sw-disc-entry` rule; `stormwatch/ui.ts` is untouched.
  - The paired row stays on one line: `nowrap`, a slightly smaller face, and 440 px actions at ≥700 px wide.
  - New options `dailyPlayed`, `dailyPlayedLabel`. When today's squall is played, the button reads "✓ Replay Daily #N", dimmer, with a dashed border, `data-played="true"` and an aria-label that explains it.
- `src/main.ts`: passes `dailyPlayed(today)` and the played label.
- Tests: `daily.test.ts`, `card.test.ts`, `e2e/daily-play.spec.ts`, `e2e/daily.spec.ts`.

**How to see it**: `/?sw=fake&bot=1`. Use Daily Squall #N to see the tag, then the result card. Continue goes back to the title, which shows "✓ Replay Daily #N". For the paired row, start a run without `bot`, then open the title.

**Contracts**
- `export const DAILY_SKIPS_REGION = 'reedwater'` (game/daily)
- `export const SHARE_LEGEND: string` (game/daily)
- `export function dailyPlayed(date: string): boolean` (scenes/battle.ts)
- `streakLine(w: DailyText, st: Streaks | null | undefined, attempts = 1, done = false): string`
- `DailyCardOptions.done?: boolean`
- `TitleOptions.dailyPlayed?: boolean`, `TitleOptions.dailyPlayedLabel?: string | null`

**Hub payloads, checked on the dev server with `?sw=fake` and `window.__swFake.events()`**
- **New run, first-timer Start** (goes into the tutorial's battle): `squallwright.run_begun {}`.
- **Tutorial battle played to a loss** (driven through `__sw.battle.dispatch`, End turn each turn): no `battle_ended` was sent, which is correct.
  - It did send `squallwright.run_ended {won:false, regions_cleared:0, battles_won:0, glass_left:0, duration_ms:3447, play_seconds:0, cores:0}`, because losing that battle currently ends the run.
  - That matches the contract as written: a run lost with an empty glass.
  - Once onboard1's D-030a lands ("the tutorial battle never ends the run"), this event won't fire, since the run won't end. Nothing to fix here.
- **Daily (bot)**: `squallwright.battle_ended {won:true, turns:2, houses_lost:1, glass_left:6, kills:3, wrights_down:0, play_seconds:5, region:"rime-fens", daily:true, daily_date:"2026-12-17"}`.
  - The keys match the contract exactly.
  - `region` is a known id. There is no `boss`, since the daily never uses a boss map.
  - `daily_date` is the UTC date: the browser was past midnight UTC.
  - No other events were sent.

**Verified**: unit tests (`pnpm check`). Screenshots at 1280×720, 667×375 and 390×844 of the title (fresh, saved run, played), the daily battle and the result card, in `docs/design/screens/local/daily1/`. The focused e2e results are in the reply.

**Assumed**: Gale Cliffs and Rime Fens maps are fair as a daily for a cold player. The bot clears them, but they are harder than Reedwater.

**Proposed decisions**
- PD-daily1a: the Daily never falls in the first region.
- PD-daily1b: the share text has one row of squares (turns), with a legend on the card only.

**Open issues**
- The in-battle tag is small text on the Almanac label. It is clear once you look, but it is not a banner.
- A bigger opening moment would need a HUD hook in `hud.ts`, which is shared. One option is a "Daily Squall #N: one storm a day, the same for everyone" turn-1 banner.

**Requests**: none.
