import { useState, useEffect } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { NumberInput } from './NumberInput'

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
  const [amount, setAmount] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (isOpen) {
      // Set current deal value if it exists, otherwise empty
      setAmount(currentDealValue?.toString() || '')
    }
  }, [isOpen, currentDealValue])

  const handleSave = async () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      await Swal.fire({
        title: 'Invalid Amount!',
        text: 'Please enter a valid amount greater than 0.',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    setIsSaving(true)
    try {
      // Get current deal data to track old stage
      const { data: currentLead } = await supabase
        .from('leads')
        .select('deal_stage')
        .eq('id', leadId)
        .single()

      const oldStage = currentLead?.deal_stage || 'Not Set'

      const { error } = await supabase
        .from('leads')
        .update({
          deal_stage: 'Closed Won',
          deal_value: Number(amount),
          deal_end_date: new Date().toISOString().split('T')[0]
        })
        .eq('id', leadId)

      if (error) throw error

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
          description: `Deal stage changed from "${oldStage}" to "Closed Won" by ${userName}. Final deal amount: ₹${Number(amount).toLocaleString('en-IN')}`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Closed Won',
            field: 'deal_stage',
            changed_by: userName,
            deal_amount: Number(amount),
            deal_end_date: new Date().toISOString().split('T')[0]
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
              content: `Deal closed successfully with final amount of ₹${Number(amount).toLocaleString('en-IN')}.`,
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
          title: '<div style="font-size: 2.5rem; margin-bottom: 1rem;">🎉</div><div style="font-size: 2rem; font-weight: bold; color: #10b981; margin-bottom: 0.5rem;">Congratulations!</div>',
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
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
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
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-md mx-4">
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
        <div className="p-6 space-y-6">
          {/* Amount Field */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Amount *
            </label>
            <div className="relative">
              <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <i className="fas fa-indian-rupee-sign text-neutral-500"></i>
              </div>
              <NumberInput
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Enter amount"
                min="0"
                step="0.01"
                className="w-full pl-8 pr-10 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
              <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <i className="fas fa-info-circle text-neutral-400"></i>
              </div>
            </div>
            <p className="mt-1 text-xs text-neutral-500">Enter the final deal amount</p>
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
            disabled={isSaving || !amount}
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