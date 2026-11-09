import { useState } from 'react'
import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import { CRM_FEATURES, HRMS_FEATURES, FEATURE_DESCRIPTIONS, FEATURE_ICONS } from '@shared/utils/features'
import {
  getAvailablePermissions,
  getPermissionsForFeature,
  getRequiredFeatureForPermission,
} from '@shared/utils/permissions'
import { FEATURE_PAGES } from '@shared/config/featurePages'
import { getFeatureDisplayName } from '@shared/config/featureDisplayNames'

export interface FeaturePermissionsPanelProps {
  selectedFeatures: CRMFeature[]
  selectedPermissions: OrganizationPermission[]
  onFeaturesChange: (features: CRMFeature[]) => void
  onPermissionsChange: (permissions: OrganizationPermission[]) => void
  activeTab: 'crm' | 'hrms'
  onTabChange: (tab: 'crm' | 'hrms') => void
  showTeamActions?: boolean
  showUnitsActions?: boolean
  allowedFeatures?: CRMFeature[]
  allowedPermissions?: OrganizationPermission[]
  renderLeadsExtra?: () => React.ReactNode
  renderUnitsExtra?: () => React.ReactNode
}

export default function FeaturePermissionsPanel({
  selectedFeatures,
  selectedPermissions,
  onFeaturesChange,
  onPermissionsChange,
  activeTab,
  onTabChange,
  showTeamActions = true,
  showUnitsActions = true,
  allowedFeatures,
  allowedPermissions,
  renderLeadsExtra,
  renderUnitsExtra,
}: FeaturePermissionsPanelProps) {
  const [expandedFeatures, setExpandedFeatures] = useState<CRMFeature[]>([])
  const [isAddUserSubOpen, setIsAddUserSubOpen] = useState(false)

  const hrmsFeatureList: CRMFeature[] = HRMS_FEATURES.filter((f) => f !== 'hrms' && f !== 'personal_hrms')
  const baseFeatures = activeTab === 'crm' ? CRM_FEATURES : hrmsFeatureList
  const activeFeatures = baseFeatures.filter((f) => {
    if (!allowedFeatures) return true
    return allowedFeatures.includes(f)
  })

  const toggleFeatureExpand = (feature: CRMFeature, e: React.MouseEvent) => {
    e.stopPropagation()
    setExpandedFeatures((prev) =>
      prev.includes(feature) ? prev.filter((f) => f !== feature) : [...prev, feature]
    )
  }

  const handleFeatureToggle = (feature: CRMFeature) => {
    const isRemoving = selectedFeatures.includes(feature)
    const nextFeatures = isRemoving
      ? selectedFeatures.filter((f) => f !== feature)
      : [...selectedFeatures, feature]

    onFeaturesChange(nextFeatures)

    let featurePerms = getPermissionsForFeature(feature)
    if (allowedPermissions) {
      featurePerms = featurePerms.filter((p) => allowedPermissions.includes(p))
    }
    if (isRemoving) {
      onPermissionsChange(selectedPermissions.filter((p) => !featurePerms.includes(p)))
    } else {
      onPermissionsChange(Array.from(new Set([...selectedPermissions, ...featurePerms])))
    }
  }

  const handlePageCheckboxToggle = (feature: CRMFeature, pageId: string, checked: boolean) => {
    const pages = FEATURE_PAGES[feature] || []
    const page = pages.find((p) => p.id === pageId)
    if (!page) return

    const nextPermissions = page.toggle(selectedPermissions, checked)
    onPermissionsChange(nextPermissions)

    if (checked && !selectedFeatures.includes(feature)) {
      onFeaturesChange([...selectedFeatures, feature])
    }
  }

  const handleSelectAll = () => {
    if (activeTab === 'crm') {
      const crmPermissions = getAvailablePermissions().filter((p) => {
        const feat = getRequiredFeatureForPermission(p)
        const isFeatAllowed = feat && CRM_FEATURES.includes(feat) && (!allowedFeatures || allowedFeatures.includes(feat))
        const isPermAllowed = !allowedPermissions || allowedPermissions.includes(p)
        return isFeatAllowed && isPermAllowed
      })
      const allowedCrmFeatures = CRM_FEATURES.filter(f => !allowedFeatures || allowedFeatures.includes(f))
      onFeaturesChange(Array.from(new Set([...selectedFeatures.filter((f) => f.startsWith('hrms_')), ...allowedCrmFeatures])))
      onPermissionsChange(
        Array.from(
          new Set([
            ...selectedPermissions.filter((p) => {
              const feat = getRequiredFeatureForPermission(p)
              return !feat || !CRM_FEATURES.includes(feat)
            }),
            ...crmPermissions,
          ])
        )
      )
    } else {
      const hrmsPermissions = getAvailablePermissions().filter((p) => {
        const feat = getRequiredFeatureForPermission(p)
        const isFeatAllowed = feat && hrmsFeatureList.includes(feat) && (!allowedFeatures || allowedFeatures.includes(feat))
        const isPermAllowed = !allowedPermissions || allowedPermissions.includes(p)
        return isFeatAllowed && isPermAllowed
      })
      const allowedHrmsFeatures = hrmsFeatureList.filter(f => !allowedFeatures || allowedFeatures.includes(f))
      onFeaturesChange(
        Array.from(new Set([...selectedFeatures.filter((f) => !f.startsWith('hrms_')), ...allowedHrmsFeatures]))
      )
      onPermissionsChange(
        Array.from(
          new Set([
            ...selectedPermissions.filter((p) => {
              const feat = getRequiredFeatureForPermission(p)
              return !feat || !hrmsFeatureList.includes(feat)
            }),
            ...hrmsPermissions,
          ])
        )
      )
    }
  }

  const handleClear = () => {
    if (activeTab === 'crm') {
      onFeaturesChange(selectedFeatures.filter((f) => !CRM_FEATURES.includes(f)))
      onPermissionsChange(
        selectedPermissions.filter((p) => {
          const feat = getRequiredFeatureForPermission(p)
          return !feat || !CRM_FEATURES.includes(feat)
        })
      )
    } else {
      onFeaturesChange(selectedFeatures.filter((f) => !hrmsFeatureList.includes(f)))
      onPermissionsChange(
        selectedPermissions.filter((p) => {
          const feat = getRequiredFeatureForPermission(p)
          return !feat || !hrmsFeatureList.includes(feat)
        })
      )
    }
  }

  const togglePermission = (perm: OrganizationPermission, checked: boolean) => {
    onPermissionsChange(
      checked
        ? Array.from(new Set([...selectedPermissions, perm]))
        : selectedPermissions.filter((p) => p !== perm)
    )
  }

  return (
    <div>
      <div className="flex border-b border-gray-200 mb-6 bg-background-secondary p-1.5 rounded-lg shadow-sm border border-gray-200">
        <button
          type="button"
          onClick={() => onTabChange('crm')}
          className={`flex-1 py-2.5 px-4 font-semibold text-sm rounded-md transition-all duration-200 flex items-center justify-center gap-2 ${
            activeTab === 'crm' ? 'bg-primary text-white shadow-md' : 'text-neutral-600 hover:bg-gray-100'
          }`}
        >
          <i className="fas fa-tasks text-base"></i>
          CRM Features &amp; Permissions
        </button>
        <button
          type="button"
          onClick={() => onTabChange('hrms')}
          className={`flex-1 py-2.5 px-4 font-semibold text-sm rounded-md transition-all duration-200 flex items-center justify-center gap-2 ${
            activeTab === 'hrms' ? 'bg-primary text-white shadow-md' : 'text-neutral-600 hover:bg-gray-100'
          }`}
        >
          <i className="fas fa-user-tie text-base"></i>
          HRMS Features &amp; Permissions
        </button>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-gray-200">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-cubes w-5 h-5 mr-2 text-neutral-600"></i>
            Module Features &amp; Page Access
          </h3>
          <div className="flex gap-2">
            <button type="button" onClick={handleSelectAll} className="text-xs font-bold text-primary hover:underline">
              Select All
            </button>
            <span className="text-gray-300">|</span>
            <button type="button" onClick={handleClear} className="text-xs font-bold text-gray-500 hover:underline">
              Clear
            </button>
          </div>
        </div>

        <div className="space-y-4 max-h-[650px] overflow-y-auto pr-2">
          {activeFeatures.map((feature) => {
            const isChecked = selectedFeatures.includes(feature)
            const isExpanded = expandedFeatures.includes(feature)
            const iconClass = FEATURE_ICONS[feature] || 'fas fa-cog'
            const description = FEATURE_DESCRIPTIONS[feature] || ''
            
            const rawPages = FEATURE_PAGES[feature] || []
            const pages = rawPages.filter((page) => {
              if (!allowedPermissions) return true
              const added = page.toggle([], true)
              return added.every((p) => allowedPermissions.includes(p))
            })

            // If a feature has no visible sub-pages and is not checked (and has no extra render callbacks),
            // and allowedFeatures is present, we could still show it. Let's see if it should show.
            const hasExtra = (feature === 'leads' && renderLeadsExtra) || (feature === 'units' && renderUnitsExtra)

            return (
              <div
                key={feature}
                className={`rounded-lg border transition-all duration-200 bg-white ${isChecked ? 'border-primary' : 'border-gray-200'}`}
              >
                <div
                  onClick={() => handleFeatureToggle(feature)}
                  className="flex items-start justify-between p-3 cursor-pointer rounded-t-lg transition-colors hover:bg-gray-50"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-5 h-5 rounded border flex items-center justify-center mt-0.5 flex-shrink-0 transition-colors ${
                        isChecked ? 'bg-primary border-primary text-white' : 'border-gray-300 bg-white'
                      }`}
                    >
                      {isChecked && <i className="fas fa-check text-[10px]"></i>}
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-neutral-600 flex-shrink-0">
                      <i className={iconClass}></i>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-neutral-800">{getFeatureDisplayName(feature)}</div>
                      <div className="text-xs text-neutral-500 mt-0.5">{description}</div>
                    </div>
                  </div>
                  {(pages.length > 0 || hasExtra) && (
                    <button
                      type="button"
                      onClick={(e) => toggleFeatureExpand(feature, e)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 text-neutral-500 transition-colors"
                      title={isExpanded ? 'Collapse sub-menus' : 'Expand sub-menus'}
                    >
                      <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'} text-xs`}></i>
                    </button>
                  )}
                </div>

                {isExpanded && (pages.length > 0 || hasExtra) && (
                  <div className="border-t border-gray-100 p-4 bg-gray-50 rounded-b-lg space-y-2.5">
                    {pages.length > 0 && (
                      <>
                        <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Sub-menus &amp; Actions</div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {pages.map((page) => {
                            const isPageChecked = page.checked(selectedPermissions)
                            const isPageDisabled = page.disabled ? page.disabled(selectedPermissions) : false
                            return (
                              <label
                                key={page.id}
                                onClick={(e) => {
                                  if (isPageDisabled) {
                                    e.preventDefault()
                                    e.stopPropagation()
                                  } else {
                                    e.stopPropagation()
                                  }
                                }}
                                className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all ${
                                  isPageChecked
                                    ? 'bg-white border-primary/30 shadow-sm font-semibold text-neutral-800'
                                    : 'bg-white/50 border-gray-200 hover:bg-white hover:border-gray-300'
                                } ${isPageDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isPageChecked}
                                  disabled={isPageDisabled}
                                  onChange={(e) => handlePageCheckboxToggle(feature, page.id, e.target.checked)}
                                  className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <div className="font-semibold text-neutral-700">{page.label}</div>
                              </label>
                            )
                          })}
                        </div>
                      </>
                    )}

                    {feature === 'leads' && renderLeadsExtra && renderLeadsExtra()}
                    {feature === 'units' && renderUnitsExtra && renderUnitsExtra()}

                    {showTeamActions && feature === 'team_management' && (
                      <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
                        <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Action Access</div>
                        <div className="space-y-2.5">
                          {(() => {
                            const allowedDesignations = (
                              [
                                ['add_managers', 'Manager'],
                                ['add_agents', 'Agent'],
                                ['create_employees', 'HR'],
                              ] as const
                            ).filter(([perm]) => !allowedPermissions || allowedPermissions.includes(perm))

                            const hasAnyDesignationAllowed = allowedDesignations.length > 0

                            if (!hasAnyDesignationAllowed) return null

                            return (
                              <>
                                <label
                                  className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                    selectedPermissions.includes('add_managers') ||
                                    selectedPermissions.includes('add_agents') ||
                                    selectedPermissions.includes('create_employees')
                                      ? 'border-primary/30 shadow-sm font-semibold text-neutral-800'
                                      : 'border-gray-200 hover:border-gray-300'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <input
                                      type="checkbox"
                                      checked={
                                        selectedPermissions.includes('add_managers') ||
                                        selectedPermissions.includes('add_agents') ||
                                        selectedPermissions.includes('create_employees')
                                      }
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          onPermissionsChange(
                                            Array.from(
                                              new Set([
                                                ...selectedPermissions,
                                                ...allowedDesignations.map(([p]) => p),
                                              ])
                                            )
                                          )
                                        } else {
                                          onPermissionsChange(
                                            selectedPermissions.filter(
                                              (p) => p !== 'add_managers' && p !== 'add_agents' && p !== 'create_employees'
                                            )
                                          )
                                        }
                                      }}
                                      className="rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                    />
                                    <div className="font-semibold text-neutral-700">Add User Button</div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault()
                                      e.stopPropagation()
                                      setIsAddUserSubOpen(!isAddUserSubOpen)
                                    }}
                                    className="w-6 h-6 rounded flex items-center justify-center hover:bg-gray-100 text-neutral-500 transition-colors"
                                  >
                                    <i className={`fas fa-chevron-${isAddUserSubOpen ? 'up' : 'down'} text-[10px]`}></i>
                                  </button>
                                </label>

                                {isAddUserSubOpen && (
                                  <div className="pl-6 space-y-2">
                                    <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1">
                                      Allowed Designations
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                      {allowedDesignations.map(([perm, label]) => (
                                        <label
                                          key={perm}
                                          className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                            selectedPermissions.includes(perm)
                                              ? 'border-primary/20 shadow-sm bg-primary/5 font-semibold text-neutral-800'
                                              : 'border-gray-200 hover:border-gray-300'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={selectedPermissions.includes(perm)}
                                            onChange={(e) => togglePermission(perm, e.target.checked)}
                                            className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                          />
                                          <div className="font-semibold text-neutral-700">{label}</div>
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            )
                          })()}

                          {(
                            [
                              ['delete_managers', 'Delete Managers'],
                              ['delete_agents', 'Delete Agents'],
                              ['transfer_agents', 'Transfer Agents'],
                              ['access_team_sessions', 'Active Sessions'],
                              ['revoke_team_sessions', 'Revoke Team Sessions'],
                              ['access_performance_reports', 'Performance Reports'],
                            ] as const
                          ).filter(([perm]) => !allowedPermissions || allowedPermissions.includes(perm))
                           .map(([perm, label]) => {
                            const isRevoke = perm === 'revoke_team_sessions'
                            const disabled = isRevoke && !selectedPermissions.includes('access_team_sessions')
                            return (
                              <label
                                key={perm}
                                className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs transition-all bg-white ${
                                  disabled
                                    ? 'opacity-50 cursor-not-allowed border-gray-100'
                                    : selectedPermissions.includes(perm)
                                      ? 'border-primary/30 shadow-sm font-semibold text-neutral-800 cursor-pointer'
                                      : 'border-gray-200 hover:border-gray-300 cursor-pointer'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedPermissions.includes(perm)}
                                  disabled={disabled}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      onPermissionsChange(Array.from(new Set([...selectedPermissions, perm])))
                                    } else if (isRevoke) {
                                      onPermissionsChange(selectedPermissions.filter((p) => p !== perm))
                                    } else if (perm === 'access_team_sessions') {
                                      onPermissionsChange(
                                        selectedPermissions.filter(
                                          (p) => p !== perm && p !== 'revoke_team_sessions'
                                        )
                                      )
                                    } else {
                                      onPermissionsChange(selectedPermissions.filter((p) => p !== perm))
                                    }
                                  }}
                                  className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <div className="font-semibold text-neutral-700">{label}</div>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {showUnitsActions && feature === 'units' && (!allowedPermissions || allowedPermissions.includes('access_inventory_dashboard')) && (
                      <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
                        <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Action Access</div>
                        <label
                          className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                            selectedPermissions.includes('access_inventory_dashboard')
                              ? 'border-primary/30 shadow-sm font-semibold text-neutral-800'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selectedPermissions.includes('access_inventory_dashboard')}
                            onChange={(e) => togglePermission('access_inventory_dashboard', e.target.checked)}
                            className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                          />
                          <div>
                            <div className="font-semibold text-neutral-700">Inventory Dashboard</div>
                            <div className="text-[11px] text-neutral-500 mt-0.5 font-normal">
                              View inventory analytics and status trends for assigned projects.
                            </div>
                          </div>
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
