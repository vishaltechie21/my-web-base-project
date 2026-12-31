/** The two stickers of the factory: on the box of a piece, and on a carton. Drawn with plain styles, because they print on a page of their own. */
import type { CSSProperties, ReactNode } from 'react';
import type { LabelPaper, PrintFormat } from '@shared/print';
import { barcodePath } from '@shared/utils/barcode';
import { formatDate, formatMoney } from '@shared/utils/formatters';
import type { FactoryDocument } from '../factoryTypes';
import type { BoxLabel } from '../labels';

const oneLine: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
/** Below this height only the name, size, price and barcode fit. */
const FULL_FROM_MM = 45;
type Maker = Pick<PrintFormat, 'name' | 'address' | 'phone' | 'email'>;

function Sheet({ paper, children }: { paper: LabelPaper; children: ReactNode }) {
  return <div style={{ width: `${paper.width}mm`, height: `${paper.height}mm`, padding: '2mm 3mm', overflow: 'hidden', lineHeight: 1.2, fontSize: '7.5pt', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>{children}</div>;
}

function Bars({ code, paper, heightMm }: { code: string; paper: LabelPaper; heightMm: number }) {
  const bars = barcodePath(code);
  return (
    <div style={{ textAlign: 'center' }}>
      <svg viewBox={`0 0 ${bars.width} 1`} preserveAspectRatio="none" shapeRendering="crispEdges" style={{ width: `${Math.min(paper.width - 8, bars.width * 0.33)}mm`, height: `${heightMm}mm`, display: 'block', margin: '0 auto' }}>
        <path d={bars.path} fill="#000" />
      </svg>
      <div style={{ fontSize: '6.5pt' }}>{code}</div>
    </div>
  );
}

export function BoxSticker({ label, maker, packedOn, paper }: { label: BoxLabel; maker: Maker; packedOn: string; paper: LabelPaper }) {
  const { name, size, unit, code, batch, details } = label;
  const mrp = details.mrp ? `MRP ${formatMoney(details.mrp)}` : '';
  if (paper.height < FULL_FROM_MM) {
    return (
      <Sheet paper={paper}>
        <div style={{ ...oneLine, fontWeight: 700, fontSize: '8pt', textAlign: 'center' }}>{name}</div>
        <Bars code={code} paper={paper} heightMm={8} />
        <div style={{ ...oneLine, textAlign: 'center', fontWeight: 700 }}>{[size && `Size ${size}`, mrp].filter(Boolean).join(' · ')}</div>
      </Sheet>
    );
  }
  const bis = [details.bis_standard, details.bis_licence && `Licence ${details.bis_licence}`].filter(Boolean).join(', ');
  const care = [maker.phone, maker.email].filter(Boolean).join(', ');
  return (
    <Sheet paper={paper}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '2mm' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: '10.5pt' }}>{name}</div>
          {mrp && <div style={{ fontWeight: 700, fontSize: '9.5pt' }}>{mrp} <span style={{ fontWeight: 400, fontSize: '6.5pt' }}>incl. of all taxes</span></div>}
        </div>
        {size && <div style={{ border: '0.4mm solid #000', padding: '0.5mm 2mm', textAlign: 'center', alignSelf: 'flex-start', flexShrink: 0 }}><div style={{ fontSize: '6pt' }}>Size</div><div style={{ fontWeight: 700, fontSize: '13pt', lineHeight: 1 }}>{size}</div></div>}
      </div>
      <div>
        <div style={oneLine}>Quantity 1 {unit} · Packed {formatDate(packedOn, 'MM/yyyy')}</div>
        {batch && <div style={oneLine}>Batch {batch}</div>}
        {bis && <div style={oneLine}>{bis}</div>}
      </div>
      <Bars code={code} paper={paper} heightMm={paper.height > 60 ? 14 : 9} />
      <div style={{ fontSize: '6.5pt' }}>
        <div style={oneLine}>Made in India by <strong>{maker.name}</strong></div>
        {maker.address && <div style={oneLine}>{maker.address.replace(/\s*\n\s*/g, ', ')}</div>}
        {care && <div style={oneLine}>Customer care {care}</div>}
      </div>
    </Sheet>
  );
}

export function CartonSticker({ document, number, count, maker, paper }: { document: FactoryDocument; number: number; count: number; maker: Maker; paper: LabelPaper }) {
  const { doc_no, party, party_details, data } = document;
  return (
    <Sheet paper={paper}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '2mm', fontWeight: 700 }}>
        <span style={{ fontSize: '10pt' }}>Carton {number} of {count}</span>
        <span>{doc_no}</span>
      </div>
      <div>
        <div style={{ fontSize: '6.5pt' }}>To</div>
        <div style={{ fontWeight: 700, fontSize: '11pt' }}>{party}</div>
        <div style={{ maxHeight: '10mm', overflow: 'hidden' }}>{data.ship_to || party_details?.address}</div>
      </div>
      {paper.height >= FULL_FROM_MM && <Bars code={`${doc_no}-${number}`} paper={paper} heightMm={10} />}
      <div style={{ ...oneLine, fontSize: '6.5pt' }}>{[`From ${maker.name}`, data.transporter, data.lr_no && `LR ${data.lr_no}`].filter(Boolean).join(' · ')}</div>
    </Sheet>
  );
}
