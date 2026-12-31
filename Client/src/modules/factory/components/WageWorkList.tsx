/** The entries behind one worker's piece wages, to go through with them. */
import { Link } from 'react-router-dom';
import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { WageWork } from '../factoryTypes';
import { documentLink } from './documentLinks';

export default function WageWorkList({ work }: { work: WageWork[] }) {
  return (
    <div className="overflow-x-auto rounded-md bg-neutral-50 px-2 py-1">
      <table className="w-full text-xs">
        <thead className="sr-only"><tr><th>Date</th><th>Work</th><th>Pieces</th><th>Pay</th></tr></thead>
        <tbody>
          {work.map(({ document_id, kind, doc_no, date, stage, article, order_no, pieces, pay }) => (
            <tr key={document_id} className="border-t border-neutral-200 first:border-t-0">
              <td className="whitespace-nowrap py-1 pr-3 text-neutral-600">{formatDate(date, 'dd MMM')}</td>
              <td className="py-1 pr-3">
                {stage}, {article} <span className="text-neutral-500">{order_no}</span>{' '}
                <Link className="whitespace-nowrap text-primary" to={documentLink(kind, document_id)}>{doc_no}</Link>
              </td>
              <td className="py-1 pr-3 text-right tabular-nums">{formatCount(pieces)}</td>
              <td className="whitespace-nowrap py-1 text-right font-semibold tabular-nums">{formatMoney(pay)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
