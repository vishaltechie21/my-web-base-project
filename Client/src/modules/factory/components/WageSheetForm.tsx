/** Closes the wages of a period: the work is already here, only days, extras and advances are typed. */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import { Alert, Button, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatDate, formatMoney, todayInputValue, toNumber } from '@shared/utils/formatters';
import type { FactoryDocument, FieldValues, WageWorker } from '../factoryTypes';
import { useDocumentAction, useKindFields, useOpenWages } from '../factoryQueries';
import { isOnSheet, wageLines, wageOf, wageProblem, wageTotals, type WageEntries, type WageEntry } from '../wageSheet';
import FactoryFields from './FactoryFields';
import WageWorkList from './WageWorkList';

const PAY_LATER = 'later';

/** Where the wages of this worker go. */
const wayOf = ({ salary_month, has_login }: WageWorker) => {
  if (salary_month) return `In the ${formatDate(salary_month, 'MMMM')} salary`;
  return has_login ? 'Paid now, no open salary' : 'Paid now';
};

export default function WageSheetForm({ onClose, onSaved }: { onClose: () => void; onSaved: (saved: FactoryDocument) => void }) {
  const formId = useId();
  const fields = useKindFields('wage_sheet');
  const [to, setTo] = useState('');
  const [accountId, setAccountId] = useState('');
  const [data, setData] = useState<FieldValues>({});
  const [entries, setEntries] = useState<WageEntries>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The same key on a retry, so nobody is paid twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const { data: wages, isPending, isPlaceholderData, error, refetch } = useOpenWages(to);
  const save = useDocumentAction('wage_sheet', (body: object) => factoryApi.createDocument('wage_sheet', body));

  const type = (id: string, key: keyof WageEntry, value: string) => setEntries((all) => ({ ...all, [id]: { ...all[id], [key]: value } }));
  const totals = wages ? wageTotals(wages, entries) : null;
  // Somebody paid by the day has nothing yet, but needs a box for the days.
  const shown = wages?.workers.filter((worker) => showsAll || worker.day_rate > 0 || isOnSheet(worker, entries[worker.id])) ?? [];
  const hidden = (wages?.workers.length ?? 0) - shown.length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!wages || !totals) return;
    const wrong = wageProblem(wages, entries) ?? (totals.paidNow > 0 && !accountId ? 'Choose what the wages are paid from' : null);
    setProblem(wrong);
    if (wrong) return;
    save.mutate(
      { request_key: requestKey, doc_date: wages.to, account_id: accountId === PAY_LATER ? null : accountId || null, data, lines: wageLines(wages, entries) },
      {
        onSuccess: (saved) => {
          toast.success(`Wages closed up to ${formatDate(saved.doc_date)}`);
          onSaved(saved);
        },
        onError: (failure) => {
          setProblem(errorMessage(failure));
          // Most often the work has changed meanwhile, so show it as it is now.
          void refetch();
        },
      },
    );
  };

  const box = (worker: WageWorker, key: 'days' | 'extra' | 'deduction', label: string, isOff = false) => (
    <label className="min-w-0">
      <span className="block text-[11px] text-neutral-500">{label}</span>
      <Input
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        className="text-right"
        disabled={isOff}
        placeholder={isOff ? '—' : ''}
        aria-label={`${label}, ${worker.name}`}
        value={entries[worker.id]?.[key] ?? ''}
        onChange={(event) => type(worker.id, key, event.target.value)}
      />
    </label>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="New wage sheet"
      size="full"
      disableDismiss={save.isPending}
      footer={
        <FormActions
          formId={formId}
          submitLabel="Close wages"
          onCancel={onClose}
          saving={save.isPending}
          disabled={!wages || isPlaceholderData}
          summary={
            totals && (
              <span className="tabular-nums">
                {totals.count} {totals.count === 1 ? 'worker' : 'workers'} · <strong className="text-sm text-neutral-900">{formatMoney(totals.net)}</strong>
                {totals.inSalary > 0 && <> ({formatMoney(totals.paidNow)} now, {formatMoney(totals.inSalary)} in salary)</>}
              </span>
            )
          }
        />
      }
    >
      {isPending && <Loader embedded />}
      {error && <Alert action={<Button variant="secondary" size="xs" onClick={() => void refetch()}>Try again</Button>}>{errorMessage(error)}</Alert>}
      {wages && (
        <Form id={formId} onSubmit={submit}>
          {problem && <Alert className="mb-2">{problem}</Alert>}
          <FormGrid columns={2}>
            <FormField label="Wages up to" required hint={`Work from ${formatDate(wages.from)}. No work can be entered up to this day afterwards.`}>
              <Input type="date" required min={wages.from} max={todayInputValue()} value={to || wages.to} onChange={(event) => setTo(event.target.value)} />
            </FormField>
            <FormField label="Paid from" required={totals!.paidNow > 0}>
              <Select
                value={accountId}
                options={[{ value: '', label: 'Choose' }, ...wages.accounts.map(({ id, name }) => ({ value: id, label: name })), { value: PAY_LATER, label: 'Not paid yet' }]}
                onChange={(event) => setAccountId(event.target.value)}
              />
            </FormField>
            <FactoryFields fields={fields} values={data} onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))} />
          </FormGrid>
          <ul className="mt-3 rounded-lg border border-neutral-200" aria-label="Workers">
            {shown.length === 0 && <li className="p-4 text-center text-xs text-neutral-500">No work with a worker&rsquo;s name in this period.</li>}
            {shown.map((worker) => {
              const entry = entries[worker.id];
              const { net } = wageOf(worker, entry);
              const work = wages.work.filter(({ worker_id }) => worker_id === worker.id);
              const isOpen = openId === worker.id;
              return (
                <li key={worker.id} className="grid grid-cols-3 items-end gap-x-2 gap-y-1.5 border-t border-neutral-100 p-2 first:border-t-0 lg:grid-cols-[minmax(12rem,1fr)_8rem_6rem_6rem_7rem_8rem]">
                  <p className="col-span-2 min-w-0 self-center text-xs font-bold text-neutral-900 lg:col-span-1">
                    {worker.name}
                    <span className="block text-[11px] font-normal text-neutral-500">{wayOf(worker)}</span>
                  </p>
                  <p className="text-right text-xs font-semibold tabular-nums lg:self-center">
                    {formatMoney(worker.piece_pay)}
                    {work.length > 0 ? (
                      <button type="button" aria-expanded={isOpen} aria-label={`Work of ${worker.name}`} className="block w-full cursor-pointer text-right text-[11px] font-semibold text-primary" onClick={() => setOpenId(isOpen ? null : worker.id)}>
                        {formatCount(worker.pieces)} pieces
                      </button>
                    ) : <span className="block text-[11px] font-normal text-neutral-500">no pieces</span>}
                  </p>
                  {box(worker, 'days', worker.day_rate ? `Days × ${formatMoney(worker.day_rate)}` : 'Days', worker.day_rate === 0)}
                  {box(worker, 'extra', 'Extra')}
                  {box(worker, 'deduction', 'Less advance')}
                  <p className="col-span-3 text-right text-sm font-bold tabular-nums text-neutral-900 lg:col-span-1 lg:self-center">
                    <span className="mr-2 text-[11px] font-normal text-neutral-500 lg:hidden">To pay</span>
                    <span className={net < 0 ? 'text-rose-700' : undefined}>{formatMoney(net)}</span>
                  </p>
                  {(toNumber(entry?.extra) > 0 || toNumber(entry?.deduction) > 0) && (
                    <Input className="col-span-3 lg:col-span-full" aria-label={`Note, ${worker.name}`} placeholder="What for? Such as overtime, or advance of 5 March" maxLength={200} value={entry?.note ?? ''} onChange={(event) => type(worker.id, 'note', event.target.value)} />
                  )}
                  {isOpen && <div className="col-span-full"><WageWorkList work={work} /></div>}
                </li>
              );
            })}
          </ul>
          {hidden > 0 && <Button className="mt-2" variant="secondary" size="sm" onClick={() => setShowsAll(true)}>Show {hidden} more without work</Button>}
        </Form>
      )}
    </Modal>
  );
}
