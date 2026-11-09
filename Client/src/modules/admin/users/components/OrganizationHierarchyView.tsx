import type { CrmUserProfile } from '@shared/types/user'
import { formatRoleLabel } from '@shared/utils/permissions'
import { getDirectReports, getHierarchyRoots } from '@admin/users/utils/teamHierarchy'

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
  return member.designation || formatRoleLabel(member.role)
}

export interface OrganizationHierarchyActions {
  onSelectMember: (member: CrmUserProfile) => void
  onViewAgents?: (manager: CrmUserProfile, event: React.MouseEvent) => void
  onAddAgent?: (manager: CrmUserProfile, event: React.MouseEvent) => void
  onEditManager?: (manager: CrmUserProfile, event: React.MouseEvent) => void
  onEditAgent?: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onEditMember?: (member: CrmUserProfile, event: React.MouseEvent) => void
  onDeleteManager?: (member: CrmUserProfile, event: React.MouseEvent) => void
  onDeleteAgent?: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onTransferAgent?: (agent: CrmUserProfile, event: React.MouseEvent) => void
  canDeleteManagers: boolean
  canDeleteAgents: boolean
  canTransferAgents: boolean
}

interface OrganizationHierarchyNodeProps {
  member: CrmUserProfile
  allMembers: CrmUserProfile[]
  depth: number
  showNested: boolean
  expandedNodes: Record<string, boolean>
  onToggleExpand: (id: string) => void
  selectedMemberId?: string
  actions: OrganizationHierarchyActions
}

function renderOrgActions(member: CrmUserProfile, actions: OrganizationHierarchyActions) {
  const { role } = member

  if (role === 'manager') {
    return (
      <div className="org-actions-row">
        {actions.onViewAgents && (
          <button
            type="button"
            className="org-btn org-btn-sm"
            onClick={(e) => {
              e.stopPropagation()
              actions.onViewAgents?.(member, e)
            }}
            title="View agents"
          >
            <i className="fas fa-users" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        )}
        {actions.onAddAgent && (
          <button
            type="button"
            className="org-btn org-btn-sm"
            onClick={(e) => {
              e.stopPropagation()
              actions.onAddAgent?.(member, e)
            }}
            title="Quick add agent"
          >
            <i className="fas fa-user-plus" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        )}
        {actions.onEditManager && (
          <button
            type="button"
            className="org-btn org-btn-sm"
            onClick={(e) => {
              e.stopPropagation()
              actions.onEditManager?.(member, e)
            }}
            title="Quick edit"
          >
            <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        )}
        {actions.canDeleteManagers && actions.onDeleteManager && (
          <button
            type="button"
            className="org-btn org-btn-sm org-btn-danger"
            onClick={(e) => {
              e.stopPropagation()
              actions.onDeleteManager?.(member, e)
            }}
            title="Remove"
          >
            <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        )}
      </div>
    )
  }

  if (role === 'agent') {
    return (
      <div className="org-actions-row">
        {actions.onEditAgent && (
          <button
            type="button"
            className="org-btn org-btn-sm"
            onClick={(e) => {
              e.stopPropagation()
              actions.onEditAgent?.(member, e)
            }}
            title="Quick edit"
          >
            <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        )}
        {actions.canTransferAgents && actions.onTransferAgent && (
          <button
            type="button"
            className="org-btn org-btn-sm"
            onClick={(e) => {
              e.stopPropagation()
              actions.onTransferAgent?.(member, e)
            }}
            title="Transfer"
          >
            <i className="fas fa-exchange-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        )}
        {actions.canDeleteAgents && actions.onDeleteAgent && (
          <button
            type="button"
            className="org-btn org-btn-sm org-btn-danger"
            onClick={(e) => {
              e.stopPropagation()
              actions.onDeleteAgent?.(member, e)
            }}
            title="Remove"
          >
            <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="org-actions-row">
      {actions.onEditMember && (
        <button
          type="button"
          className="org-btn org-btn-sm"
          onClick={(e) => {
            e.stopPropagation()
            actions.onEditMember?.(member, e)
          }}
          title="Edit"
        >
          <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
        </button>
      )}
      {actions.canDeleteManagers && actions.onDeleteManager && (
        <button
          type="button"
          className="org-btn org-btn-sm org-btn-danger"
          onClick={(e) => {
            e.stopPropagation()
            actions.onDeleteManager?.(member, e)
          }}
          title="Remove"
        >
          <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
        </button>
      )}
    </div>
  )
}

function OrganizationHierarchyNode({
  member,
  allMembers,
  depth,
  showNested,
  expandedNodes,
  onToggleExpand,
  selectedMemberId,
  actions,
}: OrganizationHierarchyNodeProps) {
  const children = showNested ? getDirectReports(member.id, allMembers) : []
  const isExpanded = !!expandedNodes[member.id]
  const isSelected = selectedMemberId === member.id
  const isRoot = depth === 0
  const childIndent = 48 + (depth > 0 ? depth * 34 : 0)
  const treeLineLeft = 25 + (depth > 0 ? depth * 34 : 0)

  if (isRoot) {
    return (
      <div className="org-manager-row">
        <div
          className="org-manager-header"
          style={{ backgroundColor: isSelected ? 'var(--color-primary-50)' : 'transparent' }}
          onClick={() => actions.onSelectMember(member)}
        >
          {children.length > 0 ? (
            <button
              type="button"
              className={`org-expand-btn ${isExpanded ? 'open' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                onToggleExpand(member.id)
              }}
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
          {renderOrgActions(member, actions)}
        </div>

        {children.length > 0 && isExpanded && (
          <div className="org-agents-section">
            {children.map((child) => (
              <OrganizationHierarchyNode
                key={child.id}
                member={child}
                allMembers={allMembers}
                depth={depth + 1}
                showNested={showNested}
                expandedNodes={expandedNodes}
                onToggleExpand={onToggleExpand}
                selectedMemberId={selectedMemberId}
                actions={actions}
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
        style={{
          paddingLeft: `${childIndent}px`,
          backgroundColor: isSelected ? 'var(--color-primary-50)' : 'transparent',
        }}
        onClick={() => actions.onSelectMember(member)}
      >
        <div className="org-tree-line" style={{ left: `${treeLineLeft}px` }}></div>
        {children.length > 0 ? (
          <button
            type="button"
            className={`org-expand-btn ${isExpanded ? 'open' : ''}`}
            onClick={(e) => {
              e.stopPropagation()
              onToggleExpand(member.id)
            }}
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
        {renderOrgActions(member, actions)}
      </div>

      {children.length > 0 && isExpanded && (
        <div className="org-agents-section">
          {children.map((child) => (
            <OrganizationHierarchyNode
              key={child.id}
              member={child}
              allMembers={allMembers}
              depth={depth + 1}
              showNested={showNested}
              expandedNodes={expandedNodes}
              onToggleExpand={onToggleExpand}
              selectedMemberId={selectedMemberId}
              actions={actions}
            />
          ))}
        </div>
      )}
    </>
  )
}

export interface OrganizationHierarchyViewProps {
  members: CrmUserProfile[]
  organizationId: string
  roots?: CrmUserProfile[]
  showNested?: boolean
  expandedNodes: Record<string, boolean>
  onToggleExpand: (id: string) => void
  selectedMemberId?: string
  actions: OrganizationHierarchyActions
}

export default function OrganizationHierarchyView({
  members,
  organizationId,
  roots,
  showNested = true,
  expandedNodes,
  onToggleExpand,
  selectedMemberId,
  actions,
}: OrganizationHierarchyViewProps) {
  const displayRoots = roots ?? getHierarchyRoots(organizationId, members)

  return (
    <div className="divide-y divide-gray-200">
      {displayRoots.map((member) => (
        <OrganizationHierarchyNode
          key={member.id}
          member={member}
          allMembers={members}
          depth={0}
          showNested={showNested}
          expandedNodes={expandedNodes}
          onToggleExpand={onToggleExpand}
          selectedMemberId={selectedMemberId}
          actions={actions}
        />
      ))}
    </div>
  )
}
