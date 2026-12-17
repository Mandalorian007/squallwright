# Discord Activities — research summary (2026-12-16)

Read-only research for wrapping the Thunderclap games as Discord Activities. Full plan lives in stormwatch `docs/activities-plan.md` and engine `docs/design/discord-activities.md`.

## State
- Hub: Activity sign-in (`/v1/link/discord/code`, `flow:"activity"`), discordsays CORS, per-player rate limits — coded, dormant (no manifest sets `activity.client_id`).
- Engine: spike + `harness/discord-probe` only. No `discord-activity` host, no `signInWithActivity`, no WebGL fallback.
- Games: no Activity code. All build with `base: './'` (path-prefix friendly).

## Recommendation
One "Thunderclap" launcher app (URL mappings `/` launcher, `/<game>` → each Pages site, `/stormwatch` → hub) instead of one app per game: one verification, one secret, one Entry Point; hub needs no code change (same client_id in every manifest). If the launcher is the Stormwatch bot's own app, `/play <game>` can reply `LAUNCH_ACTIVITY`.

## Gates / risks
- WebGPU inside Discord clients is undocumented (desktop Win/macOS likely OK; iOS/Android unknown; Linux likely no). No WebGL fallback → M0 probe is go/no-go.
- Unverified apps launch only in servers < 25 members → App Verification is the real critical path to "live".
- Discord CSP: all network via mapped `/.proxy/...` prefixes; no inline scripts, no external fonts/CDNs, no absolute URLs.
- Saves don't carry from web; Discord mobile may drop localStorage on quit.

## Phases
M0 probe (owner creates app, maps `/` to the probe, launches on each platform) → M1 one game (Last Rune) in a private test server (engine 2.3.0 host + hub client_id/secret + game boot wiring) → M2 launcher + all four games → M3 App Verification → M4 mobile if the probe passes.

## Owner-only portal steps
Create app (or reuse bot app); OAuth2 redirect `https://127.0.0.1`; enable Activities (Desktop + Web); URL mappings; Guild + User install; testers; Developer Mode; client secret into Convex dashboard as `DISCORD_ACTIVITY_SECRET_<GAME>`; App Verification; optional Discovery; name/icon/art.
