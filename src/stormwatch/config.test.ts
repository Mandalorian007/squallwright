// Tripwire (D-028): the committed hub switch. Flipping it on is its own PR, after the owner
// approves the hub's staging deploy; that PR updates this test and nothing else here.
import { describe, expect, test } from 'vitest';
import { STORMWATCH_GAME_ID, STORMWATCH_HUB_URL } from './config';

describe('stormwatch config', () => {
  test('the hub ships switched off (null)', () => {
    expect(STORMWATCH_HUB_URL).toBeNull();
  });
  test('the game id is permanent', () => {
    expect(STORMWATCH_GAME_ID).toBe('squallwright');
  });
});
