import { matchPath } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { getCanonicalRoute, toCanonicalPath } from '@shared/utils/canonicalRoutes';
import {
  ACCOUNTS_ROUTE_PATHS,
  ADMIN_ROUTE_PATHS,
  CRM_ROUTE_PATHS,
  FACTORY_ROUTE_PATHS,
  HOSPITAL_ROUTE_PATHS,
  HRMS_ROUTE_PATHS,
} from './routePatterns';

const sources = import.meta.glob<string>('./*.routes.tsx', { query: '?raw', import: 'default', eager: true });
const ALL_PATHS = [
  ...ACCOUNTS_ROUTE_PATHS,
  ...ADMIN_ROUTE_PATHS,
  ...CRM_ROUTE_PATHS,
  ...HOSPITAL_ROUTE_PATHS,
  ...FACTORY_ROUTE_PATHS,
  ...HRMS_ROUTE_PATHS,
];

const routesIn = (file: string) => [...sources[file].matchAll(/path="([^"]+)"/g)].map((match) => match[1]);
const hasPage = (address: string) => ALL_PATHS.some((path) => matchPath({ path, end: true }, address) !== null);
const withIds = (path: string) => path.replace(/:\w+/g, 'id-1');

// A route missing from the list sends people to another module instead.
describe.each([
  ['hospital', './hospital.routes.tsx', HOSPITAL_ROUTE_PATHS],
  ['factory', './factory.routes.tsx', FACTORY_ROUTE_PATHS],
  ['administration', './admin.routes.tsx', ADMIN_ROUTE_PATHS],
  ['hrms', './hrms.routes.tsx', HRMS_ROUTE_PATHS],
  ['crm', './crm.routes.tsx', CRM_ROUTE_PATHS],
  ['accounts', './accounts.routes.tsx', ACCOUNTS_ROUTE_PATHS],
])('%s route list', (_, file, list) => {
  it('has every route', () => {
    const routes = routesIn(file);
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.filter((path) => !list.includes(path))).toEqual([]);
  });

  it('has no route twice', () => {
    const routes = routesIn(file);
    expect(routes.filter((path, index) => routes.indexOf(path) !== index)).toEqual([]);
  });
});

describe('addresses by role', () => {
  // Opening one of these pages rewrites its address; the new one needs a page too.
  it.each([
    ['organization', '/organization/'],
    ['administrator', '/superadmin/'],
  ] as const)('%s pages stay open after the address is rewritten', (role, prefix) => {
    const pages = ALL_PATHS.filter((path) => path.startsWith(prefix)).map(withIds);
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.filter((address) => !hasPage(toCanonicalPath(address, role)))).toEqual([]);
  });

  it.each(['organization', 'administrator'] as const)('menu links of an %s lead to a page', (role) => {
    const links = [
      '/channel-partners',
      '/independent-team',
      '/leads',
      '/leads/create-leads',
      '/leads/import',
      '/leads/profile/id-1',
      '/inventory/dashboard',
      '/inventory/details',
      '/inventory/overdue-units',
      '/my-organization',
    ];
    expect(links.map((link) => getCanonicalRoute(link, role)).filter((address) => !hasPage(address))).toEqual([]);
  });

  it('keeps an administrator on the organization pages', () => {
    expect(toCanonicalPath('/organization/analytics/property/id-1', 'administrator')).toBe('/organization/analytics/property/id-1');
    expect(getCanonicalRoute('/organizations', 'administrator')).toBe('/superadmin/organizations');
    expect(getCanonicalRoute('/organizations/id-1/access', 'administrator')).toBe('/superadmin/organizations/id-1/access');
  });
});
