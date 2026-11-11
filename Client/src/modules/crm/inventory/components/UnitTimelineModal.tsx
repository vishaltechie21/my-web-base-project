import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import UnitTimeline from './UnitTimeline'
import { unitTimelineService } from '@crm/inventory/api/unitTimelineService'

interface UnitTimelineModalProps {
  isOpen: boolean
  onClose: () => void
  plotId: string
  plotNumber?: string
  unitTitle?: string
  plotStatus?: string
}

export default function UnitTimelineModal({
  isOpen,
  onClose,
  plotId,
  plotNumber,
  unitTitle,
  plotStatus
}: UnitTimelineModalProps) {
  const [eventCount, setEventCount] = useState<number | null>(null)

  useEffect(() => {
    if (isOpen && plotId) {
      const loadEventCount = async () => {
        try {
          const events = await unitTimelineService.getUnitTimelineEvents(plotId)
          setEventCount(events.length)
        } catch (error) {
          console.error('Error loading event count:', error)
          setEventCount(null)
        }
      }
      void loadEventCount()
    }
  }, [isOpen, plotId])

  if (!isOpen) return null

  const modalContent = (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity cursor-pointer"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full transform transition-all max-h-[90vh] flex flex-col">
        
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <i className="fas fa-history"></i>
                Unit Timeline
                {eventCount !== null && (
                  <span className="text-sm font-normal text-primary-light ml-2">
                    ({eventCount} {eventCount === 1 ? 'event' : 'events'})
                  </span>
                )}
              </h2>
              {plotNumber && (
                <p className="text-primary-light text-sm mt-1">
                  Unit: {plotNumber}
                  {unitTitle && ` - ${unitTitle}`}
                </p>
              )}
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors cursor-pointer"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <div className="flex-1 overflow-y-auto p-6">
          <UnitTimeline
            plotId={plotId}
            plotNumber={plotNumber}
            hideHeader={true}
            plotStatus={plotStatus}
          />
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}

