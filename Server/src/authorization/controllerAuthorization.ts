import type { CustomRequest } from '../middleware/auth.js';
import type { AuthContext } from './types.js';
import { getRequestAuthContext } from './requestAuthContext.js';
import { assertModuleAction } from './serviceAuthorization.js';

export class ControllerAuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'ControllerAuthError';
  }
}

export async function requireAuthContext(req: CustomRequest): Promise<AuthContext> {
  const ctx = await getRequestAuthContext(req);
  if (!ctx) {
    throw new ControllerAuthError(401, 'Unauthorized');
  }
  return ctx;
}

export async function assertControllerAction(
  req: CustomRequest,
  module: string,
  action: string
): Promise<AuthContext> {
  const ctx = await requireAuthContext(req);
  await assertModuleAction(ctx, module, action);
  return ctx;
}

export function handleControllerAuthError(
  res: { status: (code: number) => { json: (body: unknown) => void } },
  error: unknown
): void {
  if (error instanceof ControllerAuthError) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }
  const message = error instanceof Error ? error.message : 'Unknown error';
  const status = message.includes('Forbidden') ? 403 : message.includes('Unauthorized') ? 401 : 500;
  res.status(status).json({ success: false, error: message });
}
