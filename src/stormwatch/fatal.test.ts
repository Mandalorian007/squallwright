import { EventsTransportError } from '@thunderclap-engine/engine/events';
import { StormwatchError } from '@thunderclap-engine/engine/stormwatch';
import { describe, expect, test } from 'vitest';
import { isFatal, isStormwatchFailure } from './fatal';

const own = { kind: 'rejection' as const, byDefault: true };

describe('crash-card filter', () => {
  test('the hub client and the outbox never show the card', () => {
    expect(isStormwatchFailure(new StormwatchError('hub said no', 500, 'boom'))).toBe(true);
    expect(isStormwatchFailure(new EventsTransportError('x', { retryable: true }))).toBe(true);
    expect(isFatal(new StormwatchError('x', 0), own)).toBe(false);
    expect(isFatal(new EventsTransportError('x', { retryable: false }), own)).toBe(false);
  });

  test('errors named by their prefix are Stormwatch', () => {
    expect(isFatal(new Error('stormwatch: me failed'), own)).toBe(false);
    expect(isFatal(new Error('events: storage full'), own)).toBe(false);
  });

  test("WebKit's stackless Load failed is Stormwatch; with a stack it is the engine's call", () => {
    const stackless = new TypeError('Load failed');
    stackless.stack = undefined;
    expect(isFatal(stackless, own)).toBe(false);
    const withStack = new TypeError('Load failed');
    expect(isStormwatchFailure(withStack)).toBe(false);
  });

  test("the game's own errors keep the engine's choice", () => {
    expect(isFatal(new Error('a bug'), own)).toBe(true);
    expect(isFatal(new Error('a bug'), { kind: 'error', byDefault: false })).toBe(false);
    expect(isFatal('a string', own)).toBe(true);
    expect(isStormwatchFailure(null)).toBe(false);
  });
});
