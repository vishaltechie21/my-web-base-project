/** One paper: read it, print it, and take the next step. */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import { Alert, Button, DataTable, FormField, Input, Modal, ModalActions, type DataTableColumn } from '@shared/components/ui';
import { StatusDotCell } from '@shared/components/workbench';
import { factoryApi } from '@shared/api/factoryApi';
import { PrintSheet, sectionClass, usePrintFormat } from '@shared/print';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatDate, formatMoney, todayInputValue } from '@shared/utils/formatters';
import type { DocumentKindKey, FactoryDocument, FactoryDocumentLine } from '../factoryTypes';
import { useDocument, useDocumentAction, useFactoryAccess, useFactorySetup } from '../factoryQueries';
import ArticleTables from './ArticleTables';
import { documentLink, documentStatus, nextLink } from './documentLinks';
import WorkOrderProgress from './WorkOrderProgress';

function lineColumns(document: FactoryDocument, isOrder: boolean, isCount: boolean, hasRate: boolean, rateClass: string): DataTableColumn<FactoryDocumentLine>[] {
  const { items, lines } = document;
  const has = (key: keyof FactoryDocumentLine) => lines.some((line) => line[key]);
  const changeOf = (line: FactoryDocumentLine) =>
    document.movements
      .filter((move) => !move.is_reversal && move.item_id === line.item_id && move.lot === (line.lot ?? ''))
      .reduce((sum, move) => sum + move.qty, 0);
  return [
    {
      key: 'item',
      header: 'Material',
      isTitle: true,
      cell: ({ item_id }) => <><strong>{items[item_id]?.name}</strong><span className="block text-[11px] text-neutral-500">{items[item_id]?.code}</span></>,
    },
    ...(has('lot') ? [{ key: 'lot', header: 'Lot', cell: ({ lot }: FactoryDocumentLine) => lot ?? '' }] : []),
    { key: 'qty', header: isCount ? 'Counted' : 'Quantity', align: 'right', cell: ({ item_id, qty }) => `${formatCount(qty)} ${items[item_id]?.unit ?? ''}` },
    ...(isCount ? [{ key: 'change', header: 'Change', align: 'right' as const, cell: (line: FactoryDocumentLine) => { const change = changeOf(line); return change === 0 ? 'Same' : `${change > 0 ? '+' : ''}${formatCount(change)}`; } }] : []),
    ...(isOrder ? [{ key: 'done', header: 'Received', align: 'right' as const, cell: ({ done }: FactoryDocumentLine) => formatCount(done) }] : []),
    ...(has('rejected') ? [{ key: 'rejected', header: 'Rejected', align: 'right' as const, cell: ({ rejected, reject_reason }: FactoryDocumentLine) => rejected ? <>{formatCount(rejected)}<span className="block text-[11px] text-neutral-500">{reject_reason}</span></> : '' }] : []),
    ...(hasRate
      ? [
          { key: 'rate', header: 'Rate', align: 'right' as const, className: rateClass, headerClassName: rateClass, cell: ({ rate }: FactoryDocumentLine) => formatMoney(rate) },
          { key: 'amount', header: 'Amount', align: 'right' as const, className: rateClass, headerClassName: rateClass, cell: ({ qty, rate = 0 }: FactoryDocumentLine) => formatMoney(qty * rate) },
        ]
      : []),
  ];
}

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
  const { settings, documents } = useFactorySetup();
  const access = useFactoryAccess();
  const format = usePrintFormat('factory_document');
  const definition = documents[kind];
  const query = useDocument(kind, id);
  const document = query.data;
  const [reason, setReason] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState<string | null>(null);

  const update = useDocumentAction(kind, (body: object) => factoryApi.updateDocument(kind, id, { ...body, version: document?.version }));
  const cancel = useDocumentAction(kind, (why: string) => factoryApi.cancelDocument(kind, id, why));
  const isBusy = update.isPending || cancel.isPending;
  const problem = query.error ?? cancel.error ?? update.error;

  const maySave = access.may(definition.permission);
  const isOpenOrder = definition.isOrder && document?.status === 'open';
  // Closed by hand before everything came, so it can be opened again.
  const isClosedShort = definition.isOrder && document?.status === 'done' && document.progress < 100;
  const isCount = definition.lineColumns.includes('counted');
  const hasRate = definition.lineColumns.includes('rate') && document?.total_amount !== undefined;
  const rateClass = sectionClass(format, 'rates');
  const isArticles = definition.itemKind === 'article';
  // What can be made from this order, such as a receipt from a purchase order.
  const next = (Object.keys(documents) as DocumentKindKey[]).find((key) => documents[key].parent === kind);
  const fields = [
    ...(definition.facts ?? []).filter(({ key, isNumber }) => !isNumber && key !== 'articles' && key !== 'order_no').map(({ key, label }) => ({ key, label, type: 'text' })),
    ...definition.fields, ...(settings?.fields[kind] ?? []),
  ].filter(({ key }) => document?.data[key]);
  const status = document && documentStatus({ ...document, is_late: isOpenOrder && Boolean(document.due_date && document.due_date < todayInputValue()) });

  const change = (body: object, message: string) =>
    update.mutate(body, {
      onSuccess: () => {
        toast.success(message);
        setDueDate(null);
      },
    });

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={document ? `${definition.label} ${document.doc_no}` : definition.label}
      subtitle={status && <StatusDotCell label={status.label} tone={status.tone} />}
      footer={
        document && reason === null && (
          <ModalActions>
            {access.manage && document.status !== 'cancelled' && (
              <Button variant="danger" size="sm" className="sm:mr-auto" disabled={isBusy} onClick={() => setReason('')}>Cancel this {definition.label.toLowerCase()}</Button>
            )}
            <Button variant="secondary" size="sm" icon="fa-solid fa-print" onClick={() => window.print()}>Print</Button>
            {maySave && !isCount && !definition.needsParent && <Button variant="secondary" size="sm" icon="fa-solid fa-copy" onClick={() => onCopy(document)}>Copy</Button>}
            {maySave && isOpenOrder && <Button variant="secondary" size="sm" loading={update.isPending} onClick={() => change({ status: 'done' }, 'Order closed')}>Close order</Button>}
            {maySave && isClosedShort && <Button variant="secondary" size="sm" loading={update.isPending} onClick={() => change({ status: 'open' }, 'Order opened again')}>Open again</Button>}
            {next && isOpenOrder && access.may(documents[next].permission) && <Button size="sm" onClick={() => navigate(nextLink(next, id))}>{documents[next].fromParentLabel}</Button>}
          </ModalActions>
        )
      }
    >
      {problem && <Alert className="mb-3">{errorMessage(problem)}</Alert>}
      {query.isPending && <Loader embedded />}
      {document && reason !== null && (
        <form
          className="mb-3 space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            cancel.mutate(reason, { onSuccess: () => { toast.success(`${document.doc_no} cancelled`); setReason(null); } });
          }}
        >
          <FormField label="Why is it cancelled?" required hint={definition.isOrder ? undefined : 'Its stock changes are taken back'}>
            <Input autoFocus required maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" disabled={isBusy} onClick={() => setReason(null)}>Keep it</Button>
            <Button variant="danger" size="sm" type="submit" loading={cancel.isPending}>Cancel {document.doc_no}</Button>
          </div>
        </form>
      )}
      {document && (
        <PrintSheet format={format} title={definition.label} reference={<>{document.doc_no}<br />{formatDate(document.doc_date)}</>} screen="content">
          <dl className="mb-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4 [&_dd]:font-semibold [&_dd]:text-neutral-900 [&_dt]:text-neutral-500">
            {document.party && <div><dt>{definition.party === 'supplier' ? 'Supplier' : 'Customer'}</dt><dd>{document.party}{document.party_gstin && <span className="block font-normal text-neutral-500">GSTIN {document.party_gstin}</span>}</dd></div>}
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
                      <Input type="date" aria-label={definition.dueLabel} min={document.doc_date} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
                      <Button size="xs" loading={update.isPending} onClick={() => change({ due_date: dueDate || null }, 'Date changed')}>Save</Button>
                    </span>
                  )}
                </dd>
              </div>
            )}
            {document.place && <div><dt>Store</dt><dd>{document.place}</dd></div>}
            {document.parent && <div><dt>Against</dt><dd><Link className="text-primary" to={documentLink(document.parent.kind, document.parent.id)}>{document.parent.doc_no}</Link></dd></div>}
            {fields.map(({ key, label, type }) => (
              <div key={key} className={key === 'notes' ? sectionClass(format, 'notes') : undefined}><dt>{label}</dt><dd>{type === 'date' ? formatDate(String(document.data[key])) : document.data[key]}</dd></div>
            ))}
            {Number(document.data.pay_amount) > 0 && <div className={rateClass}><dt>Wages</dt><dd>{formatMoney(Number(document.data.pay_amount))}</dd></div>}
            {document.created_by_name && <div className="print-hide"><dt>Entered by</dt><dd>{document.created_by_name}</dd></div>}
          </dl>
          {document.status === 'cancelled' && <Alert tone="warning" className="mb-3">Cancelled: {document.data.cancel_reason}</Alert>}
          {isArticles ? (
            <ArticleTables document={document} hasRate={hasRate} rateClass={rateClass} />
          ) : (
            <DataTable<FactoryDocumentLine & { id: number }>
              data={document.lines.map((line) => ({ ...line, id: line.line }))}
              columns={lineColumns(document, definition.isOrder, isCount, hasRate, rateClass)}
              showHeader={false}
              showSearch={false}
              defaultItemsPerPage={500}
            />
          )}
          {kind === 'work_order' && <WorkOrderProgress order={document} />}
          {hasRate && (
            <p className={`mt-2 text-right text-sm tabular-nums ${rateClass}`}>Total before GST <strong className="ml-3">{formatMoney(document.total_amount)}</strong></p>
          )}
          {document.children.length > 0 && (
            <div className="print-hide mt-3 text-xs">
              <p className="font-semibold text-neutral-600">{next && documents[next].plural}</p>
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
