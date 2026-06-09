import type { AccountClass } from './types.js';

const PARTNER_ROLES = new Set(['channel_partner', 'independent_agent']);

export function inferAccountClassFromLegacyRole(role: string | null | undefined): AccountClass {
  const normalized = (role ?? '').toLowerCase().trim();
  if (normalized === 'channel_partner') {
    return 'channel_partner';
  }
  if (normalized === 'independent_agent') {
    return 'independent_agent';
  }
  return 'internal';
}

export function isPartnerAccountClass(accountClass: AccountClass): boolean {
  return accountClass === 'channel_partner' || accountClass === 'independent_agent';
}

export function isPartnerLegacyRole(role: string | null | undefined): boolean {
  return PARTNER_ROLES.has((role ?? '').toLowerCase().trim());
}
