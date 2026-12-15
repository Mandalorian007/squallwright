import { describe, expect, it } from 'vitest';
import { NO_ROUTES, parseDevRoutes } from './routes';

describe('parseDevRoutes', () => {
  it('reads nothing from an empty query', () => {
    expect(parseDevRoutes('')).toEqual(NO_ROUTES);
    expect(parseDevRoutes('?')).toEqual(NO_ROUTES);
  });

  it('reads every route', () => {
    expect(parseDevRoutes('?scene=battle&seed=42&situation=3&nogpu')).toEqual({
      scene: 'battle',
      seed: 42,
      situation: 3,
      noGpu: true,
    });
    expect(parseDevRoutes('scene=title').scene).toBe('title');
  });

  it('drops values out of range or malformed', () => {
    expect(parseDevRoutes('?situation=0').situation).toBeNull();
    expect(parseDevRoutes('?situation=10').situation).toBeNull();
    expect(parseDevRoutes('?situation=2.5').situation).toBeNull();
    expect(parseDevRoutes('?situation=9').situation).toBe(9);
    expect(parseDevRoutes('?seed=0').seed).toBeNull();
    expect(parseDevRoutes('?seed=-4').seed).toBeNull();
    expect(parseDevRoutes('?seed=abc').seed).toBeNull();
    expect(parseDevRoutes('?seed=').seed).toBeNull();
    expect(parseDevRoutes('?seed=1e30').seed).toBeNull();
    expect(parseDevRoutes('?scene=../x').scene).toBeNull();
    expect(parseDevRoutes('?scene=Battle').scene).toBeNull();
    expect(parseDevRoutes('?scene=').scene).toBeNull();
  });
});
