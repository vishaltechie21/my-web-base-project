import type { CrmUserProfile } from '../../types/user'
import { formatRoleLabel } from '../../utils/permissions'
import { getDirectReports, getHierarchyRoots } from '../../utils/teamHierarchy'

function getInitials(name?: string | null): string {
  if (!name) return '??'
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function getAvatarClass(name?: string | null): string {
  if (!name) return 'org-av-teal'
  const classes = ['org-av-teal', 'org-av-blue', 'org-av-purple', 'org-av-coral', 'org-av-amber']
  let sum = 0
  for (let i = 0; i < name.length; i++) {
    sum += name.charCodeAt(i)
  }
  return classes[sum % classes.length]
}

function getRoleBadgeClass(role: CrmUserProfile['role']): string {
  switch (role) {
    case 'manager':
      return 'org-role-manager'
    case 'agent':
      return 'org-role-agent'
    case 'hr':
      return 'org-role-hr'
    case 'other':
      return 'org-role-other'
    default:
      return 'org-role-other'
  }
}

function getRoleLabel(member: CrmUserProfile): string {
  return (member.designation || formatRoleLabel(member.role)).toUpperCase()
}

interface TeamHierarchyNodeProps {
  member: CrmUserProfile
  allMembers: CrmUserProfile[]
  depth: number
  expandedNodes: Record<string, boolean>
  onToggleExpand: (id: string) => void
  leadCounts: Record<string, number>
  canTransfer: boolean
  onEdit: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onTransfer: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onAssignLead: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onViewLeads: (agent: CrmUserProfile) => void
}

function TeamHierarchyNode({
  member,
  allMembers,
  depth,
  expandedNodes,
  onToggleExpand,
  leadCounts,
  canTransfer,
  onEdit,
  onTransfer,
  onAssignLead,
  onViewLeads,
}: TeamHierarchyNodeProps) {
  const children = getDirectReports(member.id, allMembers)
  const isExpanded = expandedNodes[member.id] !== false
  const isRoot = depth === 0
  const childIndent = 48 + (depth > 0 ? depth * 34 : 0)
  const treeLineLeft = 25 + (depth > 0 ? depth * 34 : 0)

  if (isRoot) {
    return (
      <div className="org-manager-row">
        <div className="org-manager-header">
          <button
            type="button"
            className={`org-expand-btn ${isExpanded ? 'open' : ''}`}
            onClick={() => onToggleExpand(member.id)}
            aria-label="expand"
          >
            <i className="fas fa-chevron-right" style={{ fontSize: '11px' }} aria-hidden="true"></i>
          </button>
          <div className={`org-avatar-circle ${getAvatarClass(member.name)}`}>{getInitials(member.name)}</div>
          <div className="org-member-info">
            <div className="org-member-name">{member.name}</div>
            <div className="org-member-email">{member.email}</div>
          </div>
          <span className={`org-member-role-badge ${getRoleBadgeClass(member.role)} mr-4`}>
            {getRoleLabel(member)}
          </span>
          <div
            className={`org-status-dot ${member.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`}
            title={member.status ?? 'active'}
          ></div>
          <div className="org-actions-row">
            <button
              type="button"
              className="org-btn org-btn-sm"
              onClick={() => onViewLeads(member)}
              title={`View leads (${leadCounts[member.id] ?? 0})`}
            >
              <i className="fas fa-list" style={{ fontSize: '12px' }} aria-hidden="true"></i>
            </button>
            <button type="button" className="org-btn org-btn-sm" onClick={(e) => onEdit(member, e)} title="Edit">
              <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
            </button>
            {canTransfer && (
              <button
                type="button"
                className="org-btn org-btn-sm"
                onClick={(e) => onTransfer(member, e)}
                title="Transfer"
              >
                <i className="fas fa-exchange-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
              </button>
            )}
            <button
              type="button"
              className="org-btn org-btn-sm"
              onClick={(e) => onAssignLead(member, e)}
              title="Assign lead"
            >
              <i className="fas fa-list-check" style={{ fontSize: '12px' }} aria-hidden="true"></i>
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="org-agents-section">
            {children.length === 0 ? (
              <div className="org-empty-agents">
                <i className="fas fa-user-slash" style={{ fontSize: '13px' }} aria-hidden="true"></i>
                No team members assigned yet
              </div>
            ) : (
              children.map((child) => (
                <TeamHierarchyNode
                  key={child.id}
                  member={child}
                  allMembers={allMembers}
                  depth={depth + 1}
                  expandedNodes={expandedNodes}
                  onToggleExpand={onToggleExpand}
                  leadCounts={leadCounts}
                  canTransfer={canTransfer}
                  onEdit={onEdit}
                  onTransfer={onTransfer}
                  onAssignLead={onAssignLead}
                  onViewLeads={onViewLeads}
                />
              ))
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div
        className="org-agent-row"
        style={{ paddingLeft: `${childIndent}px` }}
      >
        <div className="org-tree-line" style={{ left: `${treeLineLeft}px` }}></div>
        {children.length > 0 ? (
          <button
            type="button"
            className={`org-expand-btn ${isExpanded ? 'open' : ''}`}
            onClick={() => onToggleExpand(member.id)}
            aria-label="expand"
            style={{ width: '20px', height: '20px', marginRight: '2px' }}
          >
            <i className="fas fa-chevron-right" style={{ fontSize: '10px' }} aria-hidden="true"></i>
          </button>
        ) : (
          <span style={{ width: '22px', flexShrink: 0 }} />
        )}
        <div
          className={`org-avatar-circle ${getAvatarClass(member.name)}`}
          style={{ width: '28px', height: '28px', fontSize: '11px' }}
        >
          {getInitials(member.name)}
        </div>
        <div className="org-member-info">
          <div className="org-member-name" style={{ fontSize: '12px' }}>
            {member.name}
          </div>
          <div className="org-member-email">{member.email}</div>
        </div>
        <span className={`org-member-role-badge ${getRoleBadgeClass(member.role)} mr-4`}>
          {getRoleLabel(member)}
        </span>
        <div
          className={`org-status-dot ${member.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`}
          style={{ width: '6px', height: '6px' }}
          title={member.status ?? 'active'}
        ></div>
        <div className="org-actions-row">
          <button
            type="button"
            className="org-btn org-btn-sm"
            onClick={() => onViewLeads(member)}
            title={`View leads (${leadCounts[member.id] ?? 0})`}
          >
            <i className="fas fa-list" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
          <button type="button" className="org-btn org-btn-sm" onClick={(e) => onEdit(member, e)} title="Edit">
            <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
          {canTransfer && (
            <button
              type="button"
              className="org-btn org-btn-sm"
              onClick={(e) => onTransfer(member, e)}
              title="Transfer"
            >
              <i className="fas fa-exchange-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
            </button>
          )}
          <button
            type="button"
            className="org-btn org-btn-sm"
            onClick={(e) => onAssignLead(member, e)}
            title="Assign lead"
          >
            <i className="fas fa-list-check" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        </div>
      </div>

      {children.length > 0 && isExpanded && (
        <div className="org-agents-section">
          {children.map((child) => (
            <TeamHierarchyNode
              key={child.id}
              member={child}
              allMembers={allMembers}
              depth={depth + 1}
              expandedNodes={expandedNodes}
              onToggleExpand={onToggleExpand}
              leadCounts={leadCounts}
              canTransfer={canTransfer}
              onEdit={onEdit}
              onTransfer={onTransfer}
              onAssignLead={onAssignLead}
              onViewLeads={onViewLeads}
            />
          ))}
        </div>
      )}
    </>
  )
}

export interface TeamHierarchyViewProps {
  members: CrmUserProfile[]
  viewerId: string
  expandedNodes: Record<string, boolean>
  onToggleExpand: (id: string) => void
  leadCounts: Record<string, number>
  canTransfer: boolean
  onEdit: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onTransfer: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onAssignLead: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onViewLeads: (agent: CrmUserProfile) => void
}

export default function TeamHierarchyView({
  members,
  viewerId,
  expandedNodes,
  onToggleExpand,
  leadCounts,
  canTransfer,
  onEdit,
  onTransfer,
  onAssignLead,
  onViewLeads,
}: TeamHierarchyViewProps) {
  const roots = getHierarchyRoots(viewerId, members)

  return (
    <div className="divide-y divide-gray-200">
      {roots.map((member) => (
        <TeamHierarchyNode
          key={member.id}
          member={member}
          allMembers={members}
          depth={0}
          expandedNodes={expandedNodes}
          onToggleExpand={onToggleExpand}
          leadCounts={leadCounts}
          canTransfer={canTransfer}
          onEdit={onEdit}
          onTransfer={onTransfer}
          onAssignLead={onAssignLead}
          onViewLeads={onViewLeads}
        />
      ))}
    </div>
  )
}
