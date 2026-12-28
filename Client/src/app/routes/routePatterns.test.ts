import { describe, expect, it } from 'vitest';
import { HOSPITAL_ROUTE_PATHS } from './routePatterns';

const sources = import.meta.glob<string>('./hospital.routes.tsx', { query: '?raw', import: 'default', eager: true });

describe('hospital route list', () => {
  // A route missing from the list sends people to another module instead.
  it('has every hospital route', () => {
    const routes = Object.values(sources).flatMap((source) => [...source.matchAll(/path="([^"]+)"/g)].map((match) => match[1]));
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.filter((path) => !HOSPITAL_ROUTE_PATHS.includes(path))).toEqual([]);
  });
});
