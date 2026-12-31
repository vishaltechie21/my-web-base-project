/** Vehicle, transport receipt and e-way bill number, often known only after the paper is saved. */
import { useState } from 'react';
import { toast } from 'react-toastify';
import { Alert, Button, FormGrid } from '@shared/components/ui';
import { factoryApi } from '@shared/api/factoryApi';
import { usePrintFormat } from '@shared/print';
import { errorMessage } from '@shared/utils/errorMessage';
import type { FactoryDocument, FieldValues } from '../factoryTypes';
import { useDocumentAction, useFactorySetup } from '../factoryQueries';
import { ewayRows } from '../ewayBill';
import FactoryFields from './FactoryFields';

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error('This browser did not allow copying. Select the text instead.');
  }
}

/** What to type on the e-way bill portal, ready to copy. */
function PortalDetails({ document }: { document: FactoryDocument }) {
  const { name, address } = usePrintFormat('factory_bill');
  const rows = ewayRows(document, { name, address });
  if (rows.length === 0) return document.kind === 'dispatch' ? <p className="mt-3 text-[11px] text-neutral-500">Make the bill first. Its details for the e-way bill are then shown here.</p> : null;
  return (
    <details className="mt-3 rounded-lg border border-neutral-200 bg-white">
      <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-neutral-800">Details for the e-way bill portal</summary>
      <div className="border-t border-neutral-200 p-3">
        <p className="mb-2 text-[11px] text-neutral-500">Make the e-way bill on the government portal with these. Then type its number above, and it is printed on the bill.</p>
        <Button className="mb-2" variant="secondary" size="xs" icon="fa-solid fa-copy" onClick={() => void copy(rows.map(({ label, value }) => `${label}: ${value}`).join('\n'), 'All details')}>Copy all</Button>
        <ul className="grid gap-x-4 text-xs sm:grid-cols-2">
          {rows.map(({ label, value }) => (
            <li key={label} className="flex items-start gap-2 border-b border-neutral-100 py-1">
              <span className="w-28 shrink-0 text-neutral-500">{label}</span>
              {value ? (
                <button type="button" className="min-w-0 flex-1 cursor-pointer text-left font-semibold break-words text-neutral-900 hover:text-primary" title="Copy" onClick={() => void copy(value, label)}>{value}</button>
              ) : (
                <span className="flex-1 text-warning-dark">Not known yet</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

export default function TransportForm({ document, onClose }: { document: FactoryDocument; onClose: () => void }) {
  const { kind, id, version } = document;
  const fields = useFactorySetup().documents[kind].fields.filter(({ canComeLater }) => canComeLater);
  const [values, setValues] = useState<FieldValues>(() => Object.fromEntries(fields.map(({ key }) => [key, document.data[key] ?? ''])));
  const save = useDocumentAction(kind, () => factoryApi.updateDocument(kind, id, { data: values, version }));
  return (
    <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      {save.isError && <Alert className="mb-2">{errorMessage(save.error)}</Alert>}
      <FormGrid columns={2}>
        <FactoryFields fields={fields} values={values} onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))} />
      </FormGrid>
      <PortalDetails document={document} />
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="secondary" size="sm" disabled={save.isPending} onClick={onClose}>Back</Button>
        <Button size="sm" loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: () => { toast.success('Transport details saved'); onClose(); } })}>Save</Button>
      </div>
    </div>
  );
}
