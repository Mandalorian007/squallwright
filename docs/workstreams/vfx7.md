# vfx7 — per-ability VFX (feel7 §2b)

Lane vfx7, branch ws/vfx7, port 5567. Spec: docs/research/feel7-combat.md §2b (B1–B4), #2 #4 #6.

## What changed

- **Wind-ups (#4).** `cast` is now its own beat (`fx/beats.ts`), lasting `WINDUP` (bolt 180 ms,
  gust 150 ms, rime 160 ms; `fx/durations.ts`). These match audio7's `CAST_LEAD`, and
  `durations.test.ts` checks that they stay equal. The results land in the next beat. Playback keeps the
  caster as the kick source across that beat (`render/playback.ts` `carrySrc`). After merging main, audio7's
  `cues.ts` is used as is, with its cast cues, blast delay and wind-up duck.
  - Bolt: charge arcs crawl over Wren, gold motes are drawn in, a gold reticle closes on the
    target, a gold light, and the sky dims a little (not under reduced motion).
  - Gust: teal motes swirl into Osric, a pale lane is pulled toward him, a teal light.
  - Rime: ice-blue motes and frost breath drift toward the target, a small ice reticle.
- **Bolt (#2, B1).** `fx/bolts.ts`: one strand, so the branches no longer run past the target.
  Width is 0.30 with a 0.6 halo. The light is local (1.4 for 40 ms, fading over 120 ms). The
  full-screen wash now happens only for a boss target or a 5+ kill. A plain kill doesn't wash:
  Bolt always hits for 3, so "3+" would mean every kill. At contact: a star, a gold shock ring,
  24 big sparks, a scorch decal (1.6 s) and smoke. Chain arcs are thicker (0.05 + 0.07w), with
  a small star at each link. Arc upgrade: the jump bows higher (0.9) and leaves 8 sparks
  hanging.
- **Gust (#6, B2).** A lit wind lane from Osric out past the farthest unit it pushed (`MK.strip`
  in `fx/marks.ts`), plus streaks and a puff off Osric. Headwind adds a second, longer blast at
  +160 ms. Crosswind pushes get their own side lane (+40 ms). Units kick up landing dust (puff +
  ring) where they stop. A bump slams at contact: dust, 8 chips, a white star, and a crack decal
  for 1.5 s. Landing in water keeps the existing splash.
- **Rime (B3).** A frost lance from Hesper to the target. The ice block grows in about 160 ms
  with a 10% swell and settles (`fx/overlays.ts`). It is more visible now, with crystal points.
  At the target: 14 shards, a star and a frost-ring decal. Glacier's second tile follows 70 ms
  later with its own grow and lance. Water turned to ice gets the frost ring too.
- **Shatter / Splinter.** 7 big ice chunks (12 on a boss) thrown out and falling, 20 glints, a
  star, a ring, and an ice decal on the tile for 1.5 s. Splinter: 3 glowing shard streaks fly
  from the shatter to each neighbour it hits (100 ms), then shards burst there.
- New `fx/marks.ts`: pooled decals and shapes (48 max) and point-light pulses (8), drawn into
  the existing glow/soft/sheen batches, so no new draws or pipelines. Hero colours `C.wren`,
  `C.osric` and `C.hesper` come from the palette.
- Reduced motion: no stars, no sky dim, no ice overshoot. Wind lanes are static. Paths,
  contacts, decals and lances stay.
- Audio call points are left as comments: `gust.inhale` and `rime.cast` (wind-up), `gust.blast`
  (the lane), `ice.grow` (the freeze, Glacier +70 ms).
- Dev only: the `?upgrades=a,b` and `?frozen=B1,B2` situation overrides in
  `scenes/battle.ts` `freshState`.

## Shots

`node scripts/repro/vfx7-shots.mjs [name]` (dev server on :5567; `RM=1` for reduced motion)
writes `docs/research/shots-vibe7/vfx7/`: `*-detail.jpg` (full size, 25 fps, from the tap
through the landing), `*-25fps.jpg` and `*-zoom.jpg`. Cases: bolt hit / kill / chain /
arc-jump, gust push / bump / water / headwind+crosswind, rime freeze / glacier, shatter,
shatter+splinter, bolt kill in `?look=a`, and gust push reduced-motion (`05-gust-push-rm-*`).

The first pass found the wind lane at 0.34 alpha invisible on the bright grass, so it was
raised to 0.5, made lit, and given whiter streaks. Every plain Bolt kill washed the sky, so the
wash was limited to a boss or a 5+ kill.

## Gaps

- The bump crack and the scorch are hard to see under a unit standing on the tile. They show
  once the unit has gone or moved.
- No situation shows a boss Bolt or a Glacier freeze on two units. The Glacier shot turns two
  water tiles to ice (two lances and frost rings, 70 ms apart).
- The Playwright video drops frames when the page stalls. A few sheets repeat 4–5 identical
  frames, which comes from the recording, not the game.
