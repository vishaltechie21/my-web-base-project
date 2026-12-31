/** Prints the stickers of a paper: one for each piece, or one for each carton. */
import { useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import Loader from '@shared/components/Loader';
import { Alert, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { printLabels, usePrintFormat, type LabelPaper } from '@shared/print';
import { errorMessage } from '@shared/utils/errorMessage';
import { formatCount } from '@shared/utils/formatters';
import type { FactoryDocument, LabelKind } from '../factoryTypes';
import { useFactorySetup, useLabelDetails } from '../factoryQueries';
import { LABEL_NAMES, MAX_LABELS, boxLabels, cartonCount, totalLabels } from '../labels';
import { BoxSticker, CartonSticker } from './LabelStickers';

const PAPERS: Record<string, LabelPaper> = {
  '75x50': { label: 'Roll, 75 x 50 mm', width: 75, height: 50, columns: 1, rows: 1 },
  '100x75': { label: 'Roll, 100 x 75 mm', width: 100, height: 75, columns: 1, rows: 1 },
  '50x25': { label: 'Roll, 50 x 25 mm (name, size and MRP only)', width: 50, height: 25, columns: 1, rows: 1 },
  a4: { label: 'A4 sheet, 2 x 5 stickers', width: 105, height: 57, columns: 2, rows: 5 },
};
const PAPER_KEY = 'factory-label-paper';

export default function LabelDialog({ document, onClose }: { document: FactoryDocument; onClose: () => void }) {
  const kinds = useFactorySetup().documents[document.kind].labels ?? [];
  const details = useLabelDetails(document.kind, document.id);
  const maker = usePrintFormat('factory_document');
  const [kind, setKind] = useState<LabelKind>(kinds[0]);
  const [paperKey, setPaperKey] = useState(() => {
    const saved = localStorage.getItem(PAPER_KEY);
    return saved && saved in PAPERS ? saved : '75x50';
  });
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [cartons, setCartons] = useState(String(cartonCount(document)));
  const [isPrinting, setIsPrinting] = useState(false);

  const paper = PAPERS[paperKey];
  const labels = boxLabels(document, details.data);
  const countOf = (key: string, suggested: number) => counts[key] ?? String(suggested);
  const isCarton = kind === 'carton';
  const total = isCarton ? totalLabels([cartons]) : totalLabels(labels.map(({ key, count }) => countOf(key, count)));
  const hasNoPrice = !isCarton && details.data !== undefined && labels.some(({ details: { mrp } }) => !mrp);
  const stickers = () =>
    isCarton
      ? Array.from({ length: total }, (_, index) => <CartonSticker document={document} number={index + 1} count={total} maker={maker} paper={paper} />)
      : labels.flatMap((label) => Array.from({ length: totalLabels([countOf(label.key, label.count)]) }, () => <BoxSticker label={label} maker={maker} packedOn={document.doc_date} paper={paper} />));

  const print = async (event: FormEvent) => {
    event.preventDefault();
    localStorage.setItem(PAPER_KEY, paperKey);
    setIsPrinting(true);
    try {
      await printLabels(stickers(), paper);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={`Labels for ${document.doc_no}`}
      icon="fa-solid fa-barcode"
      footer={
        <FormActions
          formId="factory-labels"
          submitLabel={`Print ${formatCount(total)} label${total === 1 ? '' : 's'}`}
          icon="fa-solid fa-print"
          onCancel={onClose}
          saving={isPrinting}
          disabled={total === 0 || total > MAX_LABELS || (!isCarton && !details.data)}
          summary={total > MAX_LABELS ? `Print at most ${formatCount(MAX_LABELS)} at a time` : undefined}
        />
      }
    >
      <Form id="factory-labels" onSubmit={print}>
        {details.error && !isCarton && <Alert className="mb-2">{errorMessage(details.error)}</Alert>}
        {hasNoPrice && <Alert tone="info" className="mb-2">Add the MRP and BIS details of the product under Products, and they are printed too.</Alert>}
        <FormGrid columns={2}>
          {kinds.length > 1 && (
            <FormField label="Print">
              <Select value={kind} options={kinds.map((value) => ({ value, label: LABEL_NAMES[value] }))} onChange={(event) => setKind(event.target.value as LabelKind)} />
            </FormField>
          )}
          <FormField label="Label size">
            <Select value={paperKey} options={Object.entries(PAPERS).map(([value, { label }]) => ({ value, label }))} onChange={(event) => setPaperKey(event.target.value)} />
          </FormField>
          {isCarton ? (
            <FormField label="Cartons"><Input type="number" min={0} step={1} inputMode="numeric" value={cartons} onChange={(event) => setCartons(event.target.value)} /></FormField>
          ) : (
            labels.map(({ key, name, size, count }) => (
              <FormField key={key} label={[name, size && `size ${size}`].filter(Boolean).join(', ')}>
                <Input type="number" min={0} step={1} inputMode="numeric" value={countOf(key, count)} onChange={(event) => setCounts((all) => ({ ...all, [key]: event.target.value }))} />
              </FormField>
            ))
          )}
        </FormGrid>
        {!isCarton && details.isPending && <Loader embedded />}
        {(isCarton || labels.length > 0) && (
          <figure className="mt-4">
            <figcaption className="mb-1 text-[11px] text-neutral-500">How it looks</figcaption>
            <div className="w-fit max-w-full overflow-x-auto border border-neutral-300 bg-white text-black" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
              {isCarton ? <CartonSticker document={document} number={1} count={Math.max(1, total)} maker={maker} paper={paper} /> : <BoxSticker label={labels[0]} maker={maker} packedOn={document.doc_date} paper={paper} />}
            </div>
          </figure>
        )}
        <p className="mt-2 text-[11px] text-neutral-500">What the law wants on a box differs by product. Check one label with your adviser before you print many. The BIS mark itself is not printed.</p>
      </Form>
    </Modal>
  );
}
