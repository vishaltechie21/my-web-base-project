/** Who the bill is for: a walk-in, a registered patient, or a prescription. */
import { Alert, Button, FormField, Input } from '@shared/components/ui';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import type { HmsPrescription } from '@hospital/types';
import PrescriptionPicker from '../components/PrescriptionPicker';
import { formatDate } from '../components/pharmacyFormat';
import type { BuyerKind, CounterBill } from './bill';

const KINDS: Array<{ value: BuyerKind; label: string }> = [
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'patient', label: 'Patient' },
  { value: 'prescription', label: 'Prescription' },
];

export default function BuyerPanel({
  bill,
  needsPrescriber,
  onChange,
  onPrescription,
}: {
  bill: CounterBill;
  needsPrescriber: boolean;
  onChange: (changes: Partial<CounterBill>) => void;
  onPrescription: (prescription: HmsPrescription) => void;
}) {
  const allergies = bill.buyer === 'patient' ? bill.patient?.allergies : bill.buyer === 'prescription' ? bill.prescription?.patient_allergies : null;
  const text = (key: 'customerName' | 'customerMobile' | 'customerAddress' | 'prescriberName', label: string, required = false) => (
    <FormField label={label} required={required}>
      <Input
        value={bill[key]}
        maxLength={key === 'customerAddress' ? 200 : 100}
        inputMode={key === 'customerMobile' ? 'tel' : undefined}
        autoComplete="off"
        onChange={(event) => onChange({ [key]: event.target.value })}
      />
    </FormField>
  );

  return (
    <section aria-label="Customer" className="space-y-2.5 rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs">
      <div role="group" aria-label="Bill for" className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-100 p-0.5">
        {KINDS.map(({ value, label }) => (
          <Button key={value} size="sm" variant={bill.buyer === value ? 'primary' : 'ghost'} aria-pressed={bill.buyer === value} onClick={() => onChange({ buyer: value })}>
            {label}
          </Button>
        ))}
      </div>

      {bill.buyer === 'walk_in' && (
        <div className="grid grid-cols-2 gap-2">
          {text('customerName', 'Name', needsPrescriber)}
          {text('customerMobile', 'Mobile')}
          {needsPrescriber && text('customerAddress', 'Address')}
          {text('prescriberName', 'Doctor', needsPrescriber)}
        </div>
      )}
      {bill.buyer === 'patient' && (
        <>
          <PatientPicker value={bill.patient} onChange={(patient) => onChange({ patient })} />
          {text('prescriberName', 'Doctor', needsPrescriber)}
        </>
      )}
      {bill.buyer === 'prescription' &&
        (bill.prescription ? (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-primary-100 bg-primary-50/50 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-neutral-900">{bill.prescription.patient_name || 'Patient'}</p>
              <p className="text-[11px] text-neutral-600">
                {[bill.prescription.prescription_no, bill.prescription.doctor_name, formatDate(bill.prescription.prescribed_on)].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Button variant="ghost" size="xs" onClick={() => onChange({ prescription: null, lines: bill.lines.filter((line) => !line.prescribedAs) })}>
              Change
            </Button>
          </div>
        ) : (
          <PrescriptionPicker onPick={onPrescription} />
        ))}
      {allergies && <Alert tone="error">Allergy: {allergies}</Alert>}
    </section>
  );
}
