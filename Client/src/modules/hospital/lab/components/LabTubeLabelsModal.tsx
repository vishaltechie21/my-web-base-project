/** Barcode stickers for lab sample tubes, reusing the shared print & barcode utilities. */
import { useMemo, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { printPages, usePrintFormat } from '@shared/print';
import { barcodePath } from '@shared/utils/barcode';
import type { HmsLabOrder } from '@hospital/types';
import { errorMessage, formatDateTime, toNumber } from './labFormat';

interface TubeGroup {
  key: string;
  sampleType: string;
  tests: string[];
}

/** Matches BatchLabelsModal sticker sizes so the same label rolls and A4 sheets work. */
const SIZES = {
  '50x25': { label: 'Roll, 50 x 25 mm', width: 50, height: 25, columns: 1, rows: 1 },
  '38x25': { label: 'Roll, 38 x 25 mm', width: 38, height: 25, columns: 1, rows: 1 },
  a4: { label: 'A4 sheet, 4 x 11 stickers', width: 52.5, height: 27, columns: 4, rows: 11 },
};
type SizeKey = keyof typeof SIZES;
const SIZE_KEY = 'hms-label-size';
const MAX_LABELS = 100;

function TubeSticker({
  order,
  tube,
  labName,
  width,
  height,
}: {
  order: HmsLabOrder;
  tube: TubeGroup;
  labName: string;
  width: number;
  height: number;
}) {
  const code = order.order_no;
  const bars = barcodePath(code);
  const line = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;
  const patientMeta = [order.patient_age, order.patient_gender?.charAt(0)?.toUpperCase(), order.patient_uhid]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      style={{
        width: `${width}mm`,
        height: `${height}mm`,
        padding: '1.2mm 2mm',
        textAlign: 'center',
        fontSize: '6pt',
        lineHeight: 1.15,
        overflow: 'hidden',
      }}
    >
      {labName && <div style={{ ...line, fontSize: '5.5pt' }}>{labName}</div>}
      <div style={{ ...line, fontWeight: 700, fontSize: '7.5pt' }}>
        {order.patient_name || 'Patient'}
      </div>
      <svg
        viewBox={`0 0 ${bars.width} 1`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        style={{
          width: `${Math.min(width - 6, bars.width * 0.3)}mm`,
          height: '7.5mm',
          margin: '0.5mm auto',
          display: 'block',
        }}
      >
        <path d={bars.path} fill="#000" />
      </svg>
      <div style={{ ...line, fontWeight: 700 }}>
        {code} · {tube.sampleType}
      </div>
      <div style={line}>
        {patientMeta}
        {order.ordered_at ? ` · ${formatDateTime(order.ordered_at)}` : ''}
      </div>
      <div style={{ ...line, fontSize: '5.5pt' }}>{tube.tests.join(', ')}</div>
    </div>
  );
}

export interface LabTubeLabelsModalProps {
  order: HmsLabOrder;
  onClose: () => void;
}

export default function LabTubeLabelsModal({ order, onClose }: LabTubeLabelsModalProps) {
  const labName = usePrintFormat('hospital_lab_report').name;

  // One sticker group per distinct sample/tube type on the order.
  const tubes = useMemo<TubeGroup[]>(() => {
    const map = new Map<string, TubeGroup>();
    for (const item of order.items ?? []) {
      const sampleType = item.sample_type?.trim() || 'General sample';
      const key = sampleType.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        if (!existing.tests.includes(item.test_name)) existing.tests.push(item.test_name);
      } else {
        map.set(key, { key, sampleType, tests: [item.test_name] });
      }
    }
    return map.size > 0
      ? [...map.values()]
      : [{ key: 'general', sampleType: 'General sample', tests: [order.order_no] }];
  }, [order.items, order.order_no]);

  const [size, setSize] = useState<SizeKey>(() => {
    const saved = localStorage.getItem(SIZE_KEY);
    return saved && saved in SIZES ? (saved as SizeKey) : '50x25';
  });
  const [counts, setCounts] = useState(() => tubes.map(() => '1'));
  const total = counts.reduce((sum, count) => sum + Math.max(0, Math.floor(toNumber(count))), 0);

  const print = async (event: FormEvent) => {
    event.preventDefault();
    localStorage.setItem(SIZE_KEY, size);
    const { width, height, columns, rows } = SIZES[size];
    const stickers = tubes.flatMap((tube, index) =>
      Array.from({ length: Math.max(0, Math.floor(toNumber(counts[index]))) }, () => tube),
    );
    const perPage = columns * rows;
    const pages = Array.from({ length: Math.ceil(stickers.length / perPage) }, (_, page) =>
      stickers.slice(page * perPage, (page + 1) * perPage),
    );
    const isSheet = perPage > 1;
    try {
      await printPages(
        pages.map((page, index) => (
          <div
            key={index}
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${columns}, ${width}mm)`,
              alignContent: 'start',
              breakAfter: index < pages.length - 1 ? 'page' : undefined,
            }}
          >
            {page.map((tube, position) => (
              <TubeSticker
                key={`${tube.key}-${position}`}
                order={order}
                tube={tube}
                labName={labName}
                width={width}
                height={height}
              />
            ))}
          </div>
        )),
        isSheet ? { widthMm: 210, heightMm: 297 } : { widthMm: width, heightMm: height },
      );
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Print tube stickers"
      subtitle={`${order.order_no} · ${order.patient_name || 'Patient'}`}
      icon="fa-solid fa-barcode"
      footer={
        <FormActions
          formId="lab-tube-labels-form"
          submitLabel={`Print ${total} sticker${total === 1 ? '' : 's'}`}
          icon="fa-solid fa-print"
          onCancel={onClose}
          disabled={total === 0 || total > MAX_LABELS}
          summary={total > MAX_LABELS ? `Print at most ${MAX_LABELS} at a time` : undefined}
        />
      }
    >
      <Form id="lab-tube-labels-form" onSubmit={print}>
        <FormGrid columns={2}>
          <FormField label="Sticker size">
            <Select
              value={size}
              options={Object.entries(SIZES).map(([value, { label }]) => ({ value, label }))}
              onChange={(event) => setSize(event.target.value as SizeKey)}
            />
          </FormField>
          {tubes.map((tube, index) => (
            <FormField key={tube.key} label={`${tube.sampleType} (${tube.tests.length} test${tube.tests.length === 1 ? '' : 's'})`}>
              <Input
                type="number"
                min={0}
                step={1}
                trailing="stickers"
                className="pr-16!"
                value={counts[index]}
                onChange={(event) =>
                  setCounts((current) => current.map((count, at) => (at === index ? event.target.value : count)))
                }
              />
            </FormField>
          ))}
        </FormGrid>
        <p className="mt-2 text-[11px] text-neutral-500">
          Each sticker uses your lab letterhead name from Print Formats and prints the order barcode, patient UHID, sample type, and test list.
        </p>
      </Form>
    </Modal>
  );
}
