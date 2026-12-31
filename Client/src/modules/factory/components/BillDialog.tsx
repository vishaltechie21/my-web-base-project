/** The bill of a paper: shown as it will be, made, printed, and cancelled. */
import { useState } from 'react';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import { Alert, Button, FormField, FormGrid, Input, Modal, ModalActions, Select } from '@shared/components/ui';
import { factoryApi } from '@shared/api/factoryApi';
import { useDebounce } from '@shared/hooks/useDebounce';
import { usePrintFormat } from '@shared/print';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatMoney, todayInputValue } from '@shared/utils/formatters';
import type { FactoryDocument } from '../factoryTypes';
import { useBillPreview, useDocumentAction, useFactoryAccess, useFactorySetup } from '../factoryQueries';
import BillSheet from './BillSheet';
import CancelForm from './CancelForm';
import PartyDetailsForm from './PartyDetailsForm';

const COPIES = ['Original for recipient', 'Duplicate for transporter', 'Triplicate for supplier'];

export default function BillDialog({ document, onClose }: { document: FactoryDocument; onClose: () => void }) {
  const { kind, id, bill: saved, party_details: party } = document;
  const definition = useFactorySetup().documents[kind];
  const { manage } = useFactoryAccess();
  const format = usePrintFormat('factory_bill');
  const { label, type } = definition.bill!;
  const isSale = type === 'sales_invoice';
  const isSupplier = type === 'purchase_invoice';
  const [values, setValues] = useState<Record<string, string>>(isSupplier ? { bill_no: String(document.data.bill_no ?? '') } : {});
  const [copy, setCopy] = useState(COPIES[0]);
  const [isEditing, setIsEditing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const set = (key: string) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value }));

  const settled = useDebounce(values, 400);
  const preview = useBillPreview(kind, id, Object.fromEntries(Object.entries(settled).map(([key, value]) => [key, value || undefined])), !saved);
  const post = useDocumentAction(kind, (body: object) => factoryApi.postBill(kind, id, body));
  const cancel = useDocumentAction(kind, (reason: string) => factoryApi.cancelBill(kind, id, reason));
  const bill = saved ?? preview.data?.bill;
  const problems = saved ? [] : (preview.data?.problems ?? []);
  // What is on the screen must be what is saved.
  const isSettled = settled === values && !preview.isFetching && !preview.error;

  const make = () => post.mutate(values, { onSuccess: ({ bill: made }) => void toast.success(`${label} ${made?.no ?? ''} made`) });

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="full"
      title={saved ? `${label} ${isSupplier ? (saved.reference_no ?? '') : saved.no}` : `${label} for ${document.doc_no}`}
      subtitle={saved && isSupplier ? `In Accounts as ${saved.no}` : undefined}
      disableDismiss={post.isPending}
      footer={
        !isCancelling && (
          <ModalActions>
            {saved && manage && <Button variant="danger" size="sm" className="sm:mr-auto" onClick={() => setIsCancelling(true)}>Cancel this {label.toLowerCase()}</Button>}
            <Button variant="secondary" size="sm" onClick={onClose}>Back to {document.doc_no}</Button>
            {saved && !isSupplier && <Select aria-label="Copy" className="w-52!" value={copy} options={COPIES.map((value) => ({ value, label: value }))} onChange={(event) => setCopy(event.target.value)} />}
            {saved && <Button size="sm" icon="fa-solid fa-print" onClick={() => window.print()}>Print</Button>}
            {!saved && <Button size="sm" loading={post.isPending} disabled={!bill || problems.length > 0 || !isSettled || isEditing} onClick={make}>{isSupplier ? 'Save' : 'Make'} {label.toLowerCase()}{bill && `, ${formatMoney(bill.total)}`}</Button>}
          </ModalActions>
        )
      }
    >
      {(post.error ?? cancel.error ?? preview.error) && <Alert className="mb-3">{errorMessage(post.error ?? cancel.error ?? preview.error)}</Alert>}
      {isCancelling && saved && (
        <CancelForm
          name={isSupplier ? label.toLowerCase() : (saved.no ?? label)}
          hint={isSupplier ? 'Accounts takes it back' : 'Accounts takes it back. The number stays used and is listed for the CA.'}
          isBusy={cancel.isPending}
          onClose={() => setIsCancelling(false)}
          onCancel={(reason) => cancel.mutate(reason, { onSuccess: () => { toast.success(`${label} cancelled`); setIsCancelling(false); } })}
        />
      )}
      {!saved && problems.length > 0 && (
        <Alert tone="warning" className="mb-3">
          {problems.length === 1 ? problems[0] : <ul className="list-disc pl-4">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
        </Alert>
      )}
      {!saved && isEditing && party && <PartyDetailsForm type={definition.party ?? 'supplier'} party={party} onClose={() => setIsEditing(false)} />}
      {!saved && !isEditing && (
        <div className="mb-3">
          <FormGrid columns={2}>
            {isSupplier && <FormField label="Number on the bill" required><Input maxLength={40} value={values.bill_no ?? ''} onChange={set('bill_no')} /></FormField>}
            <FormField label="Date of the bill"><Input type="date" max={todayInputValue()} value={values.date ?? bill?.date ?? ''} onChange={set('date')} /></FormField>
            {isSale && <FormField label="Discount %"><Input type="number" min={0} max={99} step="any" inputMode="decimal" value={values.discount_percent ?? ''} onChange={set('discount_percent')} /></FormField>}
            {isSupplier && <FormField label="GST %" hint={kind === 'goods_receipt' ? 'Empty means as set on each material' : undefined}><Input type="number" min={0} max={100} step="any" inputMode="decimal" value={values.gst_rate ?? ''} onChange={set('gst_rate')} /></FormField>}
            {isSupplier && <FormField label="Total on the bill" hint="To check it against what came in"><Input type="number" min={0} step="any" inputMode="decimal" value={values.bill_total ?? ''} onChange={set('bill_total')} /></FormField>}
            {type !== 'credit_note' && <FormField label="Pay by"><Input type="date" min={values.date || bill?.date} value={values.due_date ?? ''} onChange={set('due_date')} /></FormField>}
          </FormGrid>
          {definition.party && party && type !== 'credit_note' && (
            <Button className="mt-2" variant="secondary" size="xs" icon="fa-solid fa-pen" onClick={() => setIsEditing(true)}>GSTIN and address of {party.name}</Button>
          )}
        </div>
      )}
      {!bill && preview.isPending && !saved && <Loader embedded />}
      {bill && (
        <div className="rounded-lg border border-neutral-200 bg-white p-3 sm:p-5">
          <BillSheet bill={bill} paper={document} format={format} copy={saved && !isSupplier ? copy : undefined} isSupplier={isSupplier} />
        </div>
      )}
    </Modal>
  );
}
