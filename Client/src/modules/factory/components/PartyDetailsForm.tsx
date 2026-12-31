/** GSTIN, state and address of a supplier or customer: what a bill needs. Kept in Accounts. */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Button, FormField, FormGrid, Input, Select } from '@shared/components/ui';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import type { Party, PartyType } from '../factoryTypes';
import { useFactorySetup, useRefreshFactory, useSetupUpdate } from '../factoryQueries';

const LISTS = { supplier: 'suppliers', customer: 'customers' } as const;

export default function PartyDetailsForm({ type, party, onClose }: { type: PartyType; party: Party; onClose: () => void }) {
  const { states } = useFactorySetup();
  const updateSetup = useSetupUpdate();
  const refresh = useRefreshFactory();
  const [values, setValues] = useState({ gstin: party.gstin ?? '', state_code: party.state_code ?? '', address: party.address ?? '', phone: party.phone ?? '' });
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value }));
  // The first two numbers of a GSTIN are the state.
  const stateCode = values.gstin.length >= 2 ? values.gstin.slice(0, 2) : values.state_code;

  const save = useMutation({
    mutationFn: () => factoryApi.saveParty(type, party.id, { ...values, state_code: stateCode }),
    onSuccess: (saved) => {
      toast.success(`${saved.name} saved`);
      const list = LISTS[type];
      updateSetup((setup) => ({ ...setup, [list]: setup[list].map((entry) => (entry.id === saved.id ? saved : entry)) }));
      void refresh();
      onClose();
    },
  });

  return (
    <div className="mb-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <p className="mb-2 text-xs font-semibold text-neutral-800">{party.name}</p>
      {save.isError && <Alert className="mb-2">{errorMessage(save.error)}</Alert>}
      <FormGrid columns={2}>
        <FormField label="GSTIN" hint="Leave empty if they have none"><Input autoFocus maxLength={15} className="uppercase" value={values.gstin} onChange={set('gstin')} /></FormField>
        <FormField label="State">
          <Select disabled={values.gstin !== ''} value={stateCode} options={[{ value: '', label: 'Choose' }, ...states.map(({ code, name }) => ({ value: code, label: `${name} (${code})` }))]} onChange={set('state_code')} />
        </FormField>
        <FormField label="Address"><Input maxLength={300} value={values.address} onChange={set('address')} /></FormField>
        <FormField label="Phone"><Input type="tel" maxLength={20} value={values.phone} onChange={set('phone')} /></FormField>
      </FormGrid>
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="secondary" size="sm" disabled={save.isPending} onClick={onClose}>Back</Button>
        <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save details</Button>
      </div>
    </div>
  );
}
