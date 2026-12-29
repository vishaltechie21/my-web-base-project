import { useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Checkbox, Form, FormField, FormGrid, Input, Modal, Select, Textarea } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { errorMessage } from '@shared/utils/errorMessage';
import { ASSET_CONDITIONS, hrmsAssetApi } from '../api/assetService';
import type { HrmsAsset, HrmsAssetCondition } from '../types';

export interface EmployeeOption {
  id: string;
  name: string;
  department?: string | null;
}

export default function AssignReturnModal({
  mode,
  asset,
  employees,
  organizationId,
  onDone,
  onClose,
}: {
  mode: 'assign' | 'return';
  asset: HrmsAsset;
  employees: EmployeeOption[];
  organizationId?: string | null;
  onDone: () => void;
  onClose: () => void;
}) {
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? '');
  const [expectedReturn, setExpectedReturn] = useState('');
  const [condition, setCondition] = useState<HrmsAssetCondition>(asset.condition ?? 'good');
  const [accessories, setAccessories] = useState('');
  const [ackRequired, setAckRequired] = useState(true);
  const [isLost, setIsLost] = useState(false);
  const [damageAmount, setDamageAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const accList = accessories.split(',').map((s) => s.trim()).filter(Boolean);
      if (mode === 'assign') {
        if (!employeeId) {
          toast.error('Select an employee');
          setSaving(false);
          return;
        }
        await hrmsAssetApi.assignAsset(
          asset.id,
          {
            employee_id: employeeId,
            expected_return_date: expectedReturn || null,
            issued_condition: condition,
            accessories_issued: accList,
            ack_required: ackRequired,
            notes,
          },
          organizationId,
        );
        toast.success(`Assigned ${asset.asset_tag}`);
      } else {
        await hrmsAssetApi.returnAsset(
          asset.id,
          {
            return_condition: condition,
            accessories_returned: accList,
            is_lost: isLost,
            damage_amount: Number(damageAmount) || 0,
            return_notes: notes,
          },
          organizationId,
        );
        toast.success(isLost ? 'Marked as lost' : `Returned ${asset.asset_tag}`);
      }
      onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={mode === 'assign' ? `Assign ${asset.asset_tag}` : `Return ${asset.asset_tag}`}
      subtitle={asset.name}
      icon={mode === 'assign' ? 'fa-solid fa-user-check' : 'fa-solid fa-rotate-left'}
      footer={
        <FormActions
          formId="hrms-assign-return-form"
          submitLabel={mode === 'assign' ? 'Assign Asset' : isLost ? 'Mark Lost' : 'Confirm Return'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form id="hrms-assign-return-form" onSubmit={submit}>
        <FormGrid columns={2}>
          {mode === 'assign' ? (
            <>
              <FormField label="Employee" required className="sm:col-span-2">
                <Select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  options={employees.map((emp) => ({
                    value: emp.id,
                    label: `${emp.name}${emp.department ? ` (${emp.department})` : ''}`,
                  }))}
                />
              </FormField>
              <FormField label="Expected Return Date">
                <Input type="date" value={expectedReturn} onChange={(e) => setExpectedReturn(e.target.value)} />
              </FormField>
              <FormField label="Issued Condition">
                <Select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as HrmsAssetCondition)}
                  options={ASSET_CONDITIONS.map((c) => ({ value: c, label: c }))}
                />
              </FormField>
              <FormField label="Accessories (comma separated)" className="sm:col-span-2">
                <Input value={accessories} onChange={(e) => setAccessories(e.target.value)} placeholder="Charger, Bag, Mouse" />
              </FormField>
              <div className="sm:col-span-2">
                <Checkbox
                  checked={ackRequired}
                  onChange={(e) => setAckRequired(e.target.checked)}
                  label="Require employee acknowledgement in Self Service (My Assets)"
                />
              </div>
            </>
          ) : (
            <>
              <FormField label="Return Condition">
                <Select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as HrmsAssetCondition)}
                  options={ASSET_CONDITIONS.map((c) => ({ value: c, label: c }))}
                />
              </FormField>
              <FormField label="Damage / Recovery Charge (₹)">
                <Input type="number" min={0} step="0.01" value={damageAmount} onChange={(e) => setDamageAmount(e.target.value)} placeholder="0" />
              </FormField>
              <FormField label="Accessories Returned" className="sm:col-span-2">
                <Input value={accessories} onChange={(e) => setAccessories(e.target.value)} placeholder="Charger, Bag, Mouse" />
              </FormField>
              <div className="sm:col-span-2">
                <Checkbox
                  checked={isLost}
                  onChange={(e) => setIsLost(e.target.checked)}
                  label="Report this asset as lost (cannot be returned)"
                />
              </div>
            </>
          )}
          <FormField label="Notes" className="sm:col-span-2">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </FormGrid>
      </Form>
    </Modal>
  );
}
