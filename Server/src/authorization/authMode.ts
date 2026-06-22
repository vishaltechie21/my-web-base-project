import type { OrgAuthMode } from './types.js';

const VALID_MODES: OrgAuthMode[] = ['legacy_only', 'shadow', 'dual', 'new_only'];

export function parseAuthMode(value: unknown): OrgAuthMode {
  if (typeof value === 'string' && VALID_MODES.includes(value as OrgAuthMode)) {
    return value as OrgAuthMode;
  }
  return 'legacy_only';
}

export function shouldEnforceNewAuthorization(mode: OrgAuthMode): boolean {
  return mode === 'dual' || mode === 'new_only';
}

export function shouldRunShadowComparison(mode: OrgAuthMode): boolean {
  return mode === 'shadow' || mode === 'dual' || mode === 'new_only';
}

export function shouldUseLegacyAuthorization(mode: OrgAuthMode): boolean {
  return mode === 'legacy_only' || mode === 'shadow' || mode === 'dual';
}
