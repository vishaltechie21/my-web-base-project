import { useCallback, useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import { UserService } from '@shared/api/userService'
import type { CrmUserProfile } from '@shared/types/user'
import type { HierarchyVisibilityGrant } from '@shared/types/hierarchyVisibility'
import { CustomSelect } from '@shared/components/ui/CustomSelect'

interface HierarchyVisibilityGrantsPanelProps {
  /** When set, grants are scoped to this user as the viewer (Edit User mode). */
  viewerId?: string
  /** Pre-loaded org members for name resolution and pickers. Fetched internally if omitted. */
  organizationUsers?: CrmUserProfile[]
  canManage: boolean
  className?: string
  /** Compact layout for smaller containers. */
  variant?: 'default' | 'compact'
  organizationId?: string
}

function formatMemberLabel(member: CrmUserProfile): string {
  const role = member.role ? ` (${member.role})` : ''
  return `${member.name || member.email || 'Unknown'}${role}`
}

export default function HierarchyVisibilityGrantsPanel({
  viewerId,
  organizationUsers: organizationUsersProp,
  canManage,
  className = '',
  variant = 'default',
  organizationId,
}: HierarchyVisibilityGrantsPanelProps) {
  const [grants, setGrants] = useState<HierarchyVisibilityGrant[]>([])
  const [organizationUsers, setOrganizationUsers] = useState<CrmUserProfile[]>(organizationUsersProp ?? [])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [selectedViewerId, setSelectedViewerId] = useState(viewerId ?? '')
  const [selectedAnchorId, setSelectedAnchorId] = useState('')
  const [includeSubtree, setIncludeSubtree] = useState(true)
  const [notes, setNotes] = useState('')

  const effectiveViewerId = viewerId ?? selectedViewerId

  const usersById = useMemo(() => {
    const map = new Map<string, CrmUserProfile>()
    for (const user of organizationUsers) {
      map.set(user.id, user)
    }
    return map
  }, [organizationUsers])

  const resolveUserName = useCallback(
    (id: string) => {
      const user = usersById.get(id)
      return user ? formatMemberLabel(user) : `User ${id.slice(0, 8)}…`
    },
    [usersById]
  )

  const eligibleViewers = useMemo(
    () =>
      organizationUsers.filter(
        (user) =>
          user.role !== 'organization' &&
          user.role !== 'administrator' &&
          user.status !== 'inactive'
      ),
    [organizationUsers]
  )

  const anchorOptions = useMemo(() => {
    return organizationUsers.filter(
      (user) =>
        user.id !== effectiveViewerId &&
        user.role !== 'organization' &&
        user.role !== 'administrator'
    )
  }, [organizationUsers, effectiveViewerId])

  const viewerSelectOptions = useMemo(
    () => [
      { value: '', label: 'Select user who will gain visibility' },
      ...eligibleViewers.map((user) => ({
        value: user.id,
        label: formatMemberLabel(user),
      })),
    ],
    [eligibleViewers]
  )

  const anchorSelectOptions = useMemo(
    () => [
      { value: '', label: 'Select team anchor (manager or member)' },
      ...anchorOptions.map((user) => ({
        value: user.id,
        label: formatMemberLabel(user),
      })),
    ],
    [anchorOptions]
  )

  const displayedGrants = useMemo(() => {
    if (!effectiveViewerId) {
      return grants
    }
    return grants.filter((grant) => grant.viewer_id === effectiveViewerId)
  }, [grants, effectiveViewerId])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [grantsData, usersData] = await Promise.all([
        UserService.listHierarchyVisibilityGrants(organizationId),
        organizationUsersProp ? Promise.resolve(organizationUsersProp) : UserService.listUsers({ organization_id: organizationId }),
      ])
      setGrants(grantsData)
      if (!organizationUsersProp) {
        setOrganizationUsers(usersData || [])
      }
    } catch (error) {
      console.error('Failed to load hierarchy visibility grants:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Failed to load grants',
        text: error instanceof Error ? error.message : 'Could not load team visibility grants.',
      })
    } finally {
      setLoading(false)
    }
  }, [organizationUsersProp, organizationId])

  useEffect(() => {
    if (organizationUsersProp) {
      setOrganizationUsers(organizationUsersProp)
    }
  }, [organizationUsersProp])

  useEffect(() => {
    if (viewerId) {
      setSelectedViewerId(viewerId)
    }
  }, [viewerId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleAddGrant = async () => {
    if (!canManage) return

    if (!effectiveViewerId) {
      await Swal.fire({
        icon: 'warning',
        title: 'Select a viewer',
        text: 'Choose which user should receive delegated team visibility.',
      })
      return
    }

    if (!selectedAnchorId) {
      await Swal.fire({
        icon: 'warning',
        title: 'Select an anchor',
        text: 'Choose whose team this user should be able to see.',
      })
      return
    }

    if (effectiveViewerId === selectedAnchorId) {
      await Swal.fire({
        icon: 'warning',
        title: 'Invalid selection',
        text: 'Viewer and anchor must be different users.',
      })
      return
    }

    const duplicate = grants.some(
      (grant) =>
        grant.viewer_id === effectiveViewerId &&
        grant.anchor_id === selectedAnchorId
    )
    if (duplicate) {
      await Swal.fire({
        icon: 'info',
        title: 'Grant already exists',
        text: 'This visibility grant is already configured.',
      })
      return
    }

    setSaving(true)
    try {
      await UserService.createHierarchyVisibilityGrant({
        viewerId: effectiveViewerId,
        anchorId: selectedAnchorId,
        includeSubtree,
        notes: notes.trim() || null,
      }, organizationId)
      setSelectedAnchorId('')
      setNotes('')
      setIncludeSubtree(true)
      await loadData()
      await Swal.fire({
        icon: 'success',
        title: 'Grant added',
        text: 'Team visibility updated. Changes apply immediately for the viewer.',
        timer: 2000,
        showConfirmButton: false,
      })
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Failed to add grant',
        text: error instanceof Error ? error.message : 'Could not create visibility grant.',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteGrant = async (grant: HierarchyVisibilityGrant) => {
    if (!canManage) return

    const viewerLabel = resolveUserName(grant.viewer_id)
    const anchorLabel = resolveUserName(grant.anchor_id)

    const result = await Swal.fire({
      title: 'Remove visibility grant?',
      html: `<p class="text-sm text-neutral-600">${viewerLabel} will no longer see ${anchorLabel}'s${grant.include_subtree ? ' team subtree' : ' profile'}.</p>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Remove grant',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
    })

    if (!result.isConfirmed) return

    setSaving(true)
    try {
      await UserService.deleteHierarchyVisibilityGrant(grant.id, organizationId)
      await loadData()
      await Swal.fire({
        icon: 'success',
        title: 'Grant removed',
        timer: 1500,
        showConfirmButton: false,
      })
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Failed to remove grant',
        text: error instanceof Error ? error.message : 'Could not delete visibility grant.',
      })
    } finally {
      setSaving(false)
    }
  }

  const viewerUser = effectiveViewerId ? usersById.get(effectiveViewerId) : null

  return (
    <div className={`rounded-lg border border-gray-200 bg-background-secondary shadow-lg ${className}`}>
      <div className={`${variant === 'compact' ? 'p-4' : 'p-6'}`}>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-eye w-5 h-5 mr-2 text-neutral-600" aria-hidden />
            Delegated Team Visibility
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Allow users who are not supervisors to see another team&apos;s leads, attendance, leaves, and more.
            What they can <strong>do</strong> is still controlled by permissions — not by this grant.
          </p>
        </div>

        {viewerId && viewerUser && (
          <div className="mb-4 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-neutral-700">
            <span className="font-semibold text-neutral-900">Viewer:</span>{' '}
            {formatMemberLabel(viewerUser)}
          </div>
        )}

        {canManage && (
          <div className="mb-6 rounded-lg border border-neutral-200 bg-white p-4 space-y-4">
            <h3 className="text-sm font-semibold text-neutral-800">Add visibility grant</h3>

            <div className={`grid grid-cols-1 gap-4 ${viewerId ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'}`}>
              {!viewerId && (
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1 uppercase tracking-wide">
                    Viewer
                  </label>
                  <CustomSelect
                    value={selectedViewerId}
                    onChange={(val) => setSelectedViewerId(String(val))}
                    options={viewerSelectOptions}
                    placeholder="Select viewer"
                    fullWidth
                    searchable
                    listMaxHeightClass="max-h-52"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1 uppercase tracking-wide">
                  Team anchor
                </label>
                <CustomSelect
                  value={selectedAnchorId}
                  onChange={(val) => setSelectedAnchorId(String(val))}
                  options={anchorSelectOptions}
                  placeholder="Select anchor"
                  fullWidth
                  searchable
                  listMaxHeightClass="max-h-52"
                  disabled={!effectiveViewerId}
                />
                <p className="text-xs text-neutral-500 mt-1">
                  The user or manager whose team will become visible.
                </p>
              </div>

              <div className="flex flex-col justify-end">
                <label className="flex items-center gap-2 text-sm text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSubtree}
                    onChange={(e) => setIncludeSubtree(e.target.checked)}
                    className="rounded border-neutral-300 text-primary focus:ring-primary"
                  />
                  Include full subtree (all reports below anchor)
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-600 mb-1 uppercase tracking-wide">
                Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Trainer oversight for Sales Team A"
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                maxLength={200}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleAddGrant()}
                disabled={saving || loading}
                className="px-4 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-dark disabled:opacity-50 transition-colors"
              >
                {saving ? 'Saving…' : 'Add grant'}
              </button>
            </div>
          </div>
        )}

        <div>
          <h3 className="text-sm font-semibold text-neutral-800 mb-3">
            {viewerId ? 'Current grants for this user' : 'All organization grants'}
          </h3>

          {loading ? (
            <div className="flex items-center gap-2 text-sm text-neutral-500 py-6">
              <i className="fas fa-spinner fa-spin" aria-hidden />
              Loading grants…
            </div>
          ) : displayedGrants.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-8 text-center text-sm text-neutral-500">
              {viewerId
                ? 'No delegated visibility grants for this user. They only see their structural reporting team (if any).'
                : 'No delegated visibility grants configured yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-neutral-200">
              <table className="min-w-full divide-y divide-neutral-200 text-sm">
                <thead className="bg-neutral-50">
                  <tr>
                    {!viewerId && (
                      <th className="px-4 py-3 text-left font-semibold text-neutral-600">Viewer</th>
                    )}
                    <th className="px-4 py-3 text-left font-semibold text-neutral-600">Team anchor</th>
                    <th className="px-4 py-3 text-left font-semibold text-neutral-600">Scope</th>
                    <th className="px-4 py-3 text-left font-semibold text-neutral-600">Notes</th>
                    {canManage && (
                      <th className="px-4 py-3 text-right font-semibold text-neutral-600">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 bg-white">
                  {displayedGrants.map((grant) => (
                    <tr key={grant.id} className="hover:bg-neutral-50/80">
                      {!viewerId && (
                        <td className="px-4 py-3 text-neutral-800">{resolveUserName(grant.viewer_id)}</td>
                      )}
                      <td className="px-4 py-3 text-neutral-800">{resolveUserName(grant.anchor_id)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            grant.include_subtree
                              ? 'bg-primary/10 text-primary-700'
                              : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          {grant.include_subtree ? 'Anchor + subtree' : 'Anchor only'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-neutral-500 max-w-[200px] truncate">
                        {grant.notes || '—'}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteGrant(grant)}
                            disabled={saving}
                            className="text-error hover:text-error/80 text-xs font-semibold disabled:opacity-50"
                          >
                            <i className="fas fa-trash-alt mr-1" aria-hidden />
                            Remove
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {!canManage && (
          <p className="mt-4 text-xs text-neutral-500">
            Only organization owners and administrators can manage delegated team visibility.
          </p>
        )}
      </div>
    </div>
  )
}
