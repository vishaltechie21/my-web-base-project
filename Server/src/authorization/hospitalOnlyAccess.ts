/**
 * Organizations that bought the Hospital module and nothing else.
 *
 * Most CRM, HRMS and Accounts routes skip their permission check for
 * organizations on the older authorization mode, so hiding those modules in the
 * browser is not enough: their API is refused here as well.
 */

/** Every organization has support tickets, so they do not count as a module. */
const NOT_A_MODULE = 'support_tickets';

export function isHospitalOnly(features: readonly string[]): boolean {
  return (
    features.includes('hospital') &&
    features.every((feature) => feature === 'hospital' || feature === NOT_A_MODULE)
  );
}

/** The Hospital module, and what signing in and using any screen needs. */
const OPEN_PREFIXES = [
  '/api/hospital',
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

export function isOpenToHospitalOnly(url: string): boolean {
  const path = (url.split('?')[0] ?? '').toLowerCase();
  return OPEN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
