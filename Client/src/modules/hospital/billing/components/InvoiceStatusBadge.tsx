import StatusBadge from '@shared/components/ui/StatusBadge';
import type { HmsPaymentStatus } from '@hospital/types';
import { PAYMENT_STATUS_LABELS } from './billingFormat';

interface BadgeConfig {
  /** StatusBadge has no "green" tone, so paid borrows the emerald `completed` key. */
  status?: string;
  tone?: string;
  label: string;
}

const STATUS_CONFIG: Record<HmsPaymentStatus, BadgeConfig> = {
  paid: { status: 'completed', label: PAYMENT_STATUS_LABELS.paid },
  partial: { tone: 'amber', label: PAYMENT_STATUS_LABELS.partial },
  unpaid: { tone: 'rose', label: PAYMENT_STATUS_LABELS.unpaid },
  cancelled: { tone: 'neutral', label: PAYMENT_STATUS_LABELS.cancelled },
  refunded: { tone: 'purple', label: PAYMENT_STATUS_LABELS.refunded },
};

export interface InvoiceStatusBadgeProps {
  status: HmsPaymentStatus | string | null | undefined;
  size?: 'sm' | 'md';
  className?: string;
}

/** Payment-status pill with the tones the billing module standardises on. */
export default function InvoiceStatusBadge({
  status,
  size = 'sm',
  className = '',
}: InvoiceStatusBadgeProps) {
  const config = STATUS_CONFIG[status as HmsPaymentStatus] ?? {
    tone: 'neutral',
    label: status ? String(status) : 'Unknown',
  };

  return (
    <StatusBadge
      status={config.status}
      tone={config.tone}
      label={config.label}
      size={size}
      className={className}
    />
  );
}
