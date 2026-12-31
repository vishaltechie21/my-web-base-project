/** What came back from a job worker, and what became of the rest. */
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Alert, Button, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount, formatMoney, todayInputValue, toNumber } from '@shared/utils/formatters';
import type { FactoryDocument, FieldValues } from '../factoryTypes';
import { useChosenPaper, useDocumentAction, useFactorySetup, useKindFields } from '../factoryQueries';
import { expectedUse, leftWith, splitLines } from '../jobWork';
import EntryRows, { type Entries } from './EntryRows';
import FactoryFields from './FactoryFields';

const PIECE_BOXES = [{ key: 'qty', label: 'Good' }, { key: 'rejected', label: 'Rejected' }];
const MATERIAL_BOXES = [{ key: 'qty', label: 'Came back' }, { key: 'used', label: 'Used or lost' }];

export default function JobWorkInForm({
  source,
  onClose,
  onSaved,
}: {
  /** The challan, when the form was opened from one. */
  source: FactoryDocument | null;
  onClose: () => void;
  onSaved: (saved: FactoryDocument) => void;
}) {
  const formId = useId();
  const definition = useFactorySetup().documents.jobwork_in;
  const fields = useKindFields('jobwork_in');
  const [entries, setEntries] = useState<Entries>({});
  const [pieceRate, setPieceRate] = useState('');
  const [docDate, setDocDate] = useState(todayInputValue());
  const [data, setData] = useState<FieldValues>({});
  const [problem, setProblem] = useState<string | null>(null);
  // The same key on a retry, so a slow save is never entered twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const save = useDocumentAction('jobwork_in', (body: object) => factoryApi.createDocument('jobwork_in', body));
  const { paper: challan, choose, options, isLoading, isFixed } = useChosenPaper('jobwork_out', source, () => {
    setEntries({});
    setPieceRate('');
  });

  const { pieces, materials } = challan ? splitLines(challan) : { pieces: [], materials: [] };
  const hasPieces = pieces.length > 0;
  const typed = (line: number, key: string) => toNumber(entries[line]?.[key]);
  const type = (line: number, key: string, value: string) => setEntries((all) => ({ ...all, [line]: { ...all[line], [key]: value } }));
  const fillAll = (list: typeof pieces) =>
    setEntries((all) => ({ ...all, ...Object.fromEntries(list.filter((line) => leftWith(line) > 0).map((line) => [line.line, { ...all[line.line], qty: String(leftWith(line)) }])) }));

  const good = pieces.reduce((sum, { line }) => sum + typed(line, 'qty'), 0);
  const rejected = pieces.reduce((sum, { line }) => sum + typed(line, 'rejected'), 0);
  const use = challan ? expectedUse(challan, good + rejected, Object.fromEntries(materials.map(({ line }) => [line, entries[line]?.qty]))) : {};
  // One charge for all pieces, or one for each material when only material was sent.
  const rateOf = ({ line, rate = 0 }: (typeof pieces)[number]) => {
    const own = hasPieces ? pieceRate : entries[line]?.rate;
    return own?.trim() ? toNumber(own) : rate;
  };
  const charge = (hasPieces ? pieces : materials).reduce((sum, line) => sum + typed(line.line, 'qty') * rateOf(line), 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const isEmpty = !Object.values(entries).some((entry) => ['qty', 'rejected', 'used'].some((key) => toNumber(entry[key]) > 0));
    const wrong = !challan ? 'Choose the challan' : isEmpty ? 'Enter what came back' : null;
    setProblem(wrong);
    if (wrong) return;
    save.mutate(
      {
        request_key: requestKey,
        parent_id: challan?.id,
        doc_date: docDate,
        piece_rate: pieceRate,
        data,
        lines: Object.entries(entries).map(([line, entry]) => ({ parent_line: Number(line), ...entry })),
      },
      {
        onSuccess: (saved) => {
          toast.success(`${definition.label} ${saved.doc_no} saved`);
          onSaved(saved);
        },
        onError: (error) => setProblem(errorMessage(error)),
      },
    );
  };

  const all = (list: typeof pieces, label: string) => (
    <Button variant="secondary" size="xs" icon="fa-solid fa-check-double" disabled={!list.some((line) => leftWith(line) > 0)} onClick={() => fillAll(list)}>{label}</Button>
  );
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={challan ? `${definition.fromParentLabel}: ${challan.doc_no}` : `New ${definition.label.toLowerCase()}`}
      size="full"
      disableDismiss={save.isPending}
      footer={
        <FormActions
          formId={formId}
          submitLabel="Save"
          onCancel={onClose}
          saving={save.isPending}
          disabled={isLoading || !challan}
          summary={
            <span className="tabular-nums">
              {hasPieces && <>{formatCount(good)} good{rejected > 0 && <>, {formatCount(rejected)} rejected</>} · </>}
              <strong className="text-sm text-neutral-900">{formatMoney(charge)}</strong> job charge
            </span>
          }
        />
      }
    >
      <Form id={formId} onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Challan" required>
            <Select disabled={isFixed || isLoading} value={challan?.id ?? ''} options={options('Choose the challan')} onChange={(event) => void choose(event.target.value)} />
          </FormField>
          <FormField label="Date" required>
            <Input type="date" required max={todayInputValue()} value={docDate} onChange={(event) => setDocDate(event.target.value)} />
          </FormField>
          {hasPieces && (
            <FormField label="Job charge for each good piece" hint="Empty means as on the challan">
              <Input type="number" min={0} step="any" inputMode="decimal" placeholder={String(pieces[0].rate ?? 0)} value={pieceRate} onChange={(event) => setPieceRate(event.target.value)} />
            </FormField>
          )}
          <FactoryFields fields={fields} values={data} onChange={(key, value) => setData((current) => ({ ...current, [key]: value }))} />
        </FormGrid>
        {challan && hasPieces && (
          <EntryRows
            title={`${challan.items[pieces[0].item_id]?.name}, ${challan.data.stage}`}
            action={all(pieces, 'All are good')}
            boxes={PIECE_BOXES}
            rows={pieces.map((line) => ({ key: line.line, label: line.size || 'All', name: line.size ? `size ${line.size}` : 'the product', note: `${formatCount(leftWith(line))} to come` }))}
            values={entries}
            onType={type}
            reasonFor={['rejected']}
          />
        )}
        {challan && materials.length > 0 && (
          <>
            <EntryRows
              title="Material"
              action={!hasPieces && all(materials, 'All came back')}
              isWide
              boxes={hasPieces ? MATERIAL_BOXES : [...MATERIAL_BOXES, { key: 'rate', label: 'Job charge' }]}
              rows={materials.map((line) => {
                const { name, unit } = challan.items[line.item_id];
                return {
                  key: line.line,
                  label: name,
                  name,
                  note: `${line.lot ? `Lot ${line.lot} · ` : ''}${formatCount(leftWith(line))} ${unit} still there`,
                  placeholders: { used: String(use[line.line]), rate: String(line.rate ?? 0) },
                };
              })}
              values={entries}
              onType={type}
            />
            <p className="mt-1 text-[11px] text-neutral-500">
              {hasPieces ? 'What was used is filled from the recipe. Change it only if you know better.' : 'What you leave empty stays with the job worker.'}
            </p>
          </>
        )}
      </Form>
    </Modal>
  );
}
