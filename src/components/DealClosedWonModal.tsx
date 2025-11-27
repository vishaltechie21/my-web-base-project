import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { NumberInput } from './NumberInput'
import { useFeatures } from './layout/FeatureProvider'
import { useProfile } from '../hooks/useProfile'
import { DEAL_VALUE_DIGIT_LIMIT, formatDealValueInput, isDealValueWithinLimit } from '../utils/dealValue'

const bringSwalToFront = () => {
  const container = document.querySelector('.swal2-container') as HTMLElement | null
  if (container) {
    container.style.zIndex = '10001'
  }
  const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement | null
  if (backdrop) {
    backdrop.style.zIndex = '10000'
  }
}

interface DealClosedWonModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  currentDealValue?: number | null
}

export default function DealClosedWonModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  currentDealValue
}: DealClosedWonModalProps) {
  const { hasFeature } = useFeatures()
  const hasInventoryFeature = hasFeature('inventory_management')
  const { data: profile } = useProfile()
  const [amount, setAmount] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [soldTo, setSoldTo] = useState('')
  const [soldBy, setSoldBy] = useState('')
  const [plotId, setPlotId] = useState<string | null>(null)
  const [unitDetails, setUnitDetails] = useState<{
    unitNumber: string
    projectName: string
    sectionName?: string | null
    holdBy?: string | null
    status: string
  } | null>(null)
  const [userSuggestions, setUserSuggestions] = useState<string[]>([])
  const defaultUserName = profile?.name ?? ''
  const [isSoldByValid, setIsSoldByValid] = useState(true)
  const isUserInOrg = useCallback(
    (input: string) => {
      if (!input.trim()) return true
      if (userSuggestions.length === 0) return true
      const normalized = input.trim().toLowerCase()
      return userSuggestions.some((name) => name.trim().toLowerCase() === normalized)
    },
    [userSuggestions]
  )

  useEffect(() => {
    const fetchOrganizationUsers = async () => {
      if (!profile) {
        setUserSuggestions([])
        return
      }
      const organizationScopeId =
        profile.role === 'organization'
          ? profile.id
          : profile.organization_id ?? profile.parent_id

      try {
        if (!organizationScopeId) {
          setUserSuggestions(profile.name ? [profile.name] : [])
          return
        }

        const { data, error } = await supabase
          .from('users')
          .select('id, name, organization_id')
          .eq('organization_id', organizationScopeId)
          .order('name', { ascending: true })

        if (error) {
          throw error
        }

        const uniqueNames = new Set<string>()
        if (profile.name) {
          uniqueNames.add(profile.name)
        }
        data?.forEach(user => {
          if (user?.name) {
            uniqueNames.add(user.name)
          }
        })
        setUserSuggestions(Array.from(uniqueNames))
      } catch (fetchError) {
        console.error('Error fetching organization users:', fetchError)
        setUserSuggestions(profile.name ? [profile.name] : [])
      }
    }

    void fetchOrganizationUsers()
  }, [profile])

  const loadDealDetails = useCallback(async () => {
    setIsLoadingDetails(true)
    try {
      const { data: leadData, error: leadError } = await supabase
        .from('leads')
        .select('full_name, plot_id, assigned_to, deal_stage')
        .eq('id', leadId)
        .single()

      if (leadError) {
        throw leadError
      }

      setSoldTo(leadData?.full_name || '')
      setPlotId(leadData?.plot_id || null)

      let assignedUserName = ''
      if (leadData?.assigned_to) {
        const { data: assignedUser } = await supabase
          .from('users')
          .select('name')
          .eq('id', leadData.assigned_to)
          .single()
        assignedUserName = assignedUser?.name || ''
      }

      setSoldBy(assignedUserName || defaultUserName)

      if (hasInventoryFeature && leadData?.plot_id) {
        const { data: plotRecord, error: plotError } = await supabase
          .from('plots')
          .select('plot_number, status, hold_by, project_id, block_id')
          .eq('id', leadData.plot_id)
          .single()

        if (plotError) {
          throw plotError
        }

        let projectName = 'Unknown Project'
        if (plotRecord?.project_id) {
          const { data: projectData } = await supabase
            .from('projects')
            .select('name')
            .eq('id', plotRecord.project_id)
            .single()
          if (projectData?.name) {
            projectName = projectData.name
          }
        }

        let sectionName: string | null | undefined = null
        if (plotRecord?.block_id) {
          const { data: blockData } = await supabase
            .from('blocks')
            .select('name')
            .eq('id', plotRecord.block_id)
            .single()
          sectionName = blockData?.name || null
        }

        setUnitDetails({
          unitNumber: plotRecord?.plot_number || 'N/A',
          projectName,
          sectionName,
          holdBy: plotRecord?.hold_by,
          status: plotRecord?.status || 'available'
        })

        if (plotRecord?.hold_by) {
          setSoldBy(plotRecord.hold_by)
        } else if (assignedUserName) {
          setSoldBy(assignedUserName)
        } else {
          setSoldBy(defaultUserName)
        }
      } else {
        setUnitDetails(null)
        setSoldBy(assignedUserName || defaultUserName)
      }
    } catch (error) {
      console.error('Error loading deal details:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to load deal details. Please try again.',
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setIsLoadingDetails(false)
    }
  }, [defaultUserName, hasInventoryFeature, leadId])

  useEffect(() => {
    if (isOpen) {
      // Set current deal value if it exists, otherwise empty
      setAmount(formatDealValueInput(currentDealValue?.toString() || ''))
      setSoldBy(defaultUserName)
      void loadDealDetails()
    } else {
      // Reset form state when modal closes
      setSoldTo('')
      setSoldBy(defaultUserName)
      setPlotId(null)
      setUnitDetails(null)
    }
  }, [isOpen, currentDealValue, hasInventoryFeature, defaultUserName, loadDealDetails])

  useEffect(() => {
    setIsSoldByValid(isUserInOrg(soldBy))
  }, [soldBy, userSuggestions, isUserInOrg])


  const handleSave = async () => {
    if (hasInventoryFeature && !plotId) {
      await Swal.fire({
        title: 'Unit Required',
        text: 'Please associate a unit with this deal before closing it as Won.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      await Swal.fire({
        title: 'Invalid Amount!',
        text: 'Please enter a valid amount greater than 0.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (!isDealValueWithinLimit(amount)) {
      await Swal.fire({
        title: 'Amount Too Large',
        text: `Please keep the amount within ${DEAL_VALUE_DIGIT_LIMIT} digits before the decimal point.`,
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    const isAlphaOnly = (value: string) => /^[A-Za-z\s]+$/.test(value)

    if (hasInventoryFeature && !soldTo.trim()) {
      await Swal.fire({
        title: 'Sold To Required!',
        text: 'Please enter who the unit is sold to.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (hasInventoryFeature && !isAlphaOnly(soldTo.trim())) {
      await Swal.fire({
        title: 'Letters Only',
        text: 'Sold To should contain letters only.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (hasInventoryFeature && !soldBy.trim()) {
      await Swal.fire({
        title: 'Sold By Required!',
        text: 'Please enter who sold this unit.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (hasInventoryFeature && !isAlphaOnly(soldBy.trim())) {
      await Swal.fire({
        title: 'Letters Only',
        text: 'Sold By should contain letters only.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (hasInventoryFeature && !isUserInOrg(soldBy)) {
      await Swal.fire({
        title: 'Unknown Team Member',
        text: 'Please select an agent from your organization.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      setIsSoldByValid(false)
      return
    }

    setIsSaving(true)
    try {
      // Get current deal data to track old stage
      const { data: currentLead } = await supabase
        .from('leads')
        .select('deal_stage, plot_id')
        .eq('id', leadId)
        .single()

      const oldStage = currentLead?.deal_stage || 'Not Set'
      const currentPlotId = currentLead?.plot_id

      const { error } = await supabase
        .from('leads')
        .update({
          deal_stage: 'Closed Won',
          deal_value: Number(amount),
          deal_end_date: new Date().toISOString().split('T')[0]
        })
        .eq('id', leadId)

      if (error) throw error

      let unitNumber = ''
      let projectName = ''
      let sectionName: string | null = null

      if (hasInventoryFeature && currentPlotId) {
        const { data: plotRecord, error: plotError } = await supabase
          .from('plots')
          .select('plot_number, status, hold_by, project_id, block_id')
          .eq('id', currentPlotId)
          .single()

        if (plotError) {
          throw plotError
        }

        if (plotRecord?.status === 'sold') {
          await Swal.fire({
            title: 'Unit Already Sold',
            text: `Unit ${plotRecord.plot_number} is already marked as sold.`,
            icon: 'warning',
            didOpen: bringSwalToFront
          })
        }

        const { error: updateUnitError } = await supabase
          .from('plots')
          .update({
            status: 'sold',
            sold_to: soldTo.trim(),
            sold_by: soldBy.trim(),
            hold_by: null,
            price: Number(amount),
            updated_at: new Date().toISOString()
          })
          .eq('id', currentPlotId)

        if (updateUnitError) {
          throw updateUnitError
        }

        unitNumber = plotRecord?.plot_number || ''

        if (plotRecord?.project_id) {
          const { data: projectData } = await supabase
            .from('projects')
            .select('name')
            .eq('id', plotRecord.project_id)
            .single()
          projectName = projectData?.name || ''
        }

        if (plotRecord?.block_id) {
          const { data: blockData } = await supabase
            .from('blocks')
            .select('name')
            .eq('id', plotRecord.block_id)
            .single()
          sectionName = blockData?.name || null
        }
      }

      // Get current user info for timeline event
      const savedSession = localStorage.getItem('user_session')
      let userName = 'Unknown User'
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession)
          const { data: userProfile } = await supabase
            .from('users')
            .select('name')
            .eq('id', parsed.user_id)
            .single()
          if (userProfile?.name) {
            userName = userProfile.name
          }
        } catch (e) {
          console.error('Error getting user name:', e)
        }
      }

      // Create timeline event for closing deal as Won using timelineService directly to get eventId
      try {
        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Closed Won',
          description: `Deal stage changed from "${oldStage}" to "Closed Won" by ${userName}. Final deal amount: ₹${Number(amount).toLocaleString('en-IN')}.${hasInventoryFeature ? ` Unit ${unitNumber || 'N/A'} sold to ${soldTo.trim()}.` : ''}`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Closed Won',
            field: 'deal_stage',
            changed_by: userName,
            deal_amount: Number(amount),
            deal_end_date: new Date().toISOString().split('T')[0],
            unit_number: hasInventoryFeature ? unitNumber : undefined,
            project_name: hasInventoryFeature ? projectName : undefined,
            section_name: hasInventoryFeature ? sectionName : undefined,
            sold_to: hasInventoryFeature ? soldTo.trim() : undefined,
            sold_by: hasInventoryFeature ? soldBy.trim() : undefined
          },
          priority: 'normal',
          is_private: false
        })

        // Dispatch custom event to notify timeline components to refresh
        window.dispatchEvent(new CustomEvent('timelineEventCreated', {
          detail: { leadId: leadId, eventId }
        }))

        // Add note with deal amount details
        if (eventId) {
          try {
            await timelineService.addTimelineNote({
              event_id: eventId,
              content: [
                `Deal closed successfully with final amount of ₹${Number(amount).toLocaleString('en-IN')}.`,
                hasInventoryFeature && unitNumber ? `Unit: ${unitNumber}` : null,
                hasInventoryFeature && projectName ? `Project: ${projectName}` : null,
                hasInventoryFeature && sectionName ? `Section: ${sectionName}` : null,
                hasInventoryFeature ? `Sold To: ${soldTo.trim()}` : null,
                hasInventoryFeature ? `Sold By: ${soldBy.trim()}` : null
              ]
                .filter(Boolean)
                .join('\n'),
              is_private: false
            })
          } catch (noteError) {
            console.error('Error adding timeline note:', noteError)
          }
        }
      } catch (timelineError) {
        console.error('Error creating timeline event:', timelineError)
        // Don't throw - allow the deal update to succeed even if timeline event fails
      }

      // Close modal first, then show success message
      onClose()
      onSuccess()

      // Use setTimeout to ensure modal is fully closed and removed from DOM before showing SweetAlert
      setTimeout(async () => {
        await Swal.fire({
          title: 'Congratulations!',
          html: `
            <div style="text-align: center; padding: 1rem 0;">
              <p style="font-size: 1.25rem; color: #059669; font-weight: 600; margin-bottom: 0.5rem;">
                Deal Closed Won!
              </p>
              <p style="font-size: 1.5rem; color: #047857; font-weight: bold; margin: 1rem 0;">
                ₹${Number(amount).toLocaleString('en-IN')}
              </p>
              <p style="color: #6b7280; margin-top: 1rem;">
                Your deal has been successfully closed. Great job!
              </p>
            </div>
          `,
          icon: 'success',
          iconColor: '#10b981',
          confirmButtonText: '<i class="fas fa-check-circle"></i> Awesome!',
          confirmButtonColor: '#10b981',
          timer: 5000,
          timerProgressBar: true,
          showConfirmButton: true,
          allowOutsideClick: false,
          customClass: {
            popup: 'congratulatory-popup',
            title: 'congratulatory-title',
            htmlContainer: 'congratulatory-content',
            confirmButton: 'congratulatory-button'
          },
          didOpen: () => {
            // Ensure SweetAlert appears above everything
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10001'
              container.style.animation = 'fadeInScale 0.5s ease-out'
            }
            // Also set backdrop z-index higher
            const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement
            if (backdrop) {
              backdrop.style.zIndex = '10000'
            }

            // Add custom styles for celebratory popup
            const style = document.createElement('style')
            style.textContent = `
              @keyframes fadeInScale {
                from {
                  opacity: 0;
                  transform: scale(0.8);
                }
                to {
                  opacity: 1;
                  transform: scale(1);
                }
              }
              .congratulatory-popup {
                border-radius: 20px !important;
                box-shadow: 0 20px 60px rgba(16, 185, 129, 0.3) !important;
                border: 3px solid #10b981 !important;
              }
              .congratulatory-title {
                padding-top: 1rem !important;
              }
              .congratulatory-button {
                padding: 0.75rem 2rem !important;
                font-size: 1.1rem !important;
                font-weight: 600 !important;
                border-radius: 10px !important;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3) !important;
                transition: all 0.3s ease !important;
              }
              .congratulatory-button:hover {
                transform: translateY(-2px) !important;
                box-shadow: 0 6px 16px rgba(16, 185, 129, 0.4) !important;
              }
              .swal2-icon.swal2-success {
                border-color: #10b981 !important;
              }
              .swal2-icon.swal2-success .swal2-success-ring {
                border-color: rgba(16, 185, 129, 0.3) !important;
              }
              .swal2-timer-progress-bar {
                background: linear-gradient(90deg, #10b981, #059669) !important;
              }
            `
            document.head.appendChild(style)
          }
        })
      }, 300)
    } catch (error) {
      console.error('Error updating deal:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update deal. Please try again.',
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setAmount('')
    onClose()
  }

  if (!isOpen) return null

  const renderUnitDetails = () => {
    if (!hasInventoryFeature) {
      return (
        <p className="text-sm text-neutral-500">
          Inventory module is disabled for this organization. Unit details are not required to close the deal.
        </p>
      )
    }

    if (isLoadingDetails) {
      return (
        <div className="flex items-center justify-center py-4 text-neutral-500">
          <i className="fas fa-spinner fa-spin mr-2" />
          Loading unit details...
        </div>
      )
    }

    if (!plotId || !unitDetails) {
      return (
        <div className="text-sm text-warning flex items-start gap-2">
          <i className="fas fa-info-circle text-warning mt-0.5" />
          <span>No unit is associated with this deal. Please select a unit during Negotiation before closing the deal.</span>
        </div>
      )
    }

    return (
      <div className="space-y-2 text-sm text-neutral-700">
        <p>
          <span className="font-medium text-neutral-900">Project:</span> {unitDetails.projectName}
        </p>
        <p>
          <span className="font-medium text-neutral-900">Unit:</span> {unitDetails.unitNumber}
        </p>
        {unitDetails.sectionName && (
          <p>
            <span className="font-medium text-neutral-900">Section:</span> {unitDetails.sectionName}
          </p>
        )}
        {unitDetails.holdBy && (
          <p>
            <span className="font-medium text-neutral-900">Previously Held By:</span> {unitDetails.holdBy}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={handleCancel}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-2xl mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <h2 className="text-2xl font-semibold text-neutral-800">Verify Details</h2>
          <button
            onClick={handleCancel}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {hasInventoryFeature && (
            <>
              <div className="bg-background-secondary border border-neutral-200 rounded-lg p-4 shadow-sm">
                <h3 className="text-lg font-semibold text-neutral-900 mb-3 flex items-center gap-2">
                  <i className="fas fa-building text-primary" />
                  Unit Details
                </h3>
                {renderUnitDetails()}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Sold To */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">Sold To *</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={soldTo}
                      onChange={(e) => setSoldTo(e.target.value)}
                      placeholder="Enter buyer name"
                      className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    />
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">Defaults to lead name but can be changed.</p>
                </div>

                {/* Sold By */}
                <OrgUserInput
                  label="Sold By"
                  value={soldBy}
                  onChange={setSoldBy}
                  placeholder="Enter agent/salesperson name"
                  suggestions={userSuggestions}
                  disabled={isSaving}
                  error={!isSoldByValid ? 'Please select a user from your organization' : undefined}
                  helperText="Defaults to the team member who placed the unit on hold. Update if the closing agent changed."
                />
              </div>
            </>
          )}

          {/* Amount Field */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Final Amount *</label>
            <div className="relative">
              <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <i className="fas fa-indian-rupee-sign text-neutral-500"></i>
              </div>
              <NumberInput
                value={amount}
                onChange={(e) => setAmount(formatDealValueInput(e.target.value))}
                placeholder="Enter amount"
                min="0"
                step="0.01"
                className="w-full pl-8 pr-10 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
              <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <i className="fas fa-info-circle text-neutral-400"></i>
              </div>
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              Enter the final deal amount (max {DEAL_VALUE_DIGIT_LIMIT} digits before the decimal)
            </p>
          </div>

          {/* Stage Display (Read-only) */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Stage
            </label>
            <div className="relative">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-success rounded-l-lg"></div>
              <input
                type="text"
                value="Closed Won"
                readOnly
                className="w-full pl-4 py-2 border border-neutral-300 rounded-lg bg-neutral-50 text-neutral-700 cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
          <button
            onClick={handleCancel}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={
              isSaving ||
              !amount ||
              (hasInventoryFeature && (!plotId || !soldTo.trim() || !soldBy.trim()))
            }
            className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            {isSaving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Save
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

function OrgUserInput({
  label,
  value,
  onChange,
  placeholder,
  suggestions,
  disabled,
  error,
  helperText
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  suggestions: string[]
  disabled?: boolean
  error?: string
  helperText?: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState(value || '')

  useEffect(() => {
    setQuery(value)
  }, [value])

  const filtered = suggestions
    .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 6)

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-neutral-700">
        {label} <span className="text-error">*</span>
      </label>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            onChange(e.target.value)
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setTimeout(() => setIsOpen(false), 120)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          className={`w-full px-4 py-2 border-2 rounded-lg focus:ring-2 ${
            error ? 'border-error focus:ring-error' : 'border-primary focus:ring-primary'
          }`}
        />
        {isOpen && filtered.length > 0 && (
          <div className="absolute z-50 mt-1 w-full rounded-lg border border-neutral-200 bg-white shadow-lg max-h-40 overflow-auto">
            {filtered.map((name) => (
              <button
                key={name}
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-primary/10"
                onMouseDown={(e) => {
                  e.preventDefault()
                  onChange(name)
                  setQuery(name)
                  setIsOpen(false)
                }}
              >
                <div className="font-medium text-neutral-900">{name}</div>
                <div className="text-xs text-neutral-500">Team member</div>
              </button>
            ))}
          </div>
        )}
      </div>
      {helperText && <p className="text-xs text-neutral-500">{helperText}</p>}
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  )
}