/**
 * The seam between the game and the Stormwatch hub (D-028, docs/workstreams/hub.md). The rest of
 * the game talks only to this interface. noop.ts, fake.ts and real.ts implement it, and index.ts
 * picks one. No method may throw into the game, and none may block play.
 */

/** A reward the hub granted, as shown to the player. XP is never toasted. */
export interface Grant {
  kind: 'item' | 'achievement' | 'xp';
  /** Rule or item id; stable, used to dedupe announcements. */
  id: string;
  /** Player-facing name, e.g. "Wright's Oilskin". */
  title: string;
}

/** Outcome of `boot()`: what happened on this page load, for one calm message. */
export type BootResult =
  | { kind: 'none' }
  /** Returned from Discord linked; `claimed` are rewards that moved to the account. */
  | { kind: 'linked'; name: string; claimed: Grant[] }
  /** A link from an earlier visit is no longer honoured (401). Report once. */
  | { kind: 'ended' }
  /** Sign-in came back with an error code (e.g. 'access_denied', 'expired'). */
  | { kind: 'error'; code: string };

export interface StormwatchClient {
  /** False for the no-op client: every Discord control must hide. */
  readonly enabled: boolean;
  /** Queue a fact for the hub (outbox; sent when possible). Never throws. */
  emit(type: string, payload: Record<string, unknown>): void;
  /** Finish any sign-in round trip and refresh the linked name. Call once at startup. */
  boot(): Promise<BootResult>;
  /** Leave for Discord sign-in (full-page redirect). Callers must save first. */
  signIn(): Promise<void>;
  /** Unlink this device. Resolves false if the hub could not be reached (link kept). */
  unlink(): Promise<boolean>;
  /** The linked Discord name (cached locally), or null when signed out. */
  name(): string | null;
  /** Rewards waiting for an unlinked player; [] when linked, offline or on any failure. */
  pending(): Promise<Grant[]>;
  /** Called with grants the hub returns as events are accepted. Returns an unsubscribe. */
  onGrants(fn: (grants: Grant[]) => void): () => void;
}
