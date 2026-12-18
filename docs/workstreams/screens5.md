# screens5: run screens, title and upgrade polish (polish wave 5)

Fix lane for critic4 (docs/research/critic4-polish5.md) #6, #7, #11, #12, #13, #14 and #19, and
uxa11y (docs/research/uxa11y-polish5.md) #7/#26, #8/#27, #10/#29, #16, #19, #20, #22/#23, #24,
#28 and #30. critic4 #9 (the SQUALL pill) was dropped; hud5 owns it.

## Log

### What landed

- **Upgrades without jargon (critic4 #6, uxa11y #28):** "core" is gone from every run screen.
  - Reward chip: "+1 upgrade to pick".
  - Upgrade title: "Pick an upgrade · N to pick".
  - Skip link: "Save it for later". When only the Bay is left: "Only the Bay is left, so pick one now".
  - Map: "Next: pick an upgrade".
- **Upgrade offer spread across heroes:** `offeredUpgrades` in src/rules/run.ts takes one card per
  hero first, then the rest, and sorts by id. Covered by src/rules/offer.test.ts over 40 seeds.
  The bot test now expects the best upgrade that is actually offered.
- **Upgrade screen (uxa11y #7/#26, #10/#29, #20):**
  - No disabled "CHOOSE ONE" button. The primary button ("Take X" or "Heal") appears only once a
    card is picked.
  - The Heal card is not offered when hearts are full.
  - The grid has one column per card (`--sw-cards`), so landscape is even and the picked card
    no longer jumps. Portrait uses a single column.
  - The hero label is 12 to 14 px, bold, #dfe6fb.
- **Final win (critic4 #7):** after the last battle of a standard run, the game goes straight to
  the run-won celebration after the win banner. There is no in-battle result panel, so no
  conflicting hearts sum. The daily keeps its panel.
- **Run end (critic4 #11, uxa11y #8/#27, #16, #19):**
  - The header reads "THE LOWMERE · RUN WON" or "N of N regions held". The stale "BATTLE 1 OF 1 ·
    BOSS", the pips and the core diamond are gone.
  - The beat before the stats is 900 ms (`WIN_BEAT_MS`).
  - Confetti is moved inside the run root, behind the text.
  - Each fight's stars form its own group; groups wrap evenly and are centred.
  - Totals wrap and are centred, so there is no orphan "Heroes down" on a line of its own.
  - The total is labelled "Houses hit", so it no longer contradicts "10/10".
  - Buttons are centred. "Title" is now "Back to title".
  - The Discord line is centred above the buttons, with a blurple "Link Discord" button.
- **Results screen (critic4 #12, uxa11y #30):**
  - Continue is centred and docked under the panel.
  - The header has no cryptic pips.
  - Carnival background: sun glow, clouds and a warm bottom.
  - At full hearts the heal chip reads "+N hearts healed: full again!".
- **Header glyphs (uxa11y #29):** the pips and core diamond are removed from the run strip. Only
  the hearts meter is left. It is labelled "Hearts" in landscape; in portrait the hearts and
  "10/10" stand alone.
- **Title (critic4 #13, uxa11y #22/#23/#24):**
  - Portrait: the block sits in the upper third, so the heroes on the island show under the
    buttons at 390 and 360.
  - Landscape: the column is `min(380px, 100% - 208px)`, so Hesper is in view; the Discord blurb
    wraps at 12 px.
  - "Link Discord" is a solid blurple secondary button and no longer looks disabled.
- **Map weather (critic4 #14):** the "×N" text is replaced by chips (icon and name, most common
  first and outlined in gold) and a sentence: "Mostly Rain, with some Wind and Frost." /
  "Rain every turn." (`weatherLine` in flow.ts). On short landscape screens (height 400 px or
  less) the chips and sentence are more compact, so the Bay fits at 667x375.
- **Refusal copy (critic4 #19):** "Try a glowing tile."
- **Test-guard tweak (src/game/dev.ts `textOverflows`):** elements inside `.sw-party` are skipped,
  because confetti pieces start off screen.

### How to see it

Run `pnpm dev`, then:
- open `?scene=run&seed=1` and call `__swRun.jump('chooseRegion' | 'reward' | 'upgrade' | 'won' | 'lost')`;
- add `__swRun.hurt(3)` to see the Heal card;
- open the title with `?sw=fake` to see the Discord entry.

Shots are in docs/research/shots-polish5/screens5/before and after, at 390x844, 360x780 and
844x390.

### Contracts

- `offeredUpgrades` still returns at most `UPGRADE_OFFER` ids, sorted. Which ids it returns
  changed: it now spreads across heroes.
- New testids: `run-region-weather`, and `run-quit` (button text now "Back to title").
- `run-take` is absent until a card is picked; it was disabled before.
- `run-pick-mend` is absent when hearts are full.

### hud.ts change (for the hud5 merge)

These edits are in commit 876b455, in src/ui/hud.ts, inside `createHud`:

1. A new helper at lines 2439-2447 (before the `glassRestored` hold logic):
   ```ts
   function onToRunScreen(state: GameState): boolean {
     const stage = state.run?.stage;
     return stage === 'reward' || (stage === 'won' && state.run?.mode === 'standard');
   }
   ```
2. Line 2543, in the hold check. It was:
   `if (result?.outcome === 'won' && state.run?.stage === 'reward') break;`
   It is now:
   `if (result?.outcome === 'won' && onToRunScreen(state)) break;`
3. Line 2578, in the result branch. It was a two-line `if (... state.run?.stage === 'reward')`
   followed by `showWinBanner(result.reason, b);`. It is now:
   `if (result.outcome === 'won' && onToRunScreen(state)) showWinBanner(result.reason, b);`

There is a matching edit in src/scenes/battle.ts (around line 1298), which sets `winHold`:
```ts
if (won && (s.run.stage === 'reward' || (s.run.stage === 'won' && s.run.mode === 'standard')))
  winHold = WIN_HOLD_S;
```

### Verified vs assumed

- **Verified:**
  - after shots at all 3 viewports for title, title-disc, wondisc, won, lost, reward,
    bossReward, upgrade, chooseRegion and bay;
  - `pnpm check`, including all 1037 unit tests;
  - `pnpm build`;
  - the full e2e suite after `git merge main`: 246 of 247 passed. The one failure was onboard1, a
    WebGPU scissor-rect race on resize in render code, not in this lane; it passed when rerun
    alone.
- **Assumed:**
  - The final-win flow through a real battle was checked by unit and e2e (runwire), not by
    playing it on a phone.
  - The confetti timing feel was not checked on a device.

### Open issues and requests

- hud5: keep `onToRunScreen` when merging. Otherwise the final win shows the old in-battle panel
  again.
- render (floaters.ts): `celebrate()` could take a parent element, so that screens5 does not
  need to move `body > .sw-party` after the fact.
- On the 844 title, the yellow hero is only partly visible at the right edge.
