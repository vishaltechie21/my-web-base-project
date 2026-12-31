/**
 * Organizations that bought one module and nothing else, such as the Hospital
 * Only and Factory Only plans.
 *
 * Most CRM, HRMS and Accounts routes skip their permission check for
 * organizations on the older authorization mode, so hiding those modules in the
 * browser is not enough: their API is refused here as well.
 */

/** Every organization has support tickets, so they do not count as a module. */
const NOT_A_MODULE = 'support_tickets';

/** What signing in and using any screen needs. */
const SHARED_PREFIXES = [
  '/api/whatsapp',
  '/api/whatsapp-web',
  '/api/print-formats',
  '/api/public',
  '/api/auth',
  '/api/v2/auth',
  '/api/session-context',
  '/api/session-management',
  '/api/users',
  '/api/subscriptions',
  '/api/notifications',
  '/api/fcm',
  '/api/upload',
];

/** The modules sold on their own, and the API each needs on top of the shared part. */
const SINGLE_MODULES = {
  hospital: { label: 'Hospital', prefixes: ['/api/hospital'] },
  // Factory bills, suppliers and customers are kept in Accounts, so it comes along.
  factory: { label: 'Factory', prefixes: ['/api/factory', '/api/accounts', '/api/support-tickets'] },
} as const;

export type SingleModule = keyof typeof SINGLE_MODULES;

export const singleModuleLabel = (module: SingleModule): string => SINGLE_MODULES[module].label;

/** The only module these features hold, or null when there are none or more. */
export function singleModuleOf(features: readonly string[]): SingleModule | null {
  const bought = new Set(features.filter((feature) => feature !== NOT_A_MODULE));
  const names = Object.keys(SINGLE_MODULES) as SingleModule[];
  return bought.size === 1 ? (names.find((name) => bought.has(name)) ?? null) : null;
}

function startsWithAny(url: string, prefixes: readonly string[]): boolean {
  const path = (url.split('?')[0] ?? '').toLowerCase();
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Open whatever the organization bought, so its features need no looking up. */
export const isOpenToEveryModule = (url: string): boolean => startsWithAny(url, SHARED_PREFIXES);

export const isOpenToSingleModule = (module: SingleModule, url: string): boolean =>
  isOpenToEveryModule(url) || startsWithAny(url, SINGLE_MODULES[module].prefixes);
