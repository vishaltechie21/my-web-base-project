import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { OnboardingService } from '../../services/onboardingService'
import { EmployeeService } from '../../services/employeeService'
import type { OffboardingChecklist, EmployeeOffboarding, ChecklistItem } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'

export default function Offboarding() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [checklists, setChecklists] = useState<OffboardingChecklist[]>([])
  const [activeOffboardings, setActiveOffboardings] = useState<EmployeeOffboarding[]>([])
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])

  // Role check: Only organization role can access offboarding
  if (profile && profile.role !== 'organization') {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">Only Organization role can access offboarding management.</p>
        </div>
      </div>
    )
  }

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const onboardingService = new OnboardingService(profile)
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const checklistData = await onboardingService.getOffboardingChecklists(organizationId)
          setChecklists(checklistData)

          const emps = await employeeService.getEmployeesByOrganization(organizationId)
          setEmployees(emps)

          // Load active offboardings
          const offboardings: EmployeeOffboarding[] = []
          for (const emp of emps) {
            const offboarding = await onboardingService.getEmployeeOffboarding(emp.id)
            if (offboarding) {
              offboardings.push(offboarding)
            }
          }
          setActiveOffboardings(offboardings)
        }
      } catch (error) {
        console.error('Error loading offboarding data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading offboarding data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-user-minus text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Offboarding Management</h1>
          <p className="text-neutral-600 text-lg">Manage employee offboarding process</p>
        </div>
      </div>

      {/* Active Offboardings */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Active Offboardings</h2>
        {activeOffboardings.length === 0 ? (
          <p className="text-neutral-600">No active offboardings</p>
        ) : (
          <div className="space-y-4">
            {activeOffboardings.map((offboarding) => (
              <div key={offboarding.id} className="border border-neutral-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-semibold text-neutral-900">{offboarding.user?.name}</h3>
                    <p className="text-sm text-neutral-600">
                      Exit Date: {new Date(offboarding.exit_date).toLocaleDateString()}
                    </p>
                    <p className="text-sm text-neutral-600 mt-1">{offboarding.exit_reason}</p>
                  </div>
                  <span className={`px-2 py-1 rounded text-sm ${
                    offboarding.status === 'completed' ? 'bg-success/10 text-success' :
                    offboarding.status === 'in_progress' ? 'bg-warning/10 text-warning' :
                    'bg-neutral-200 text-neutral-600'
                  }`}>
                    {offboarding.status}
                  </span>
                </div>
                <div className="space-y-2">
                  {offboarding.checklist_template?.items.map((item: ChecklistItem) => {
                    const progress = offboarding.progress[item.id]
                    return (
                      <div key={item.id} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          checked={progress?.completed || false}
                          disabled
                          className="w-4 h-4 text-primary"
                        />
                        <span className={progress?.completed ? 'line-through text-neutral-500' : 'text-neutral-900'}>
                          {item.title}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Checklists */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Offboarding Checklists</h2>
        {checklists.length === 0 ? (
          <p className="text-neutral-600">No checklists found</p>
        ) : (
          <div className="space-y-4">
            {checklists.map((checklist) => (
              <div key={checklist.id} className="border border-neutral-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold text-neutral-900">{checklist.name}</h3>
                    <p className="text-sm text-neutral-600">{checklist.items.length} items</p>
                  </div>
                  {checklist.is_default && (
                    <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm">Default</span>
                  )}
                </div>
                <div className="mt-2 space-y-1">
                  {checklist.items.slice(0, 3).map((item: ChecklistItem) => (
                    <div key={item.id} className="text-sm text-neutral-600">
                      • {item.title}
                    </div>
                  ))}
                  {checklist.items.length > 3 && (
                    <div className="text-sm text-neutral-500">+ {checklist.items.length - 3} more items</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

