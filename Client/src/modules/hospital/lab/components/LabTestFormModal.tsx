/** Create / edit a test with the values it reports, or a package of tests. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { usePermissions } from '@core/auth/permissions-context';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
import FormField from '@shared/components/ui/FormField';
import { Form } from '@shared/components/ui/FormLayout';
import { Checkbox, Input, Select, Textarea } from '@shared/components/ui/Input';
import { FormSurfaceContext } from '@shared/components/ui/form-surface';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { labTestSchema } from '@hospital/shared/validation/schemas';
import type { HmsLabTest } from '@hospital/types';
import { draftOf, draftProblem, emptyParameter, parameterFrom } from '../parameterDraft';
import { isPackage, useLabTests } from '../useLabTests';
import { errorMessage, toNumber } from './labFormat';
import LabTestPicker from './LabTestPicker';
import ParameterRows from './ParameterRows';

export interface LabTestFormModalProps {
  /** Null creates a new test. */
  test: HmsLabTest | null;
  onClose: () => void;
}

const FORM_ID = 'lab-test-form';

/** The list does not carry the values of each test, so an edit loads them first. */
export default function LabTestFormModal({ test, onClose }: LabTestFormModalProps) {
  const { data, error } = useQuery({
    queryKey: ['hms-lab-test', test?.id],
    queryFn: () => hospitalLabApi.getTest(test!.id),
    enabled: Boolean(test),
    gcTime: 0,
  });
  if (test && !data) {
    return (
      <Modal isOpen onClose={onClose} title={test.name} icon="fa-solid fa-microscope">
        <p className="py-6 text-center text-xs text-neutral-500">{error ? errorMessage(error) : 'Loading...'}</p>
      </Modal>
    );
  }
  return <LabTestForm test={data ?? null} onClose={onClose} />;
}

function LabTestForm({ test, onClose }: LabTestFormModalProps) {
  const { tests, refresh } = useLabTests();
  const mayReview = usePermissions().hasPermission('approve_hospital_lab_reports');
  const [form, setForm] = useState({
    name: test?.name ?? '',
    code: test?.code ?? '',
    category: test?.category ?? '',
    sample_type: test?.sample_type ?? '',
    method: test?.method ?? '',
    description: test?.description ?? '',
    // The ready list has no prices, so 0 there means nobody has set one.
    price: test && !(test.needs_review && Number(test.price) === 0) ? String(test.price) : '',
    turnaround_hours: String(test?.turnaround_hours ?? 24),
    is_active: test?.is_active !== false,
  });
  const [asPackage, setAsPackage] = useState(test ? isPackage(test) : false);
  const [members, setMembers] = useState<string[]>(test?.package_test_ids ?? []);
  const [parameters, setParameters] = useState(
    () => (test?.parameters?.length ? test.parameters.map(draftOf) : [emptyParameter()]),
  );
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  const update = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }));
  const validation = useFormValidation(labTestSchema, {
    'test-name': form.name,
    'test-code': form.code,
    'test-price': form.price,
    'test-turnaround': form.turnaround_hours,
  });

  const save = async () => {
    if (saving || !validation.validate()) return;
    // A test with one value is usually named after it.
    const values = parameters.map((row) =>
      parameters.length === 1 && !row.name.trim() ? { ...row, name: form.name.trim() } : row,
    );
    const problem = asPackage
      ? members.length === 0
        ? 'Add the tests of this package'
        : null
      : draftProblem(values);
    if (problem) {
      toast.error(problem, { toastId: 'form-invalid' });
      return;
    }

    const body: Partial<HmsLabTest> = {
      ...form,
      price: toNumber(form.price),
      turnaround_hours: toNumber(form.turnaround_hours),
      package_test_ids: asPackage ? members : [],
      parameters: asPackage ? [] : values.map(parameterFrom),
      ...(checked && { needs_review: false }),
    };
    setSaving(true);
    try {
      await (test ? hospitalLabApi.updateTest(test.id, body) : hospitalLabApi.createTest(body));
      toast.success(`${form.name.trim()} saved`);
      void refresh();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
      setSaving(false);
    }
  };

  const known = (key: 'category' | 'sample_type') =>
    [...new Set(tests.flatMap((entry) => entry[key] ?? []))].sort();

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={test ? test.name : asPackage ? 'New package' : 'New test'}
      icon="fa-solid fa-microscope"
      size="xl"
      disableDismiss={saving}
      closeOnBackdrop={false}
      footer={<FormActions formId={FORM_ID} submitLabel="Save" onCancel={onClose} saving={saving} />}
    >
      <Form unstyled id={FORM_ID} errors={validation.errors} onSubmit={() => void save()} className="space-y-3">
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          <FormField label="Name" required htmlFor="test-name">
            <Input id="test-name" value={form.name} onChange={(e) => update({ name: e.target.value })} placeholder="e.g. Complete Blood Count" autoFocus />
          </FormField>
          <FormField label="This is a" htmlFor="test-kind">
            <Select id="test-kind" value={asPackage ? 'package' : 'test'} onChange={(e) => setAsPackage(e.target.value === 'package')}>
              <option value="test">Test</option>
              <option value="package">Package of tests</option>
            </Select>
          </FormField>
          <FormField label="Price (₹)" required htmlFor="test-price">
            <Input id="test-price" inputMode="decimal" value={form.price} onChange={(e) => update({ price: e.target.value })} placeholder="0.00" />
          </FormField>
          <FormField label="Code" htmlFor="test-code">
            <Input id="test-code" value={form.code} onChange={(e) => update({ code: e.target.value })} placeholder="e.g. CBC" />
          </FormField>
          <FormField label="Category" htmlFor="test-category">
            <Input id="test-category" list="lab-categories" value={form.category} onChange={(e) => update({ category: e.target.value })} placeholder="e.g. Haematology" />
          </FormField>
          <FormField label="Report ready in (hours)" required htmlFor="test-turnaround">
            <Input id="test-turnaround" inputMode="numeric" value={form.turnaround_hours} onChange={(e) => update({ turnaround_hours: e.target.value })} />
          </FormField>
          {!asPackage && (
            <>
              <FormField label="Sample" htmlFor="test-sample">
                <Input id="test-sample" list="lab-samples" value={form.sample_type} onChange={(e) => update({ sample_type: e.target.value })} placeholder="e.g. Whole blood (EDTA)" />
              </FormField>
              <FormField label="Method" htmlFor="test-method">
                <Input id="test-method" value={form.method} onChange={(e) => update({ method: e.target.value })} placeholder="Printed on the report" />
              </FormField>
            </>
          )}
          <FormField label="Note for the lab" htmlFor="test-description" className="sm:col-span-2">
            <Textarea id="test-description" rows={1} value={form.description} onChange={(e) => update({ description: e.target.value })} placeholder="e.g. Fasting sample" />
          </FormField>
        </div>
        <datalist id="lab-categories">{known('category').map((value) => <option key={value} value={value} />)}</datalist>
        <datalist id="lab-samples">{known('sample_type').map((value) => <option key={value} value={value} />)}</datalist>

        <FormSurfaceContext.Provider value="dialog">
          <section className="space-y-2 border-t border-neutral-200 pt-3">
            <h3 className="text-xs font-bold text-neutral-800">{asPackage ? 'Tests in this package' : 'Values on the report'}</h3>
            {asPackage ? (
              <LabTestPicker id="package-tests" value={members} onChange={setMembers} singlesOnly />
            ) : (
              <ParameterRows rows={parameters} onChange={setParameters} disabled={saving} />
            )}
          </section>
        </FormSurfaceContext.Provider>

        <div className="space-y-2 border-t border-neutral-200 pt-3">
          <Checkbox checked={form.is_active} onChange={(e) => update({ is_active: e.target.checked })} label="Active: can be ordered" />
          {test?.needs_review && (
            <Checkbox
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              disabled={!mayReview}
              label="I have checked the values and normal ranges for our lab"
              description={mayReview ? 'The test can be ordered once this is ticked and saved.' : 'Only the pathologist can tick this. You can still set the price.'}
            />
          )}
        </div>
      </Form>
    </Modal>
  );
}
