# Lane: smokefix

Brief: `pnpm smoke:live` exits 1 on one offline-phase finding,
`[offline] request failed (net::ERR_INTERNET_DISCONNECTED)` on the page URL, though every offline
step passes. Find the root cause; fix a real bug, or narrow the smoke's allowance to exactly the
expected case.

## Log

**Root cause: the smoke counted an expected failure, not a player bug.** The failed request is the
offline worker's own network-first fetch for the page (`src/game/offline/sw.ts`, `page`): on a
navigation the worker tries the network first and, when that fails, answers from this build's
cached `index.html`. Offline, that inner fetch fails with `net::ERR_INTERNET_DISCONNECTED`, and
Playwright reports it on the context as a failed request of the worker. Diagnostics on the failed
request: `serviceWorker()` set, no frame, `resourceType` `fetch`, `isNavigationRequest()` false,
URL the base. Once for the offline reload, once for the new tab. The page's own navigation is
served from the cache and succeeds (the page boots to the title, controlled by the worker).

Not caused by 80c2cf3: the failure shows with the hub route turned off, and the 69ae677 smoke
script shows it too against today's build (run twice). Nothing under `src/game/offline/` or the
Playwright lockfile changed since 69ae677. Why the earlier run passed is not known. The SW-side
report may depend on timing (whether Playwright has attached to the worker before its fetch
fails), but every run here (local preview ×5, live Pages ×1) reproduced it.

**Fix** (`scripts/smoke-live.mjs`, `scripts/smoke-live.test.ts`): new exported
`expectedOfflineFailure({ phase, fromWorker, errorText, url, base }): boolean`, true only when all
of these hold: the phase is offline, the request came from the worker (`request.serviceWorker()
!== null`), the error is `net::ERR_INTERNET_DISCONNECTED`, and the URL (query and hash ignored) is
the base or its `index.html`. The `requestfailed` handler skips only those and prints an `ok` note
with the count. Any failure of the page itself, of a precached file, online, or with any other
error still fails. Unit tests cover both the allowed case and each rejected variation.

**Verified:** `pnpm check` (931 tests), `pnpm build`, `tests/e2e/offline.spec.ts`;
`smoke:live http://localhost:5481/ --headless` against `vite preview` → `smoke:live: ok` ("the
worker's network-first try for the page failed 2 time(s), as expected"); `smoke:live --headless`
against the live Pages URL → ok.

**Open:** none. Requests: none.
