/** Barcode stickers for HRMS assets, reusing the shared print & barcode utilities. */
import { useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { printPages, usePrintFormat } from '@shared/print';
import { barcodePath } from '@shared/utils/barcode';
import { errorMessage } from '@shared/utils/errorMessage';
import type { HrmsAsset } from '../types';

const SIZES = {
  '50x25': { label: 'Roll, 50 x 25 mm', width: 50, height: 25, columns: 1, rows: 1 },
  '38x25': { label: 'Roll, 38 x 25 mm', width: 38, height: 25, columns: 1, rows: 1 },
  a4: { label: 'A4 sheet, 4 x 11 stickers', width: 52.5, height: 27, columns: 4, rows: 11 },
};
type SizeKey = keyof typeof SIZES;
const SIZE_KEY = 'hms-label-size';

function AssetSticker({ asset, orgName, width, height }: { asset: HrmsAsset; orgName: string; width: number; height: number }) {
  const bars = barcodePath(asset.asset_tag);
  const line = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;
  return (
    <div style={{ width: `${width}mm`, height: `${height}mm`, padding: '1.2mm 2mm', textAlign: 'center', fontSize: '6pt', lineHeight: 1.15, overflow: 'hidden' }}>
      {orgName && <div style={{ ...line, fontSize: '5.5pt' }}>{orgName}</div>}
      <div style={{ ...line, fontWeight: 700, fontSize: '7.5pt' }}>{asset.name}</div>
      <svg
        viewBox={`0 0 ${bars.width} 1`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        style={{ width: `${Math.min(width - 6, bars.width * 0.3)}mm`, height: '8mm', margin: '0.5mm auto', display: 'block' }}
      >
        <path d={bars.path} fill="#000" />
      </svg>
      <div style={{ ...line, fontWeight: 700 }}>{asset.asset_tag}</div>
      <div style={line}>{[asset.category, asset.serial_number].filter(Boolean).join(' · ')}</div>
    </div>
  );
}

export default function AssetLabelsModal({ assets, onClose }: { assets: HrmsAsset[]; onClose: () => void }) {
  const orgName = usePrintFormat('default').name;
  const [size, setSize] = useState<SizeKey>(() => {
    const saved = localStorage.getItem(SIZE_KEY);
    return saved && saved in SIZES ? (saved as SizeKey) : '50x25';
  });
  const [copies, setCopies] = useState('1');
  const perAsset = Math.max(0, Math.floor(Number(copies) || 0));
  const total = perAsset * assets.length;

  const print = async (e: FormEvent) => {
    e.preventDefault();
    localStorage.setItem(SIZE_KEY, size);
    const { width, height, columns, rows } = SIZES[size];
    const stickers = assets.flatMap((a) => Array.from({ length: perAsset }, () => a));
    const perPage = columns * rows;
    const pages = Array.from({ length: Math.ceil(stickers.length / perPage) }, (_, p) =>
      stickers.slice(p * perPage, (p + 1) * perPage),
    );
    try {
      await printPages(
        pages.map((page, idx) => (
          <div
            key={idx}
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${columns}, ${width}mm)`,
              alignContent: 'start',
              breakAfter: idx < pages.length - 1 ? 'page' : undefined,
            }}
          >
            {page.map((asset, pos) => (
              <AssetSticker key={`${asset.id}-${pos}`} asset={asset} orgName={orgName} width={width} height={height} />
            ))}
          </div>
        )),
        perPage > 1 ? { widthMm: 210, heightMm: 297 } : { widthMm: width, heightMm: height },
      );
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Print asset barcode stickers"
      subtitle={`${assets.length} asset${assets.length === 1 ? '' : 's'} selected`}
      icon="fa-solid fa-barcode"
      footer={
        <FormActions
          formId="hrms-asset-labels-form"
          submitLabel={`Print ${total} sticker${total === 1 ? '' : 's'}`}
          icon="fa-solid fa-print"
          onCancel={onClose}
          disabled={total === 0 || total > 500}
        />
      }
    >
      <Form id="hrms-asset-labels-form" onSubmit={print}>
        <FormGrid columns={2}>
          <FormField label="Sticker size">
            <Select
              value={size}
              options={Object.entries(SIZES).map(([value, { label }]) => ({ value, label }))}
              onChange={(e) => setSize(e.target.value as SizeKey)}
            />
          </FormField>
          <FormField label="Copies per asset">
            <Input type="number" min={1} max={50} value={copies} onChange={(e) => setCopies(e.target.value)} />
          </FormField>
        </FormGrid>
      </Form>
    </Modal>
  );
}
