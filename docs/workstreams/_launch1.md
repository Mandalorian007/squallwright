# Launch wave 1 (2026-12-16) — PM brief

Source: live critic pass on v0.0.1+80c2cf3 (screens in the PM scratchpad, summarized below). Games are now public on the Stormwatch hub; Squallwright must be launch-ready for a cold phone player.

Shared rules: `_common.md`. Each lane owns its listed concern; if you must touch a shared file (hud.ts, title.ts, flow.ts), keep the edit small and local so the integrator can merge 5 lanes. Never let a test or script reach the real hub (the e2e `hub` fixture stubs it). Budget ~90 min, never over 2h.

PM decisions for this wave:
- D-030a The very first battle must not end a new player's run in 2 minutes. Losing battle 1 of a run offers "Try this battle again" (once per run); the tutorial battle never ends the run. Turn 1 of the tutorial threatens at most 1 house.
- D-030b Every loss screen states the cause in one line (e.g. "3 houses were hit on turn 2 — the End turn forecast shows this before you commit").
- D-030c Portrait camera framing is fixed for the whole player turn — selecting a wright/ability/move never re-zooms or pans; the board is never clipped.
- D-030d Version stamp stays on the title (playtest need).
- Touch players never see "Click".

| Lane | Port | Owns |
|---|---|---|
| onboard1 | 5482 | D-030a/b; region naming (Lowmere vs Reedwater — pick one in both places, design.md wins); hide "Replay the tutorial" for a player who never played |
| camera1 | 5483 | D-030c; portrait board bigger/lower (use the empty top); landscape: board never under Undo/Rewind or the ability panel |
| readable1 | 5484 | default deploy never stacks/occludes wrights; selected wright gets a name/colour tag; preview glyphs (skull, -N) anchored to the TARGET's HP badge with a ring on the target; Drowned readable on dark water (rim/outline) |
| rime1 | 5485 | Rime: dim-mark in-range lines incl. empty ones, button says why nothing is targetable ("nothing in line — walk first"); End turn skips Confirm when no wright can act; "Tap" copy on touch |
| daily1 | 5486 | Daily framing: header/banner in battle, seed distinct from run battle 1, one end message, played state on title, share-grid squares meaningful or removed; title Daily/Discord/New run buttons opaque, no 2-line wrap at 1280; confirm the tutorial sends no battle_ended to the hub (inspect payloads via ?sw=fake / __swFake); "1/3 houses untouched" label |
