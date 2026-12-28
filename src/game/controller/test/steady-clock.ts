// daily31: the search now counts its work and no longer reads the clock to decide (assist.ts
// `SEARCH_WORK`), so this is no longer needed for a steady plan; it stays for the files that use it.
// gatefast: the Hint's search (assist.ts) is time-boxed by the wall clock (RESCUE_BUDGET_MS). On a
// loaded machine the box closes early and the plan it names changes, so a test that checks the
// exact plan passes alone and fails under load. `steadyClock()` stops `performance.now` for every
// test in the file: the box never closes, and the search is the full, deterministic one.
import { afterEach, beforeEach, vi } from 'vitest';

export function steadyClock(): void {
  beforeEach(() => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
}
