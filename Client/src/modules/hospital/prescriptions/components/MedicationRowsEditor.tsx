import { emptyMedicationRow, type MedicationRow } from './medicationRows';

const FORM_OPTIONS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Drops',
  'Ointment',
  'Inhaler',
  'Sachet',
];
const FREQUENCY_OPTIONS = [
  'OD (once a day)',
  'BD (twice a day)',
  'TDS (three times a day)',
  'QID (four times a day)',
  'HS (at bedtime)',
  'SOS (when required)',
  'STAT (immediately)',
];
const ROUTE_OPTIONS = [
  'Oral',
  'Intravenous',
  'Intramuscular',
  'Subcutaneous',
  'Topical',
  'Sublingual',
  'Inhalation',
  'Ophthalmic',
];

const INPUT_CLASS =
  'w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

interface MedicationRowsEditorProps {
  rows: MedicationRow[];
  onChange: (rows: MedicationRow[]) => void;
  disabled?: boolean;
}

export default function MedicationRowsEditor({
  rows,
  onChange,
  disabled = false,
}: MedicationRowsEditorProps) {
  const patchRow = (index: number, changes: Partial<MedicationRow>) => {
    onChange(rows.map((row, idx) => (idx === index ? { ...row, ...changes } : row)));
  };

  return (
    <div>
      <datalist id="medication-form-options">
        {FORM_OPTIONS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <datalist id="medication-frequency-options">
        {FREQUENCY_OPTIONS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <datalist id="medication-route-options">
        {ROUTE_OPTIONS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>

      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">
            Medications
          </h3>
          <p className="text-[11px] text-neutral-400">At least one medication is required.</p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...rows, emptyMedicationRow()])}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 cursor-pointer disabled:opacity-50"
        >
          <i className="fa-solid fa-plus text-[9px]" aria-hidden="true" />
          <span>Add medication</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {rows.map((row, index) => (
          <div
            key={row.key}
            className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-2.5 sm:p-3"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-primary text-white text-[10px] font-bold">
                {index + 1}
              </span>
              <button
                type="button"
                disabled={disabled || rows.length === 1}
                onClick={() => onChange(rows.filter((_, idx) => idx !== index))}
                aria-label={`Remove medication ${index + 1}`}
                title={rows.length === 1 ? 'A prescription needs at least one medication' : 'Remove'}
                className="h-6 w-6 rounded-md text-neutral-400 hover:text-rose-600 hover:bg-white cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <i className="fa-solid fa-trash-can text-[10px]" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              <label className="col-span-2 lg:col-span-2 flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">
                  Drug name <span className="text-error">*</span>
                </span>
                <input
                  type="text"
                  value={row.drug_name}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { drug_name: e.target.value })}
                  placeholder="e.g. Amoxicillin"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Strength</span>
                <input
                  type="text"
                  value={row.strength}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { strength: e.target.value })}
                  placeholder="500 mg"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Form</span>
                <input
                  type="text"
                  list="medication-form-options"
                  value={row.form}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { form: e.target.value })}
                  placeholder="Tablet"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Dosage</span>
                <input
                  type="text"
                  value={row.dosage}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { dosage: e.target.value })}
                  placeholder="1 tablet"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Frequency</span>
                <input
                  type="text"
                  list="medication-frequency-options"
                  value={row.frequency}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { frequency: e.target.value })}
                  placeholder="BD (twice a day)"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Route</span>
                <input
                  type="text"
                  list="medication-route-options"
                  value={row.route}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { route: e.target.value })}
                  placeholder="Oral"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Duration (days)</span>
                <input
                  type="number"
                  min={0}
                  value={row.duration_days}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { duration_days: e.target.value })}
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Quantity</span>
                <input
                  type="number"
                  min={0}
                  value={row.quantity}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { quantity: e.target.value })}
                  className={INPUT_CLASS}
                />
              </label>

              <label className="col-span-2 lg:col-span-4 flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-neutral-700">Instructions</span>
                <input
                  type="text"
                  value={row.instructions}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { instructions: e.target.value })}
                  placeholder="e.g. After food, with plenty of water"
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
