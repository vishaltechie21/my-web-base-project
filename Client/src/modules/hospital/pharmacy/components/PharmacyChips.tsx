/** Small presentational pieces shared by the pharmacy pages. */
import StatusBadge from '@shared/components/ui/StatusBadge';
import type { HmsMovementType, HmsStockStatus } from '@hospital/types';
import {
  expiryMeta,
  formatDate,
  formatSignedQuantity,
  movementTypeMeta,
  stockStatusMeta,
} from './pharmacyFormat';

export interface StockStatusBadgeProps {
  status: HmsStockStatus | string | null | undefined;
  size?: 'sm' | 'md';
}

export function StockStatusBadge({ status, size = 'sm' }: StockStatusBadgeProps) {
  const meta = stockStatusMeta(status);
  return <StatusBadge tone={meta.tone} label={meta.label} size={size} />;
}

export interface ExpiryChipProps {
  expiry: string | null | undefined;
  /** Shows the date alongside the countdown. */
  withDate?: boolean;
}

/** Days remaining, colour-coded by how close the batch is to expiring. */
export function ExpiryChip({ expiry, withDate = false }: ExpiryChipProps) {
  const meta = expiryMeta(expiry);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {withDate && (
        <span className="text-[11px] font-semibold text-neutral-700">{formatDate(expiry)}</span>
      )}
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.chipClass}`}
      >
        {meta.level === 'expired' && (
          <i className="fa-solid fa-triangle-exclamation text-[9px]" aria-hidden />
        )}
        {meta.label}
      </span>
    </span>
  );
}

export interface MovementTypeChipProps {
  type: HmsMovementType | string | null | undefined;
}

export function MovementTypeChip({ type }: MovementTypeChipProps) {
  const meta = movementTypeMeta(type);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.chipClass}`}
    >
      <i className={`fa-solid ${meta.icon} text-[9px]`} aria-hidden />
      {meta.label}
    </span>
  );
}

export interface SignedQuantityProps {
  quantity: number | null | undefined;
  unit?: string | null;
}

/** Stock in is green and carries a `+`; stock out is red. */
export function SignedQuantity({ quantity, unit }: SignedQuantityProps) {
  const value = Number(quantity) || 0;
  const tone =
    value > 0 ? 'text-emerald-700' : value < 0 ? 'text-rose-700' : 'text-neutral-500';
  return (
    <span className={`whitespace-nowrap font-mono text-[12px] font-bold ${tone}`}>
      {formatSignedQuantity(value)}
      {unit ? <span className="ml-1 font-sans text-[10px] font-semibold">{unit}</span> : null}
    </span>
  );
}

