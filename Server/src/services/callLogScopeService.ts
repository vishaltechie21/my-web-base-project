import { HierarchyService } from '../authorization/HierarchyService.js';

/** PostgREST / URL limits — chunk large team scopes. */
export const CALL_LOG_AGENT_ID_CHUNK_SIZE = 80;

/**
 * Resolves call-log visibility for non-admin/non-org users:
 * structural descendants + delegated grants, matched primarily by agent_id.
 */
export class CallLogScopeService {
  static async resolveScopedUserIds(
    organizationId: string,
    viewerUserId: string
  ): Promise<string[]> {
    const descendants = await HierarchyService.resolveDataScopeUserIds(organizationId, viewerUserId);
    return Array.from(new Set([viewerUserId, ...descendants]));
  }

  static shouldApplyScope(userRole: string | undefined | null): boolean {
    return Boolean(userRole && userRole !== 'administrator' && userRole !== 'organization');
  }

  static chunkUserIds(userIds: string[]): string[][] {
    if (userIds.length <= CALL_LOG_AGENT_ID_CHUNK_SIZE) {
      return [userIds];
    }
    const chunks: string[][] = [];
    for (let i = 0; i < userIds.length; i += CALL_LOG_AGENT_ID_CHUNK_SIZE) {
      chunks.push(userIds.slice(i, i + CALL_LOG_AGENT_ID_CHUNK_SIZE));
    }
    return chunks;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static applyAgentScopeToQuery(query: any, userIds: string[]): any {
    if (userIds.length === 0) {
      return query.eq('agent_id', '00000000-0000-0000-0000-000000000000');
    }
    if (userIds.length === 1) {
      return query.eq('agent_id', userIds[0]);
    }
    return query.in('agent_id', userIds);
  }
}
