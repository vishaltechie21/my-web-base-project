/** Barcode stickers for medicines that have no usable barcode of their own. */
import { useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { printPages, usePrintFormat } from '@shared/print';
import { barcodePath } from '@shared/utils/barcode';
import { errorMessage, formatDate, formatMoney, toNumber } from './pharmacyFormat';

export interface LabelBatch {
  name: string;
  batch_number: string;
  expiry_date: string | null;
  mrp: number;
  label_no: number;
  unit: string;
  units_per_strip: number | null;
  /** How many stickers to suggest. */
  suggested?: number;
}

/** Stickers on a roll print one to a page. A4 sheets hold a grid of them. */
const SIZES = {
  '50x25': { label: 'Roll, 50 x 25 mm', width: 50, height: 25, columns: 1, rows: 1 },
  '38x25': { label: 'Roll, 38 x 25 mm', width: 38, height: 25, columns: 1, rows: 1 },
  a4: { label: 'A4 sheet, 4 x 11 stickers', width: 52.5, height: 27, columns: 4, rows: 11 },
};
type SizeKey = keyof typeof SIZES;
const SIZE_KEY = 'hms-label-size';
const MAX_LABELS = 500;

function Sticker({ batch, shop, width, height }: { batch: LabelBatch; shop: string; width: number; height: number }) {
  const code = `B${batch.label_no}`;
  const bars = barcodePath(code);
  const pack = batch.units_per_strip || 1;
  const line = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;
  return (
    <div style={{ width: `${width}mm`, height: `${height}mm`, padding: '1.2mm 2mm', textAlign: 'center', fontSize: '6.5pt', lineHeight: 1.15, overflow: 'hidden' }}>
      {shop && <div style={{ ...line, fontSize: '5.5pt' }}>{shop}</div>}
      <div style={{ ...line, fontWeight: 700, fontSize: '8pt' }}>{batch.name}</div>
      <svg
        viewBox={`0 0 ${bars.width} 1`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        style={{ width: `${Math.min(width - 6, bars.width * 0.33)}mm`, height: '8mm', margin: '0.6mm auto', display: 'block' }}
      >
        <path d={bars.path} fill="#000" />
      </svg>
      <div style={line}>
        {code} · Batch {batch.batch_number}
        {batch.expiry_date && ` · Exp ${formatDate(batch.expiry_date, 'MM/yy')}`}
      </div>
      <div style={{ ...line, fontWeight: 700 }}>
        MRP {formatMoney(batch.mrp * pack)} {pack > 1 ? `for ${pack} ${batch.unit}` : `per ${batch.unit}`}
      </div>
    </div>
  );
}

export default function BatchLabelsModal({ batches, onClose }: { batches: LabelBatch[]; onClose: () => void }) {
  const shop = usePrintFormat('hospital_receipt').name;
  const [size, setSize] = useState<SizeKey>(() => {
    const saved = localStorage.getItem(SIZE_KEY);
    return saved && saved in SIZES ? (saved as SizeKey) : '50x25';
  });
  const [counts, setCounts] = useState(() => batches.map((batch) => String(Math.min(MAX_LABELS, batch.suggested ?? 1))));
  const total = counts.reduce((sum, count) => sum + Math.max(0, Math.floor(toNumber(count))), 0);

  const print = async (event: FormEvent) => {
    event.preventDefault();
    localStorage.setItem(SIZE_KEY, size);
    const { width, height, columns, rows } = SIZES[size];
    const stickers = batches.flatMap((batch, index) =>
      Array.from({ length: Math.max(0, Math.floor(toNumber(counts[index]))) }, () => batch)
    );
    const perPage = columns * rows;
    const pages = Array.from({ length: Math.ceil(stickers.length / perPage) }, (_, page) => stickers.slice(page * perPage, (page + 1) * perPage));
    const isSheet = perPage > 1;
    try {
      await printPages(
        pages.map((page, index) => (
          <div
            key={index}
            style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, ${width}mm)`, alignContent: 'start', breakAfter: index < pages.length - 1 ? 'page' : undefined }}
          >
            {page.map((batch, position) => (
              <Sticker key={position} batch={batch} shop={shop} width={width} height={height} />
            ))}
          </div>
        )),
        isSheet ? { widthMm: 210, heightMm: 297 } : { widthMm: width, heightMm: height }
      );
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Print barcode stickers"
      subtitle="Scanning one at the counter bills this exact batch"
      icon="fa-solid fa-barcode"
      footer={
        <FormActions
          formId="batch-labels-form"
          submitLabel={`Print ${total} sticker${total === 1 ? '' : 's'}`}
          icon="fa-solid fa-print"
          onCancel={onClose}
          disabled={total === 0 || total > MAX_LABELS}
          summary={total > MAX_LABELS ? `Print at most ${MAX_LABELS} at a time` : undefined}
        />
      }
    >
      <Form id="batch-labels-form" onSubmit={print}>
        <FormGrid columns={2}>
          <FormField label="Sticker size">
            <Select value={size} options={Object.entries(SIZES).map(([value, { label }]) => ({ value, label }))} onChange={(event) => setSize(event.target.value as SizeKey)} />
          </FormField>
          {batches.map((batch, index) => (
            <FormField key={batch.label_no} label={`${batch.name}, ${batch.batch_number}`}>
              <Input
                type="number"
                min={0}
                step={1}
                trailing="stickers"
                className="pr-16!"
                value={counts[index]}
                onChange={(event) => setCounts((current) => current.map((count, at) => (at === index ? event.target.value : count)))}
              />
            </FormField>
          ))}
        </FormGrid>
      </Form>
    </Modal>
  );
}
