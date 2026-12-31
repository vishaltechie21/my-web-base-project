/** A GST bill, credit note or supplier bill, laid out as it is printed. */
import type { ReactNode } from 'react';
import { PrintSheet, sectionClass, type PrintFormat } from '@shared/print';
import { cn } from '@shared/utils/cn';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import { numberToWords } from '@shared/utils/numberToWords';
import type { Bill } from '../billTypes';
import type { FieldValues } from '../factoryTypes';
import { gstByHsn } from '../billSums';

const textCell = 'px-1.5 py-1 text-left align-top';
const cell = 'px-1.5 py-1 text-right align-top tabular-nums';
const textHead = 'px-1.5 py-1 text-left font-semibold';
const head = 'px-1.5 py-1 text-right font-semibold';
const DISPATCH_FACTS = [['cartons', 'Cartons'], ['transporter', 'Transporter'], ['vehicle_no', 'Vehicle no.'], ['lr_no', 'LR no.'], ['eway_no', 'E-way bill no.'], ['order_no', 'Order']] as const;

function Side({ title, name, children }: { title: string; name?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border border-neutral-300 p-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{title}</p>
      {name && <p className="text-sm font-bold text-neutral-900">{name}</p>}
      <div className="whitespace-pre-line leading-snug text-neutral-700">{children}</div>
    </div>
  );
}

export default function BillSheet({
  bill,
  paper,
  format,
  copy,
  isSupplier = false,
}: {
  bill: Bill;
  paper: { doc_no: string; data: FieldValues };
  format: PrintFormat;
  /** Who this copy is for. */
  copy?: string;
  /** Somebody else's bill, kept here. */
  isSupplier?: boolean;
}) {
  const { seller, party, lines, place } = bill;
  const hasGst = bill.cgst + bill.sgst + bill.igst > 0;
  const taxes = !hasGst ? [] : bill.is_interstate ? ([['igst', 'IGST']] as const) : ([['cgst', 'CGST'], ['sgst', 'SGST']] as const);
  const discount = Number((bill.gross - bill.taxable).toFixed(2));
  const facts = [
    [isSupplier ? 'Receipt' : bill.against ? 'Return' : 'Dispatch', paper.doc_no],
    ...(bill.against ? [['Against bill', `${bill.against.no}, ${formatDate(bill.against.date)}`], ['Reason', bill.reason]] : []),
    ...(bill.scheme === 'regular' && !isSupplier ? [['Place of supply', `${place.state} (${place.state_code})`]] : []),
    ...(bill.due_date ? [['Pay by', formatDate(bill.due_date)]] : []),
    ...(isSupplier || bill.against ? [] : DISPATCH_FACTS.map(([key, label]) => [label, paper.data[key]])),
    ...(hasGst && !isSupplier ? [['Reverse charge', 'No']] : []),
  ].filter(([, value]) => value);

  return (
    <PrintSheet format={format} title={bill.title} reference={<>{copy && <span className="block font-semibold">{copy}</span>}{bill.no ? <strong>{isSupplier ? bill.reference_no : bill.no}</strong> : 'Not made yet'}<br />{formatDate(bill.date)}</>}>
      <div className="mt-3 space-y-3 text-xs text-neutral-800">
        {bill.note && <p className="text-center font-semibold">{bill.note}</p>}
        <div className="grid gap-2 sm:grid-cols-2 print:grid-cols-2">
          <Side title={isSupplier ? 'From' : bill.against ? 'Credit to' : 'Bill to'} name={party.name}>
            {[party.address, party.state, party.phone && `Phone ${party.phone}`].filter(Boolean).join('\n')}
            {(party.gstin || bill.scheme === 'regular') && <p className="font-semibold">{party.gstin ? `GSTIN ${party.gstin}` : 'No GSTIN'}</p>}
          </Side>
          <Side title="Details">
            {seller.gstin && <p>Our GSTIN <strong>{seller.gstin}</strong>, {seller.state}</p>}
            {facts.map(([label, value]) => <p key={label}>{label} <strong>{value}</strong></p>)}
            {!isSupplier && !bill.against && paper.data.ship_to && <p>Deliver to <strong>{paper.data.ship_to}</strong></p>}
          </Side>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-neutral-300 text-[11px]">
            <thead className="bg-neutral-50">
              <tr className="border-b border-neutral-300">
                <th scope="col" className={textHead}>#</th>
                <th scope="col" className={textHead}>{isSupplier ? 'Item' : 'Product'}</th>
                <th scope="col" className={head}>HSN</th>
                <th scope="col" className={head}>Quantity</th>
                <th scope="col" className={head}>Rate</th>
                <th scope="col" className={head}>{discount > 0 ? 'After discount' : 'Value'}</th>
                {hasGst && <th scope="col" className={head}>GST</th>}
                {taxes.map(([key, label]) => <th key={key} scope="col" className={head}>{label}</th>)}
                {hasGst && <th scope="col" className={head}>Total</th>}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={`${line.item_id}-${line.rate}`} className="border-b border-neutral-200">
                  <td className={textCell}>{index + 1}</td>
                  <th scope="row" className="px-1.5 py-1 text-left align-top font-semibold text-neutral-900">
                    {line.name}
                    {line.sizes && <span className={cn('block font-normal text-neutral-600', sectionClass(format, 'sizes'))}>{line.sizes}</span>}
                  </th>
                  <td className={cell}>{line.hsn ?? ''}</td>
                  <td className={cell}>{formatCount(line.qty)} {line.unit}</td>
                  <td className={cell}>{formatMoney(line.rate)}</td>
                  <td className={cell}>{formatMoney(line.taxable)}</td>
                  {hasGst && <td className={cell}>{line.gst_rate}%</td>}
                  {taxes.map(([key]) => <td key={key} className={cell}>{formatMoney(line[key])}</td>)}
                  {hasGst && <td className={cell}>{formatMoney(line.taxable + line.cgst + line.sgst + line.igst)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="print-block flex flex-wrap items-start justify-between gap-4">
          <p className="max-w-[55%] pt-1"><span className="text-neutral-500">In words</span><br /><strong>{numberToWords(bill.total)}</strong></p>
          <dl className="ml-auto w-56 [&>div]:flex [&>div]:justify-between [&>div]:py-0.5 [&_dd]:tabular-nums">
            {discount > 0 && <><div><dt>Goods</dt><dd>{formatMoney(bill.gross)}</dd></div><div><dt>Discount {bill.discount_percent}%</dt><dd>- {formatMoney(discount)}</dd></div></>}
            {hasGst && <div><dt>Value before GST</dt><dd>{formatMoney(bill.taxable)}</dd></div>}
            {taxes.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{formatMoney(bill[key])}</dd></div>)}
            {bill.round_off !== 0 && <div><dt>Round off</dt><dd>{formatMoney(bill.round_off)}</dd></div>}
            <div className="mt-1 border-t border-neutral-400 text-sm font-bold text-neutral-900"><dt>{bill.against ? 'Credit' : 'Total'}</dt><dd>{formatMoney(bill.total)}</dd></div>
          </dl>
        </div>
        {hasGst && !isSupplier && (
          <table className={cn('print-block w-full border-collapse border border-neutral-300 text-[10px]', sectionClass(format, 'hsn'))}>
            <thead className="bg-neutral-50"><tr>{['HSN', 'GST', 'Value', ...taxes.map(([, label]) => label)].map((label, index) => <th key={label} scope="col" className={index === 0 ? textHead : head}>{label}</th>)}</tr></thead>
            <tbody>
              {gstByHsn(lines).map((row) => (
                <tr key={`${row.hsn}-${row.gst_rate}`} className="border-t border-neutral-200">
                  <td className={textCell}>{row.hsn}</td>
                  <td className={cell}>{row.gst_rate}%</td>
                  <td className={cell}>{formatMoney(row.taxable)}</td>
                  {taxes.map(([key]) => <td key={key} className={cell}>{formatMoney(row[key])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </PrintSheet>
  );
}
