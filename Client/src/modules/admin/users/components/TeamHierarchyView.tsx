import type { CrmUserProfile } from '@shared/types/user'
import { formatRoleLabel } from '@shared/utils/permissions'
import { getDirectReports, getHierarchyRoots, canAddAgentUnderManager } from '@admin/users/utils/teamHierarchy'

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
  viewerId: string
  canAddAgents: boolean
  showNested: boolean
  depth: number
  expandedNodes: Record<string, boolean>
  onToggleExpand: (id: string) => void
  leadCounts: Record<string, number>
  onEdit: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onAddAgent: (manager: CrmUserProfile, event: React.MouseEvent) => void
  onDeleteUser: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onViewLeads: (agent: CrmUserProfile) => void
}

function TeamHierarchyNode({
  member,
  allMembers,
  viewerId,
  canAddAgents,
  showNested,
  depth,
  expandedNodes,
  onToggleExpand,
  leadCounts,
  onEdit,
  onAddAgent,
  onDeleteUser,
  onViewLeads,
}: TeamHierarchyNodeProps) {
  const children = showNested ? getDirectReports(member.id, allMembers) : []
  const isExpanded = expandedNodes[member.id] !== false
  const isRoot = depth === 0
  const childIndent = 48 + (depth > 0 ? depth * 34 : 0)
  const treeLineLeft = 25 + (depth > 0 ? depth * 34 : 0)

  // Supervisor if they have reports OR they are of role 'manager'
  const isSupervisor = children.length > 0 || member.role === 'manager'
  const showAddAgent =
    canAddAgents && canAddAgentUnderManager(viewerId, member, allMembers)

  if (isRoot) {
    return (
      <div className="org-manager-row">
        <div className="org-manager-header">
          {children.length > 0 ? (
            <button
              type="button"
              className={`org-expand-btn ${isExpanded ? 'open' : ''}`}
              onClick={() => onToggleExpand(member.id)}
              aria-label="expand"
            >
              <i className="fas fa-chevron-right" style={{ fontSize: '11px' }} aria-hidden="true"></i>
            </button>
          ) : (
            <span style={{ width: '22px', flexShrink: 0 }} />
          )}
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
            {isSupervisor ? (
              <>
                <button
                  type="button"
                  className="org-btn"
                  onClick={(e) => onEdit(member, e)}
                  title="Edit"
                >
                  <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                  <span>Edit</span>
                </button>
                {showAddAgent && (
                  <button
                    type="button"
                    className="org-btn"
                    onClick={(e) => onAddAgent(member, e)}
                    title="Add Agent"
                  >
                    <i className="fas fa-user-plus" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                    <span>Add Agent</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="org-btn"
                  onClick={() => onViewLeads(member)}
                  title={`View leads (${leadCounts[member.id] ?? 0})`}
                >
                  <i className="fas fa-list" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                  <span>View Leads ({leadCounts[member.id] ?? 0})</span>
                </button>
                <button
                  type="button"
                  className="org-btn"
                  onClick={(e) => onEdit(member, e)}
                  title="Edit"
                >
                  <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                  <span>Edit</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="org-btn org-btn-danger"
              onClick={(e) => onDeleteUser(member, e)}
              title="Delete User"
            >
              <i className="fas fa-trash-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
              <span>Delete</span>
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
                viewerId={viewerId}
                canAddAgents={canAddAgents}
                showNested={showNested}
                depth={depth + 1}
                expandedNodes={expandedNodes}
                onToggleExpand={onToggleExpand}
                leadCounts={leadCounts}
                onEdit={onEdit}
                onAddAgent={onAddAgent}
                onDeleteUser={onDeleteUser}
                onViewLeads={onViewLeads}
              />
            ))}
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
          {isSupervisor ? (
            <>
              <button
                type="button"
                className="org-btn"
                onClick={(e) => onEdit(member, e)}
                title="Edit"
              >
                <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                <span>Edit</span>
              </button>
              {showAddAgent && (
                <button
                  type="button"
                  className="org-btn"
                  onClick={(e) => onAddAgent(member, e)}
                  title="Add Agent"
                >
                  <i className="fas fa-user-plus" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                  <span>Add Agent</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="org-btn"
                onClick={() => onViewLeads(member)}
                title={`View leads (${leadCounts[member.id] ?? 0})`}
              >
                <i className="fas fa-list" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                <span>View Leads ({leadCounts[member.id] ?? 0})</span>
              </button>
              <button
                type="button"
                className="org-btn"
                onClick={(e) => onEdit(member, e)}
                title="Edit"
              >
                <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                <span>Edit</span>
              </button>
            </>
          )}
          <button
            type="button"
            className="org-btn org-btn-danger"
            onClick={(e) => onDeleteUser(member, e)}
            title="Delete User"
          >
            <i className="fas fa-trash-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
            <span>Delete</span>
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
              viewerId={viewerId}
              canAddAgents={canAddAgents}
              showNested={showNested}
              depth={depth + 1}
              expandedNodes={expandedNodes}
              onToggleExpand={onToggleExpand}
              leadCounts={leadCounts}
              onEdit={onEdit}
              onAddAgent={onAddAgent}
              onDeleteUser={onDeleteUser}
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
  roots?: CrmUserProfile[]
  showNested?: boolean
  canAddAgents?: boolean
  expandedNodes: Record<string, boolean>
  onToggleExpand: (id: string) => void
  leadCounts: Record<string, number>
  onEdit: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onAddAgent: (manager: CrmUserProfile, event: React.MouseEvent) => void
  onDeleteUser: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onViewLeads: (agent: CrmUserProfile) => void
}

export default function TeamHierarchyView({
  members,
  viewerId,
  roots,
  showNested = true,
  canAddAgents = true,
  expandedNodes,
  onToggleExpand,
  leadCounts,
  onEdit,
  onAddAgent,
  onDeleteUser,
  onViewLeads,
}: TeamHierarchyViewProps) {
  const displayRoots = roots ?? getHierarchyRoots(viewerId, members)

  return (
    <div className="divide-y divide-gray-200">
      {displayRoots.map((member) => (
        <TeamHierarchyNode
          key={member.id}
          member={member}
          allMembers={members}
          viewerId={viewerId}
          canAddAgents={canAddAgents}
          showNested={showNested}
          depth={0}
          expandedNodes={expandedNodes}
          onToggleExpand={onToggleExpand}
          leadCounts={leadCounts}
          onEdit={onEdit}
          onAddAgent={onAddAgent}
          onDeleteUser={onDeleteUser}
          onViewLeads={onViewLeads}
        />
      ))}
    </div>
  )
}
