# src/ui/

The HUD and panels: the overlay DOM, built from the engine's `ui` kit and themed by `game/styles.ts`. It will be owned by a wave 1 lane (docs/PLAN.md names **hud** as likely). It stays empty until the PM briefs that lane.

The battle HUD is `hud.ts` (a short composer) plus its parts in `hud/`, one file per part; the map is in docs/cookbook.md, "Where HUD things live".
