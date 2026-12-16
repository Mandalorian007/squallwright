# Workstream: audio2

## Brief

You are the audio2 lane of Stormwright, a phone-first weather-tactics game. All of its audio is procedural Web Audio, with no audio files.

- Worktree: `.claude/worktrees/audio2`, branch ws/audio2, off main at a3ff7d1.
- Follow docs/workstreams/_common.md. Dev port: 5437.

Read these first:
- docs/design.md (audio and mood)
- docs/workstreams/audio.md and music.md (earlier lanes' Logs)
- docs/workstreams/bosses.md (new bosses, events, causes)
- DECISIONS D-026
- src/audio/**
- src/scenes/dev/audio.ts

Save this brief as the top of a new docs/workstreams/audio2.md, with your Log below it.

Goals:
1. **Boss sounds.** Add sounds for the new rules events:
   - push and bump with cause `'drag'`: the Anchor's chain dragging a unit, which needs a heavy chain rattle and a scrape;
   - tile water→ice and freeze from a `frost` flood: the Choir, a glassy crackle;
   - `dig`: the Dredger turning ground to water, a wet churn;
   - the Choir's flood: a chord swell.
   Find the exact event shapes in src/rules/types.ts and how src/audio/cues.ts maps events.
2. **Boss music.** Each region boss gets a distinct boss-battle treatment of its region theme, or a shared boss layer with a region motif. The Choir's should use voices (formant synthesis). Keep the CPU budget: check the cost on a 4× throttle.
3. **Hand check.** The run is now wired into the real game (title → region map → battle → reward/core → end), arriving on main soon from runwire. Listen through a run, in a dev server with headed Chrome, or analyse with an OfflineAudioContext render. Check:
   - transitions don't click or overlap badly;
   - stingers don't stack;
   - the mute and volume settings work.
   Fix what you find inside src/audio.
4. **Dead code.** Remove the dead `music.note.` code in src/scenes/dev/audio.ts, which you own for this.

Owns:
- src/audio/**
- src/scenes/dev/audio.ts
- tests/e2e/music.spec.ts
- your own doc

If a scene must call something new, export it and put the request in your doc. Don't edit scenes.

Gate: `pnpm check`, `pnpm build`, and the music e2e under the lock. Commit on ws/audio2 only, and never touch main. Merge main before you hand back, then send a concise report.

---

## Log
