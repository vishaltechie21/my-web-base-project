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

export function getHierarchyRoots(viewerId: string, members: CrmUserProfile[]): CrmUserProfile[] {
  return getDirectReports(viewerId, members)
}

export function hasDirectReports(memberId: string, members: CrmUserProfile[]): boolean {
  return members.some((member) => isDirectReportOf(member, memberId))
}
