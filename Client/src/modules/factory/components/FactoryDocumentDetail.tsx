/** One paper: read it, print it, and take the next step. */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import { Alert, Button, Input, Modal, ModalActions } from '@shared/components/ui';
import { StatusDotCell } from '@shared/components/workbench';
import { factoryApi } from '@shared/api/factoryApi';
import { PrintSheet, sectionClass, usePrintFormat } from '@shared/print';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatDate, formatMoney, todayInputValue } from '@shared/utils/formatters';
import type { DocumentKindKey, FactoryDocument } from '../factoryTypes';
import { lastDueDate } from '../documentDraft';
import { useDocument, useDocumentAction, useFactoryAccess, useFactorySetup, useKindFields } from '../factoryQueries';
import ArticleTables from './ArticleTables';
import BillDialog from './BillDialog';
import CancelForm from './CancelForm';
import { documentLink, documentStatus, nextLink } from './documentLinks';
import JobWorkTables from './JobWorkTables';
import LabelDialog from './LabelDialog';
import MaterialLines from './MaterialLines';
import PaperTools from './PaperTools';
import WageSheetTable from './WageSheetTable';
import WorkOrderProgress from './WorkOrderProgress';

const PRINT_TITLES: Partial<Record<DocumentKindKey, string>> = { jobwork_out: 'Delivery challan for job work', dispatch: 'Packing list' };
/** Facts for the lists, which a paper has in its lines or as the paper it is against. */
const SHOWN_ELSEWHERE = new Set(['articles', 'order_no', 'sent_no']);

export default function FactoryDocumentDetail({
  kind,
  id,
  onClose,
  onCopy,
}: {
  kind: DocumentKindKey;
  id: string;
  onClose: () => void;
  onCopy: (source: FactoryDocument) => void;
}) {
  const navigate = useNavigate();
  const { documents } = useFactorySetup();
  const kindFields = useKindFields(kind);
  const access = useFactoryAccess();
  const format = usePrintFormat('factory_document');
  const definition = documents[kind];
  const query = useDocument(kind, id);
  const document = query.data;
  const [isCancelling, setIsCancelling] = useState(false);
  const [screen, setScreen] = useState<'paper' | 'bill' | 'labels'>('paper');
  const [dueDate, setDueDate] = useState<string | null>(null);

  const update = useDocumentAction(kind, (body: object) => factoryApi.updateDocument(kind, id, { ...body, version: document?.version }));
  const cancel = useDocumentAction(kind, (why: string) => factoryApi.cancelDocument(kind, id, why));
  const isBusy = update.isPending || cancel.isPending;
  const problem = query.error ?? cancel.error ?? update.error;

  const maySave = access.may(definition.permission);
  const isOpenOrder = definition.isOrder && document?.status === 'open';
  // Closed by hand before everything came, so it can be opened again.
  const isClosedShort = definition.isOrder && document?.status === 'done' && document.progress < 100;
  const hasRate = definition.lineColumns.includes('rate') && document?.total_amount !== undefined;
  const rateClass = sectionClass(format, 'rates');
  const { itemKind } = definition;
  // These two are different every time, so they are always filled in afresh.
  const isCopyable = (itemKind === 'material' || itemKind === 'article') && !definition.lineColumns.includes('counted') && !definition.needsParent;
  const jobWorker = document?.job_worker;
  const billLabel = definition.bill?.label.toLowerCase();
  const canComeBack = kind === 'dispatch' && document?.status === 'done' && document.progress < 100;
  // What can be made from this order, such as a receipt from a purchase order.
  const next = (Object.keys(documents) as DocumentKindKey[]).filter((key) => documents[key].parent === kind);
  const fields = [
    ...(definition.facts ?? []).filter(({ key, isNumber }) => !isNumber && !SHOWN_ELSEWHERE.has(key) && !(key === 'job_worker' && jobWorker)).map(({ key, label }) => ({ key, label, type: 'text' })),
    ...kindFields,
  ].filter(({ key }) => document?.data[key]);
  // Left out for people who may not see prices. Free goods have no bill.
  const hasBill = definition.bill !== undefined && document?.status === 'done' && (Boolean(document.bill) || (document.bill === null && Number(document.total_amount) > 0));
  const status = document && documentStatus({ ...document, is_late: isOpenOrder && Boolean(document.due_date && document.due_date < todayInputValue()), is_unbilled: hasBill && !document.bill });

  const change = (body: object, message: string) =>
    update.mutate(body, {
      onSuccess: () => {
        toast.success(message);
        setDueDate(null);
      },
    });

  // Instead of the paper, not over it: only one of them can be printed.
  if (document && screen === 'bill') return <BillDialog document={document} onClose={() => setScreen('paper')} />;
  if (document && screen === 'labels') return <LabelDialog document={document} onClose={() => setScreen('paper')} />;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={document ? `${definition.label} ${document.doc_no}` : definition.label}
      subtitle={status && <StatusDotCell label={status.label} tone={status.tone} />}
      footer={
        document && !isCancelling && (
          <ModalActions>
            {access.manage && document.status !== 'cancelled' && !document.bill && (
              <Button variant="danger" size="sm" className="sm:mr-auto" disabled={isBusy} onClick={() => setIsCancelling(true)}>Cancel this {definition.label.toLowerCase()}</Button>
            )}
            <Button variant="secondary" size="sm" icon="fa-solid fa-print" onClick={() => window.print()}>Print</Button>
            {maySave && isCopyable && <Button variant="secondary" size="sm" icon="fa-solid fa-copy" onClick={() => onCopy(document)}>Copy</Button>}
            {maySave && isOpenOrder && !definition.closesItself && <Button variant="secondary" size="sm" loading={update.isPending} onClick={() => change({ status: 'done' }, 'Order closed')}>Close order</Button>}
            {maySave && isClosedShort && <Button variant="secondary" size="sm" loading={update.isPending} onClick={() => change({ status: 'open' }, 'Order opened again')}>Open again</Button>}
            {hasBill && (document.bill || access.dispatch) && (
              <Button size="sm" variant={document.bill ? 'secondary' : 'primary'} icon="fa-solid fa-file-invoice" onClick={() => setScreen('bill')}>{document.bill ? `Open ${billLabel}` : `Make ${billLabel}`}</Button>
            )}
            {(isOpenOrder || canComeBack) && next.filter((key) => access.may(documents[key].permission)).map((key) => (
              <Button key={key} size="sm" onClick={() => navigate(nextLink(key, id))}>{documents[key].fromParentLabel}</Button>
            ))}
          </ModalActions>
        )
      }
    >
      {problem && <Alert className="mb-3">{errorMessage(problem)}</Alert>}
      {query.isPending && <Loader embedded />}
      {document && isCancelling && (
        <CancelForm
          name={document.doc_no}
          hint={itemKind === 'worker' ? 'The payment and salary entries are taken back, and its days are open again' : definition.isOrder && !definition.closesItself ? undefined : 'Its stock changes are taken back'}
          isBusy={isBusy}
          onClose={() => setIsCancelling(false)}
          onCancel={(reason) => cancel.mutate(reason, { onSuccess: () => { toast.success(`${document.doc_no} cancelled`); setIsCancelling(false); } })}
        />
      )}
      {document && !isCancelling && <PaperTools document={document} onLabels={() => setScreen('labels')} />}
      {document && (
        <PrintSheet format={format} title={PRINT_TITLES[kind] ?? definition.label} reference={<>{document.doc_no}<br />{formatDate(document.doc_date)}</>} screen="content">
          <dl className="mb-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4 [&_dd]:font-semibold [&_dd]:text-neutral-900 [&_dt]:text-neutral-500">
            {/* A job worker must not read who our customer is. */}
            {document.party && itemKind !== 'both' && <div><dt>{definition.party === 'supplier' ? 'Supplier' : 'Customer'}</dt><dd>{document.party}{document.party_gstin && <span className="block font-normal text-neutral-500">GSTIN {document.party_gstin}</span>}</dd></div>}
            {jobWorker && (
              <div>
                <dt>Job worker</dt>
                <dd>
                  {jobWorker.name}
                  {[jobWorker.gstin && `GSTIN ${jobWorker.gstin}`, jobWorker.address, jobWorker.phone].filter(Boolean).map((line) => <span key={line} className="block font-normal text-neutral-500">{line}</span>)}
                </dd>
              </div>
            )}
            <div><dt>Date</dt><dd>{formatDate(document.doc_date)}</dd></div>
            {definition.dueLabel && (
              <div>
                <dt>{definition.dueLabel}</dt>
                <dd>
                  {dueDate === null ? (
                    <>
                      {formatDate(document.due_date)}
                      {maySave && isOpenOrder && <button type="button" className="print-hide ml-2 cursor-pointer font-semibold text-primary" onClick={() => setDueDate(document.due_date ?? '')}>Change</button>}
                    </>
                  ) : (
                    <span className="print-hide flex gap-1">
                      <Input type="date" aria-label={definition.dueLabel} min={document.doc_date} max={lastDueDate(document.doc_date, definition)} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
                      <Button size="xs" loading={update.isPending} onClick={() => change({ due_date: dueDate || null }, 'Date changed')}>Save</Button>
                    </span>
                  )}
                </dd>
              </div>
            )}
            {document.bill && <div className={rateClass}><dt>{definition.bill?.label}</dt><dd>{definition.bill?.type === 'purchase_invoice' ? document.bill.reference_no : document.bill.no}, {formatMoney(document.bill.total)}</dd></div>}
            {document.place && <div><dt>Store</dt><dd>{document.place}</dd></div>}
            {document.parent && <div><dt>Against</dt><dd><Link className="text-primary" to={documentLink(document.parent.kind, document.parent.id)}>{document.parent.doc_no}</Link></dd></div>}
            {fields.map(({ key, label, type }) => (
              <div key={key} className={key === 'notes' ? sectionClass(format, 'notes') : undefined}><dt>{label}</dt><dd>{type === 'date' ? formatDate(String(document.data[key])) : document.data[key]}</dd></div>
            ))}
            {Number(document.data.pay_amount) > 0 && <div className={rateClass}><dt>Wages</dt><dd>{formatMoney(Number(document.data.pay_amount))}</dd></div>}
            {document.created_by_name && <div className="print-hide"><dt>Entered by</dt><dd>{document.created_by_name}</dd></div>}
          </dl>
          {document.status === 'cancelled' && <Alert tone="warning" className="mb-3">Cancelled: {document.data.cancel_reason}</Alert>}
          {itemKind === 'article' && <ArticleTables document={document} hasRate={hasRate} rateClass={rateClass} />}
          {itemKind === 'both' && <JobWorkTables document={document} hasRate={hasRate} rateClass={rateClass} />}
          {itemKind === 'worker' && <WageSheetTable sheet={document} />}
          {itemKind === 'material' && <MaterialLines document={document} definition={definition} hasRate={hasRate} rateClass={rateClass} />}
          {kind === 'work_order' && <WorkOrderProgress order={document} />}
          {hasRate && (
            <p className={`mt-2 text-right text-sm tabular-nums ${rateClass}`}>{definition.amountLabel ?? 'Total before GST'} <strong className="ml-3">{formatMoney(document.total_amount)}</strong></p>
          )}
          {document.children.length > 0 && (
            <div className="print-hide mt-3 text-xs">
              <p className="font-semibold text-neutral-600">{next.length === 1 ? documents[next[0]].plural : 'Entered so far'}</p>
              <ul className="mt-1 flex flex-wrap gap-2">
                {document.children.map((child) => (
                  <li key={child.id}>
                    <Link to={documentLink(child.kind, child.id)} className={`inline-block rounded-md border border-neutral-200 px-2 py-1 ${child.status === 'cancelled' ? 'text-neutral-400 line-through' : 'text-primary'}`}>
                      {child.doc_no}, {formatDate(child.doc_date)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </PrintSheet>
      )}
    </Modal>
  );
}
