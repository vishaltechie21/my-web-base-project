/** A closed wage sheet: one row for each worker, with room to sign when printed. */
import { useState } from 'react';
import { cn } from '@shared/utils/cn';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { FactoryDocument, WageLine } from '../factoryTypes';
import WageWorkList from './WageWorkList';

const cell = 'px-2 py-1.5 text-right tabular-nums';

export default function WageSheetTable({ sheet }: { sheet: FactoryDocument }) {
  const [openId, setOpenId] = useState<string | null>(null);
  // The lines of a wage sheet are workers, not items.
  const lines = sheet.lines as unknown as WageLine[];
  const total = (key: 'pieces' | 'piece_pay' | 'day_pay' | 'extra' | 'deduction' | 'net') => lines.reduce((sum, line) => sum + (line[key] ?? 0), 0);
  const has = { days: total('day_pay') > 0, extra: total('extra') > 0, deduction: total('deduction') > 0 };
  const headers = ['Pieces', 'Piece work', ...(has.days ? ['Daily wage'] : []), ...(has.extra ? ['Extra'] : []), ...(has.deduction ? ['Less advance'] : []), 'To pay'];
  const paidNow = Number(sheet.data.paid_now ?? 0);
  const inSalary = total('net') - paidNow;
  return (
    <>
      <p className="mb-2 text-xs text-neutral-700">
        Work from <strong>{formatDate(String(sheet.data.from))}</strong> to <strong>{formatDate(sheet.doc_date)}</strong>.
        {paidNow > 0 && <> {formatMoney(paidNow)} {sheet.data.account ? `paid from ${sheet.data.account}` : 'not paid yet, kept as owed in Accounts'}{sheet.voucher_no && `, voucher ${sheet.voucher_no}`}.</>}
        {inSalary > 0 && <> {formatMoney(inSalary)} goes into salaries.</>}
      </p>
      <div className="overflow-x-auto rounded-lg border border-neutral-200">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-neutral-50 text-[11px] text-neutral-600">
            <tr>
              <th scope="col" className="px-2 py-1.5 text-left font-semibold">Worker</th>
              {headers.map((header) => <th key={header} scope="col" className={cn(cell, 'font-semibold')}>{header}</th>)}
              <th scope="col" className="hidden w-32 px-2 py-1.5 text-left font-semibold print:table-cell">Signature</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const work = (sheet.work ?? []).filter(({ worker_id }) => worker_id === line.worker_id);
              const isOpen = openId === line.worker_id;
              return [
                <tr key={line.worker_id} className="border-t border-neutral-100">
                  <th scope="row" className="px-2 py-1.5 text-left font-semibold text-neutral-900">
                    {line.name}
                    <span className="block text-[11px] font-normal text-neutral-500">
                      {[line.code, line.salary_month && `in the ${formatDate(line.salary_month, 'MMMM')} salary`, line.note].filter(Boolean).join(', ')}
                    </span>
                    {work.length > 0 && (
                      <button type="button" aria-expanded={isOpen} className="cursor-pointer text-[11px] font-semibold text-primary print:hidden" onClick={() => setOpenId(isOpen ? null : line.worker_id)}>
                        {isOpen ? 'Hide work' : 'Show work'}
                      </button>
                    )}
                  </th>
                  <td className={cell}>{line.pieces ? formatCount(line.pieces) : '—'}</td>
                  <td className={cell}>{line.piece_pay ? formatMoney(line.piece_pay) : '—'}</td>
                  {has.days && <td className={cell}>{line.days > 0 && <>{formatMoney(line.day_pay)}<span className="block text-[11px] text-neutral-500">{formatCount(line.days)} days × {formatMoney(line.day_rate)}</span></>}</td>}
                  {has.extra && <td className={cell}>{line.extra > 0 && formatMoney(line.extra)}</td>}
                  {has.deduction && <td className={cell}>{line.deduction > 0 && formatMoney(line.deduction)}</td>}
                  <td className={cn(cell, 'font-bold text-neutral-900')}>{formatMoney(line.net)}</td>
                  <td className="hidden print:table-cell" />
                </tr>,
                isOpen && <tr key="work" className="print:hidden"><td colSpan={headers.length + 1} className="px-2 pb-2"><WageWorkList work={work} /></td></tr>,
              ];
            })}
          </tbody>
          <tfoot className="border-t border-neutral-300 font-bold text-neutral-900">
            <tr>
              <th scope="row" className="px-2 py-1.5 text-left">Total</th>
              <td className={cell}>{formatCount(total('pieces'))}</td>
              <td className={cell}>{formatMoney(total('piece_pay'))}</td>
              {has.days && <td className={cell}>{formatMoney(total('day_pay'))}</td>}
              {has.extra && <td className={cell}>{formatMoney(total('extra'))}</td>}
              {has.deduction && <td className={cell}>{formatMoney(total('deduction'))}</td>}
              <td className={cell}>{formatMoney(total('net'))}</td>
              <td className="hidden print:table-cell" />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
