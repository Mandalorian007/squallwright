# board3

## Brief

You are the board3 lane of Stormwright, a phone-first iso weather-tactics game on the Thunderclap WebGPU engine. You continue board2's render work.
- Worktree: <repo>/.claude/worktrees/board3, branch ws/board3, fresh off main at e438ecb.
- Follow docs/workstreams/_common.md. Dev port: 5435.
- Read docs/workstreams/board2.md (the full Log), docs/workstreams/critic.md, docs/workstreams/a11y.md and docs/design.md (palette, the three-lights law, silhouettes).

Save this brief as the top of a new docs/workstreams/board3.md, with your Log below it.

Goals:
1. **Units hidden behind houses and wrights (critic P1-6).** A unit, intent or threatened tile behind a house or a taller model must stay readable. Add an occlusion treatment, such as a silhouette outline through occluders or a fade of the occluder when something important is behind it. Keep it within the three lights, and keep picking correct.
2. **Portrait empty sky (critic).** At 390×844 the top third is empty sky. Use the space well: frame the board better, or add a quiet horizon or coast backdrop consistent with the title diorama in src/scenes/title-art. Never add clutter that competes with the HUD.
3. **Units dev scene.** src/scenes/dev/units.ts doesn't show the `engine` model; add it. You own that file for this change.
4. **Boss readiness.** A bosses lane is building three new bosses: the Dredger (digs channels that turn tiles into water), the Anchor (huge and immovable, drags along a line) and the Choir (linked Tidecallers). They may add new intent or event kinds. Read the rules side only if it's on main. Otherwise make sure the overlay and intent code paths are data-driven enough that a new intent kind is a small, local addition. Note in your Log where it plugs in.
5. **Perf.** Keep the battle at or under 25 KB per frame or lower it. Note the remaining allocation sites in src/render.

Owns: src/render/** and src/scenes/dev/units.ts. An fx2 lane owns src/fx, a hud3 lane owns src/ui, and runwire owns battle.ts, title.ts and main.ts.

Verify:
- Take headed screenshots at 844×390, 667×375, 390×844 and 1280×720 of situations 3 and 6 and the real Millrace, and read them cold.
- Measure GPU p50 at the phone viewports, before and after.

Gate: `pnpm check`, `pnpm build`, and the battle, board and a11y e2e under the lock. Commit on ws/board3 only, never touch main. Merge main before you hand back. Hand back a concise report.

## Log

(in progress)
