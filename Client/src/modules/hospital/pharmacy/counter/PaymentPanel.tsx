/** Totals, how it is paid, and the button that saves the bill. */
import { QRCodeSVG } from 'qrcode.react';
import { Button, FormField, Input } from '@shared/components/ui';
import { selectOnFocus } from '@shared/utils/selectOnFocus';
import { upiLink, usePrintFormat } from '@shared/print';
import { formatMoney, toNumber } from '../components/pharmacyFormat';
import { isRegistered, paidAmount, SPLIT_METHODS, type CounterBill, type PayMode } from './bill';
import type { PricedCart } from './cart';

const MODES: Array<{ value: PayMode; label: string; icon: string }> = [
  { value: 'cash', label: 'Cash', icon: 'fa-solid fa-money-bill-wave' },
  { value: 'upi', label: 'UPI', icon: 'fa-solid fa-qrcode' },
  { value: 'card', label: 'Card', icon: 'fa-solid fa-credit-card' },
  { value: 'split', label: 'Split', icon: 'fa-solid fa-table-columns' },
  { value: 'credit', label: 'Pay later', icon: 'fa-solid fa-book' },
];
const SPLIT_LABELS = { cash: 'Cash', upi: 'UPI', card: 'Card' };

export default function PaymentPanel({
  bill,
  cart,
  problem,
  saving,
  onChange,
  onSave,
}: {
  bill: CounterBill;
  cart: PricedCart;
  problem: string | null;
  saving: boolean;
  onChange: (changes: Partial<CounterBill>) => void;
  onSave: () => void;
}) {
  const format = usePrintFormat('hospital_receipt');
  const upiAmount = bill.payMode === 'upi' ? cart.total : bill.payMode === 'split' ? toNumber(bill.split.upi) : 0;
  const left = cart.total - paidAmount(bill, cart.total);
  const change = toNumber(bill.tendered) - cart.total;
  const row = (label: string, value: string) => (
    <div className="flex justify-between text-xs text-neutral-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );

  return (
    <section aria-label="Payment" className="space-y-3 rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs">
      <dl className="space-y-1">
        {row('MRP total', formatMoney(cart.gross))}
        <div className="flex items-center justify-between text-xs text-neutral-600">
          <dt>Bill discount</dt>
          <dd className="flex items-center gap-2">
            {cart.discount > 0 && <span className="tabular-nums">-{formatMoney(cart.discount)}</span>}
            <Input
              type="number"
              min={0}
              max={100}
              step="any"
              trailing="%"
              aria-label="Bill discount percent"
              className="h-7! w-20! py-0!"
              value={bill.discount}
              onChange={(event) => onChange({ discount: event.target.value })}
            />
          </dd>
        </div>
        {row('GST included', formatMoney(cart.tax))}
        {cart.roundOff !== 0 && row('Round off', formatMoney(cart.roundOff))}
        <div className="flex items-baseline justify-between border-t border-neutral-200 pt-1.5">
          <dt className="text-sm font-bold text-neutral-900">To pay</dt>
          <dd className="text-2xl font-bold tabular-nums text-primary">{formatMoney(cart.total)}</dd>
        </div>
      </dl>

      <div role="group" aria-label="Paid by" className="grid grid-cols-5 gap-1">
        {MODES.map(({ value, label, icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={bill.payMode === value}
            disabled={value === 'credit' && !isRegistered(bill)}
            title={value === 'credit' && !isRegistered(bill) ? 'Choose a registered patient first' : undefined}
            onClick={() => onChange({ payMode: value })}
            className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              bill.payMode === value ? 'border-primary bg-primary-50 text-primary-800' : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            <i className={icon} aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {bill.payMode === 'cash' && (
        <div className="grid grid-cols-2 items-end gap-2">
          <FormField label="Cash received">
            <Input type="number" min={0} step="any" inputMode="decimal" placeholder="Optional" value={bill.tendered} onChange={(event) => onChange({ tendered: event.target.value })} />
          </FormField>
          <p className="pb-1.5 text-right text-xs text-neutral-600">
            Give back <strong className="block text-base tabular-nums text-neutral-900">{formatMoney(Math.max(0, change))}</strong>
          </p>
        </div>
      )}
      {bill.payMode === 'split' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {SPLIT_METHODS.map((method) => (
              <FormField key={method} label={SPLIT_LABELS[method]}>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={bill.split[method]}
                  // An empty box takes whatever is still to be paid.
                  onFocus={(event) => {
                    if (!bill.split[method] && left > 0) onChange({ split: { ...bill.split, [method]: String(left) } });
                    selectOnFocus(event);
                  }}
                  onChange={(event) => onChange({ split: { ...bill.split, [method]: event.target.value } })}
                />
              </FormField>
            ))}
          </div>
          {left > 0 && (
            <p className="text-xs font-semibold text-amber-700">
              {formatMoney(left)} {isRegistered(bill) ? 'will be pending in the patient’s account' : 'still to collect'}
            </p>
          )}
        </>
      )}
      {bill.payMode === 'credit' && (
        <p className="text-xs text-neutral-600">{formatMoney(cart.total)} will be pending in the patient’s account.</p>
      )}
      {upiAmount > 0 &&
        (format.upiId ? (
          <div className="flex items-center gap-3 rounded-lg border border-neutral-200 p-2">
            <QRCodeSVG value={upiLink(format.upiId, format.name, upiAmount, 'Pharmacy bill')} size={112} marginSize={1} />
            <p className="text-xs text-neutral-600">
              Ask the customer to scan and pay <strong className="text-neutral-900">{formatMoney(upiAmount)}</strong>. Check that the money has arrived before saving.
            </p>
          </div>
        ) : (
          <p className="text-[11px] text-neutral-500">To show a UPI code here, an administrator can add the UPI ID in Print Formats, under Pharmacy Receipt.</p>
        ))}
      {(bill.payMode === 'upi' || bill.payMode === 'card' || bill.payMode === 'split') && (
        <FormField label="Reference no.">
          <Input value={bill.reference} maxLength={80} placeholder="Optional" autoComplete="off" onChange={(event) => onChange({ reference: event.target.value })} />
        </FormField>
      )}

      {problem && cart.lines.length > 0 && <p role="alert" className="text-xs font-semibold text-rose-700">{problem}</p>}
      <Button size="lg" className="w-full" icon="fa-solid fa-check" loading={saving} disabled={Boolean(problem)} onClick={onSave}>
        Save bill (F9)
      </Button>
    </section>
  );
}
