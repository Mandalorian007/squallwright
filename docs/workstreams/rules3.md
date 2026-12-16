# rules3: contract-docs pass

You are the rules3 lane of Stormwright.

**Setup**
- Worktree: `.claude/worktrees/rules3`, branch ws/rules3. It was cut from ws/bosstune (main plus bosstune, about to merge).
- Read CLAUDE.md, docs/workstreams/_common.md and every doc it lists.
- Save this brief as the top of docs/workstreams/rules3.md, with your Log below it.

**Authority.** The PM delegates this contract-docs pass to you explicitly: you may edit docs/rules.md and docs/architecture.md, and you may fix only the comments in src/rules/types.ts. You may not change DECISIONS.md. Propose any decision text in your report instead.

**Goal: make the contracts tell the truth about the code as it now is.**
1. Fold the bosstune spec (R-12.20–26 in docs/workstreams/bosstune.md) into docs/rules.md:
   - the Anchor's both-ways chain, drag and bite, the wounded drag of 3, and that it can't be frozen;
   - the chasm fall;
   - `spawnCycle` and `spawnCap`.
   Number the rules consistently with what is already there.
2. Check docs/rules.md section by section against src/rules/. Cover the Dredger, Anchor and Choir; the drag cause; frost on flood; conductive; the run stages, reward, upgrade and core; the daily squall; and the save shape.
   - Wherever the doc and the code disagree, decide which one is the intended behaviour, using the DECISIONS, situations.md and the tests.
   - If the code is right, fix the doc. If the code looks wrong, don't change it: list it for the PM with a repro.
3. Make docs/architecture.md match the code:
   - the module map;
   - the scenes (title backdrop contract, region map);
   - the overlays and highlight layer;
   - the offline service worker and its boundary exemption;
   - check-dist and smoke:live.
4. Clear the open rulesdoc items:
   - fixture 101's Dredger length 3 against content 4: fix whichever is wrong, and if it's the fixture, update its test;
   - `retainedCore` still exported from src/fx: report it, don't edit fx;
   - the note about renaming BoardCamera.

**Gate**
- Run `pnpm check` and `pnpm build`.
- Commit on ws/rules3 only. Run `git merge main` before you hand back.

**Hand back:** a concise report covering what changed in the docs, code divergences with their repros, and the proposed DECISIONS text.

---
