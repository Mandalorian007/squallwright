# Common brief (every lane)

You are one engineer on *Squallwright*. The PM coordinates; you own one lane.

1. **Read, in order:**
   1. `CLAUDE.md`
   2. `docs/design.md` (canonical)
   3. `docs/situations.md`
   4. `docs/rules.md` and `docs/architecture.md`, once they exist
   5. `docs/engineering.md`, once it exists
   6. `docs/research/engine.md`, plus `docs/research/sibling-games.md` for scaffold and test patterns
   7. `docs/DECISIONS.md`
   8. your brief

2. **Setup:** the PM made your worktree and branch. Confirm both with `git status` and `git log -1`. Work only inside the worktree path in your brief. If a `package.json` exists, run `pnpm install`.

3. **Own only your files** (listed in your brief). For anything else, write a Request in your log and work around it.
   - Contract stubs keep their signatures: replace the bodies, keep the signatures.
   - If a signature must change, propose the exact diff under Requests. Meanwhile, add new optional things beside it rather than changing it.

4. **See your work in the real game.**
   - Start your own dev server: `NODE_ENV=development pnpm exec vite --port <your port> --strictPort`.
   - Take screenshots with Playwright (Chromium with `--enable-unsafe-webgpu --use-angle=metal`) at 1280×720 and 667×375 into `docs/design/screens/local/<lane>/` (git-ignored). Read them cold, as a first-time player.
   - Stop your server by its PID.

5. **Engine:** `@thunderclap-engine/engine` (npm `^2.2.1`). Learn it from `docs/research/engine.md` and the local clone at `~/repos/thunderclap-engine`, which is read-only. If you hit an engine bug, write it up as an "upstream ask" in your log and work around it with the public API.

6. **Gate:** `pnpm check` and `pnpm build` must pass. Run only your own e2e specs, never the full suite.

7. **Commit early and often** (small commits on your branch). Uncommitted work is lost if you run out of budget.

8. **Before hand-back:** run `git merge main` into your branch, resolve conflicts in your own files, and re-run the gate.

9. **Finish:** append a `## Log` entry to your brief file:
   - what landed (files);
   - how to see it (route);
   - the contracts you expose, with exact signatures;
   - verified vs assumed;
   - proposed decisions;
   - open issues;
   - requests.

   Commit everything. Then reply with a short report: branch, commit hash, gate results (test counts), what to look at, and known gaps. Report honestly: a gap named is better than a gap hidden.

**Quality bar:** the user expects a game that feels nearly finished and polished. Build the real thing, not a sketch. Fewer things done properly beat many half-done.
