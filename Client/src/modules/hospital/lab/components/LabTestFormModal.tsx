/** Create / edit a catalogue test. */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import FormField from '@shared/components/ui/FormField';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabTest } from '@hospital/types';
import { errorMessage, toNumber } from './labFormat';

export interface LabTestFormModalProps {
  open: boolean;
  /** Null creates a new test. */
  test: HmsLabTest | null;
  onClose: () => void;
  onSaved: () => void;
}

interface TestFormState {
  name: string;
  code: string;
  category: string;
  sample_type: string;
  description: string;
  price: string;
  turnaround_hours: string;
  reference_range: string;
  unit: string;
  is_active: boolean;
}

const EMPTY_FORM: TestFormState = {
  name: '',
  code: '',
  category: '',
  sample_type: '',
  description: '',
  price: '',
  turnaround_hours: '24',
  reference_range: '',
  unit: '',
  is_active: true,
};

const INPUT_CLASS =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

export default function LabTestFormModal({
  open,
  test,
  onClose,
  onSaved,
}: LabTestFormModalProps) {
  const [form, setForm] = useState<TestFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      test
        ? {
            name: test.name ?? '',
            code: test.code ?? '',
            category: test.category ?? '',
            sample_type: test.sample_type ?? '',
            description: test.description ?? '',
            price: test.price === null || test.price === undefined ? '' : String(test.price),
            turnaround_hours:
              test.turnaround_hours === null || test.turnaround_hours === undefined
                ? ''
                : String(test.turnaround_hours),
            reference_range: test.reference_range ?? '',
            unit: test.unit ?? '',
            is_active: test.is_active !== false,
          }
        : EMPTY_FORM,
    );
  }, [open, test]);

  const update = <K extends keyof TestFormState>(key: K, value: TestFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('A test name is required.');
      return;
    }
    const price = toNumber(form.price);
    if (price < 0) {
      setError('Price cannot be negative.');
      return;
    }
    const turnaround = toNumber(form.turnaround_hours);
    if (turnaround < 0) {
      setError('Turnaround hours cannot be negative.');
      return;
    }

    const payload: Partial<HmsLabTest> = {
      name: form.name.trim(),
      code: form.code.trim() || null,
      category: form.category.trim() || null,
      sample_type: form.sample_type.trim() || null,
      description: form.description.trim() || null,
      price,
      turnaround_hours: turnaround,
      reference_range: form.reference_range.trim() || null,
      unit: form.unit.trim() || null,
      is_active: form.is_active,
    };

    setSaving(true);
    setError(null);
    try {
      if (test) {
        await hospitalLabApi.updateTest(test.id, payload);
        toast.success(`${payload.name} updated`);
      } else {
        await hospitalLabApi.createTest(payload);
        toast.success(`${payload.name} added to the catalogue`);
      }
      onSaved();
      onClose();
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9000] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lab-test-form-title"
      onClick={() => !saving && onClose()}
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary">
              <i className="fa-solid fa-microscope text-sm" aria-hidden />
            </span>
            <h2 id="lab-test-form-title" className="text-base font-bold text-neutral-900">
              {test ? 'Edit Test' : 'Add Test'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <i className="fa-solid fa-xmark text-base" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                <i className="fa-solid fa-circle-exclamation mt-0.5 text-[11px]" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Test Name" required htmlFor="test-name" className="sm:col-span-2">
                <input
                  id="test-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="e.g. Complete Blood Count"
                  className={INPUT_CLASS}
                  required
                />
              </FormField>

              <FormField label="Code" htmlFor="test-code">
                <input
                  id="test-code"
                  type="text"
                  value={form.code}
                  onChange={(e) => update('code', e.target.value)}
                  placeholder="CBC"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Category" htmlFor="test-category">
                <input
                  id="test-category"
                  type="text"
                  value={form.category}
                  onChange={(e) => update('category', e.target.value)}
                  placeholder="Haematology"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Sample Type" htmlFor="test-sample">
                <input
                  id="test-sample"
                  type="text"
                  value={form.sample_type}
                  onChange={(e) => update('sample_type', e.target.value)}
                  placeholder="Whole blood (EDTA)"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Unit" htmlFor="test-unit" hint="Default unit for results">
                <input
                  id="test-unit"
                  type="text"
                  value={form.unit}
                  onChange={(e) => update('unit', e.target.value)}
                  placeholder="g/dL"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Price (₹)" required htmlFor="test-price">
                <input
                  id="test-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.price}
                  onChange={(e) => update('price', e.target.value)}
                  placeholder="0.00"
                  className={INPUT_CLASS}
                  required
                />
              </FormField>

              <FormField label="Turnaround (hours)" htmlFor="test-turnaround">
                <input
                  id="test-turnaround"
                  type="number"
                  min={0}
                  step="1"
                  value={form.turnaround_hours}
                  onChange={(e) => update('turnaround_hours', e.target.value)}
                  placeholder="24"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                label="Reference Range"
                htmlFor="test-range"
                className="sm:col-span-2"
                hint="Shown next to the result during entry and on the printed report"
              >
                <input
                  id="test-range"
                  type="text"
                  value={form.reference_range}
                  onChange={(e) => update('reference_range', e.target.value)}
                  placeholder="13.0 - 17.0"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Description" htmlFor="test-description" className="sm:col-span-2">
                <textarea
                  id="test-description"
                  value={form.description}
                  onChange={(e) => update('description', e.target.value)}
                  rows={2}
                  placeholder="Preparation, clinical use..."
                  className={`${INPUT_CLASS} resize-y`}
                />
              </FormField>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => update('is_active', e.target.checked)}
                className="h-4 w-4 cursor-pointer rounded border-neutral-300 text-primary focus:ring-primary/30"
              />
              <span className="text-xs font-semibold text-neutral-700">
                Active -- available when raising new lab orders
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg px-3.5 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-200/70 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:opacity-50"
            >
              <i
                className={`fa-solid ${saving ? 'fa-circle-notch fa-spin' : 'fa-check'} text-[11px]`}
                aria-hidden
              />
              {saving ? 'Saving...' : test ? 'Save Changes' : 'Add Test'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
