# src/stormwatch/

The Stormwatch hub (D-006). This is the only folder that may import the engine's network entries. `config.ts` sets `STORMWATCH_HUB_URL` to the staging hub, `https://opulent-cat-636.convex.site` (switched on in D-029): the game links Discord and reports run and battle facts there, and to no other address. Setting it back to `null` is the kill switch: the no-op client, no network call, no storage, no Discord UI (tested with the config mocked in `config.test.ts`). Changing it is a PM decision.
