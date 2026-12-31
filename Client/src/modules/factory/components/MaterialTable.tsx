/** A short read-only list of materials with a few amounts each. */
import { cn } from '@shared/utils/cn';

export default function MaterialTable({
  title,
  headers,
  rows,
}: {
  title: string;
  headers: string[];
  rows: Array<{ item_id: string; /** Beside the name, such as its lot. */ note?: string; name: string; unit: string; values: string[]; isWarning?: boolean }>;
}) {
  return (
    <section className="mt-3">
      <h3 className="mb-1 text-xs font-semibold text-neutral-700">{title}</h3>
      <div className="overflow-x-auto rounded-lg border border-neutral-200">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-neutral-50 text-[11px] text-neutral-600">
            <tr>
              <th scope="col" className="px-2 py-1.5 text-left font-semibold">Material</th>
              {headers.map((header) => <th key={header} scope="col" className="px-2 py-1.5 text-right font-semibold">{header}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item_id, name, unit, note, values, isWarning }, index) => (
              <tr key={`${item_id}-${index}`} className="border-t border-neutral-100">
                <th scope="row" className="px-2 py-1.5 text-left font-semibold text-neutral-900">{name} <span className="font-normal text-neutral-500">({unit})</span>{note && <span className="block text-[11px] font-normal text-neutral-500">{note}</span>}</th>
                {values.map((value, column) => (
                  <td key={headers[column]} className={cn('px-2 py-1.5 text-right tabular-nums', isWarning && column === values.length - 1 && 'font-semibold text-rose-700')}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
