/** Before `pnpm perf`: an empty rows folder, so the report shows this run only. */
import { perfConfig } from '../../scripts/perf/config';
import { clearRows } from '../../scripts/perf/measure';

export default function setup(): void {
  clearRows(perfConfig());
}
