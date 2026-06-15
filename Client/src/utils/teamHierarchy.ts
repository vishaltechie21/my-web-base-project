import type { CrmUserProfile } from '../types/user'

export function getReportingToId(member: CrmUserProfile): string | null {
  return member.parent_id ?? member.reporting_manager_id ?? null
}

export function isDirectReportOf(member: CrmUserProfile, managerId: string): boolean {
  return getReportingToId(member) === managerId
}

export function getDirectReports(managerId: string, members: CrmUserProfile[]): CrmUserProfile[] {
  return members
    .filter((member) => isDirectReportOf(member, managerId))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}

/**
 * Roots for the viewer's team tree: direct reports plus members whose parent
 * is outside the fetched set (so nested users are never hidden).
 */
export function getHierarchyRoots(viewerId: string, members: CrmUserProfile[]): CrmUserProfile[] {
  const memberIds = new Set(members.map((member) => member.id))

  return members
    .filter((member) => {
      const parentId = getReportingToId(member)
      if (parentId === viewerId) {
        return true
      }
      if (parentId && !memberIds.has(parentId)) {
        return true
      }
      return false
    })
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}

export function hasDirectReports(memberId: string, members: CrmUserProfile[]): boolean {
  return members.some((member) => isDirectReportOf(member, memberId))
}
