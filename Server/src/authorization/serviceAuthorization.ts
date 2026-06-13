import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';

/**
 * Phase 2 service-layer gate — delegates to AuthorizationService.can() for all auth modes.
 * legacy_only: legacy permission evaluation; dual: new engine with legacy fallback on mismatch.
 */
export async function isModuleActionAllowed(
  ctx: AuthContext,
  module: string,
  action: string
): Promise<boolean> {
  return AuthorizationService.can(ctx, module, action);
}

export async function assertModuleAction(
  ctx: AuthContext,
  module: string,
  action: string
): Promise<void> {
  const allowed = await isModuleActionAllowed(ctx, module, action);
  if (!allowed) {
    throw new Error('Forbidden: Insufficient permissions');
  }
}
