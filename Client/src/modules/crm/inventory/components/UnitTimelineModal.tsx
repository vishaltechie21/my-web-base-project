import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import UnitTimeline from './UnitTimeline'
import { unitTimelineService } from '@crm/inventory/api/unitTimelineService'
import { Modal } from '@shared/components/ui'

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
    <Modal
      isOpen
      onClose={onClose}
      title={<>Unit Timeline {eventCount !== null && ( <span className="text-sm font-normal text-primary-light ml-2"> ({eventCount} {eventCount === 1 ? 'event' : 'events'}) </span> )}</>}
      subtitle={plotNumber ? <>Unit: {plotNumber} {unitTitle && ` - ${unitTitle}`}</> : undefined}
      icon="fas fa-history"
      size="xl"
    >
      <div>
        <UnitTimeline
          plotId={plotId}
          plotNumber={plotNumber}
          hideHeader={true}
          plotStatus={plotStatus}
        />
      </div>
    </Modal>
  )

  return createPortal(modalContent, document.body)
}

