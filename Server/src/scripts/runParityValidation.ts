import '../config/env.js';
import { supabase } from '../config/database.js';
import { loadAuthContext } from '../authorization/authContextLoader.js';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { isPartnerLegacyRole } from '../authorization/accountClass.js';
import type { ParityMismatch } from '../authorization/types.js';

export interface ParityValidationResult {
  totalUsers: number;
  passedUsers: number;
  failedUsers: number;
  mismatches: ParityMismatch[];
  organizationId: string | null;
}

export async function runParityValidation(options: {
  organizationId?: string;
}): Promise<ParityValidationResult> {
  let query = supabase.from('users').select('id, role, organization_id');

  if (options.organizationId) {
    query = query.eq('organization_id', options.organizationId);
  }

  const { data: users, error } = await query;
  if (error) {
    throw new Error(error.message);
  }

  const mismatches: ParityMismatch[] = [];
  let passedUsers = 0;
  let failedUsers = 0;

  for (const user of users ?? []) {
    const legacyRole = String(user.role ?? '');

    if (isPartnerLegacyRole(legacyRole)) {
      passedUsers += 1;
      continue;
    }

    const ctx = await loadAuthContext(String(user.id), legacyRole, user.organization_id as string | null);
    if (!ctx) {
      failedUsers += 1;
      mismatches.push({
        userId: String(user.id),
        legacyPermission: '_load_context',
        legacyResult: false,
        newResult: false,
      });
      continue;
    }

    const userMismatches = await AuthorizationService.runParityCheck(ctx);
    if (userMismatches.length === 0) {
      passedUsers += 1;
    } else {
      failedUsers += 1;
      for (const m of userMismatches) {
        mismatches.push({
          userId: ctx.userId,
          legacyPermission: m.legacyPermission,
          legacyResult: m.legacyResult,
          newResult: m.newResult,
        });
      }
    }
  }

  const result: ParityValidationResult = {
    totalUsers: users?.length ?? 0,
    passedUsers,
    failedUsers,
    mismatches,
    organizationId: options.organizationId ?? null,
  };

  if (options.organizationId && !error) {
    await supabase.from('migration_parity_reports').insert({
      organization_id: options.organizationId,
      total_users: result.totalUsers,
      passed_users: result.passedUsers,
      failed_users: result.failedUsers,
      mismatches: mismatches.slice(0, 500),
    });
  }

  return result;
}

const isMain = process.argv[1]?.includes('runParityValidation');
if (isMain) {
  const orgArg = process.argv.find((a) => a.startsWith('--org='));
  const organizationId = orgArg ? orgArg.split('=')[1] : undefined;

  runParityValidation(organizationId ? { organizationId } : {})
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.failedUsers > 0 ? 1 : 0);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
