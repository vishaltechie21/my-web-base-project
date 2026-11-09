import type { CrmUserProfile } from '@shared/types/user'

export function getReportingToId(member: CrmUserProfile): string | null {
  return member.parent_id ?? member.reporting_manager_id ?? null
}

export function isDirectReportOf(
  member: CrmUserProfile,
  managerId: string,
  members?: CrmUserProfile[]
): boolean {
  if (getReportingToId(member) === managerId) {
    return true
  }
  if (members && member.hr_manager_id === managerId) {
    const manager = members.find((m) => m.id === managerId)
    if (manager?.role === 'hr') {
      return true
    }
  }
  return false
}

export function getDirectReports(managerId: string, members: CrmUserProfile[]): CrmUserProfile[] {
  return members
    .filter((member) => isDirectReportOf(member, managerId, members))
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
      if (member.hr_manager_id === viewerId) {
        return true
      }
      if (parentId && memberIds.has(parentId)) {
        return false
      }
      if (member.hr_manager_id) {
        const hrManager = members.find((m) => m.id === member.hr_manager_id)
        if (hrManager?.role === 'hr' && memberIds.has(member.hr_manager_id)) {
          return false
        }
      }
      if (parentId && !memberIds.has(parentId)) {
        return true
      }
      if (!parentId) {
        return true
      }
      return false
    })
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}

export function hasDirectReports(memberId: string, members: CrmUserProfile[]): boolean {
  return members.some((member) => isDirectReportOf(member, memberId, members))
}

function isManagerRole(role: CrmUserProfile['role']): boolean {
  const normalized = String(role || '').trim().toLowerCase()
  return normalized === 'manager' || normalized === 'channel_partner'
}

/**
 * Walk parent links within members until viewerId is reached.
 */
export function isDescendantOf(
  viewerId: string,
  memberId: string,
  members: CrmUserProfile[]
): boolean {
  if (viewerId === memberId) {
    return true
  }

  const membersById = new Map(members.map((member) => [member.id, member]))
  let currentId: string | null = memberId
  const visited = new Set<string>()

  while (currentId && !visited.has(currentId)) {
    if (currentId === viewerId) {
      return true
    }
    visited.add(currentId)
    const member = membersById.get(currentId)
    if (!member) {
      return false
    }
    currentId = getReportingToId(member)
  }

  return false
}

export function canAddAgentUnderManager(
  viewerId: string,
  manager: CrmUserProfile,
  members: CrmUserProfile[]
): boolean {
  if (!isManagerRole(manager.role)) {
    return false
  }
  return isDescendantOf(viewerId, manager.id, members)
}

export function paginateList<T>(
  items: T[],
  page: number,
  pageSize: number
): {
  pageItems: T[]
  totalPages: number
  startIndex: number
  endIndex: number
  totalItems: number
  currentPage: number
} {
  const totalItems = items.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize) || 1)
  const currentPage = Math.min(Math.max(1, page), totalPages)
  const startIndex = (currentPage - 1) * pageSize
  const endIndex = startIndex + pageSize

  return {
    pageItems: items.slice(startIndex, endIndex),
    totalPages,
    startIndex,
    endIndex,
    totalItems,
    currentPage,
  }
}
