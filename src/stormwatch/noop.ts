/**
 * The client while `STORMWATCH_HUB_URL` is null (the kill switch; on since D-029): no network, no storage, no UI
 * (`enabled: false` hides every Discord control). Every method answers at once.
 */
import type { BootResult, StormwatchClient } from './client';

const NONE: BootResult = { kind: 'none' };

export const noopClient: StormwatchClient = Object.freeze({
  enabled: false,
  emit: () => {},
  boot: () => Promise.resolve(NONE),
  signIn: () => Promise.resolve(),
  unlink: () => Promise.resolve(false),
  name: () => null,
  pending: () => Promise.resolve([]),
  onGrants: () => () => {},
});
