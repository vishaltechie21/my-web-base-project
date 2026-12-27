import React from 'react'
import type { CrmUserProfile } from '@shared/types/user'
import { Button, Modal, ModalActions } from '@shared/components/ui'

interface Lead {
  id: string
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  phone?: string | null
  mobile?: string | null
  company?: string | null
  [key: string]: unknown
}

interface LeadAssignmentModalProps {
  user: CrmUserProfile
  leads: Lead[]
  onClose: () => void
  onAssignLead: (leadId: string) => void
}

export default function LeadAssignmentModal({
  user,
  leads,
  onClose,
  onAssignLead
}: LeadAssignmentModalProps) {
  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Assign Lead"
      subtitle={<>Assigning lead to {user.name}</>}
      size="lg"
      footer={
          <ModalActions>
            <Button variant="secondary" onClick={onClose}>Close</Button>
          </ModalActions>
      }
    >
        <div>
          {leads.length === 0 ? (
            <div className="text-center py-12">
              <i className="fas fa-tasks text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No unassigned leads available</p>
            </div>
          ) : (
            <div className="space-y-4">
              {leads.map((lead) => (
                <div key={lead.id} className="border border-neutral-200 rounded-lg p-4 hover:bg-neutral-100 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-800">{lead.full_name || lead.first_name || lead.last_name || 'Unnamed Lead'}</h3>
                      <p className="text-sm text-neutral-500">{lead.email || 'No email'}</p>
                      <p className="text-sm text-neutral-500">{lead.phone || lead.mobile || 'No phone'}</p>
                      <p className="text-sm text-neutral-500">{lead.company || 'No company'}</p>
                    </div>
                    <button
                      onClick={() => onAssignLead(lead.id)}
                      className="px-4 py-2 bg-warning text-white text-sm font-medium rounded-md hover:bg-warning-dark transition-colors"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
    </Modal>
  )
}
