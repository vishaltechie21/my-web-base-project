import { Button, Modal, ModalActions } from '@shared/components/ui'
import { roleLabel } from '../utils/roleLabel'

/** The part of a self-registered account the administrator reviews. */
export interface ReviewedAccount {
  id: string
  name: string | null
  email: string | null
  phone?: string | null
  role?: string | null
  status?: string | null
  is_approved?: boolean | null
  created_at: string
}

export interface AccountDetailsModalProps {
  account: ReviewedAccount | null
  approving: boolean
  onApprove: (id: string) => Promise<void>
  onClose: () => void
}

/** Details of one account, with Approve while it is still waiting. */
export function AccountDetailsModal({ account, approving, onApprove, onClose }: AccountDetailsModalProps) {
  if (!account) return null

  const details = [
    ['Email', account.email],
    ['Phone', account.phone],
    ['Role', roleLabel(account.role)],
    ['Status', account.is_approved ? 'Approved' : 'Waiting for approval'],
    ['Registered', new Date(account.created_at).toLocaleDateString('en-IN')],
  ]

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={account.name || 'Account'}
      size="sm"
      footer={
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {!account.is_approved && (
            <Button loading={approving} onClick={() => void onApprove(account.id).then(onClose)}>
              Approve
            </Button>
          )}
        </ModalActions>
      }
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-neutral-500">{label}</dt>
            <dd className="break-words font-medium text-neutral-900">{value || 'Not given'}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}
