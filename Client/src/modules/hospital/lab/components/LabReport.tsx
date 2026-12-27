/**
 * The printed report. It shows an approved version exactly as it was approved,
 * never the results that can still be edited.
 */
import { Fragment } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { labReportCheckUrl } from '@shared/api/publicLabReportApi';
import { PrintSheet, sectionClass, type PrintFormat } from '@shared/print';
import type { HmsLabOrder, HmsLabReportVersion, HmsLabResult } from '@hospital/types';
import { FLAG_LABELS, formatDateTime } from './labFormat';

interface LabReportProps {
  order: HmsLabOrder;
  version: HmsLabReportVersion;
  format: PrintFormat;
}

const CELL = 'py-1.5 pr-3 align-top';
/** A heading never stays behind at the foot of a page. */
const HEADING = 'break-after-avoid';

export default function LabReport({ order, version, format }: LabReportProps) {
  const versions = order.versions ?? [];
  const first = versions.at(-1);
  const isLatest = version.version_no === order.report_version;
  const outdated = !isLatest || order.status !== 'completed';
  const shows = (section: string) => sectionClass(format, section);

  const facts: Array<[label: string, value: string | null | undefined, className?: string]> = [
    ['Patient', order.patient_name],
    ['Report no.', order.order_no],
    ['Age and sex', [order.patient_age, order.patient_gender].filter(Boolean).join(', ')],
    ['Ordered', formatDateTime(order.ordered_at), shows('timings')],
    ['UHID', order.patient_uhid],
    ['Sample collected', formatDateTime(order.sample_collected_at), shows('timings')],
    ['Referred by', order.doctor_name ?? 'Self'],
    ['Reported', formatDateTime(version.approved_at), shows('timings')],
  ];

  return (
    <PrintSheet
      format={format}
      title="Laboratory Report"
      reference={<p className="font-mono font-bold text-neutral-800">{order.order_no}</p>}
      signature={version.signature}
      signedBy={
        <>
          {version.approver_name}
          <span className="block font-normal">{version.approver_qualification}</span>
          <span className="block font-normal">Reg. No. {version.approver_registration_no}</span>
        </>
      }
      className="rounded-lg border border-neutral-200 bg-white p-4 text-neutral-900 sm:p-6"
    >
      {outdated && (
        <p className="mt-3 border-2 border-rose-700 px-3 py-2 text-xs font-bold text-rose-700">
          {isLatest
            ? 'This report is being corrected. Wait for the revised report.'
            : `Old version ${version.version_no}. It was replaced by a revised report. Do not use it.`}
        </p>
      )}
      {version.version_no > 1 && (
        <div className="mt-3 border border-neutral-500 px-3 py-2 text-xs">
          <p className="font-bold uppercase">Revised report</p>
          <p>
            Replaces the report of {formatDateTime(first?.approved_at)}. Reason: {version.reason}
          </p>
        </div>
      )}

      <dl className="grid grid-cols-1 gap-x-8 gap-y-1 border-b border-neutral-300 py-3 text-xs sm:grid-cols-2 print:grid-cols-2">
        {facts.map(([label, value, className]) => (
          <div key={label} className={`flex gap-2 ${className ?? ''}`}>
            <dt className="w-28 shrink-0 text-neutral-600">{label}</dt>
            <dd className="min-w-0 font-semibold capitalize">{value || '--'}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-x-auto">
        <table className="mt-3 w-full min-w-[30rem] border-collapse text-xs">
          <thead>
            {/* On every page, so a loose sheet still says whose it is. */}
            <tr className="hidden print:table-row">
              <th colSpan={4} className="pb-1 text-left text-[10px] font-normal text-neutral-600">
                {[order.patient_name, order.patient_uhid, order.order_no].filter(Boolean).join(' · ')}
              </th>
            </tr>
            <tr className="border-y border-neutral-400 text-left">
              <th className={CELL}>Test</th>
              <th className={CELL}>Result</th>
              <th className={CELL}>Unit</th>
              <th className="py-1.5">Reference range</th>
            </tr>
          </thead>
          <tbody>
            {version.items.map((item, index) => {
              // A test with one value of the same name needs no heading of its own.
              const only = item.results.length === 1 && item.results[0].name.toLowerCase() === item.test_name.toLowerCase();
              const about = item.sample_type ? `Sample: ${item.sample_type}` : '';
              const startsPackage = item.package_name && item.package_name !== version.items[index - 1]?.package_name;
              return (
                <Fragment key={item.id}>
                  {startsPackage && (
                    <tr className={HEADING}>
                      <td colSpan={4} className="pt-3 text-sm font-bold text-primary">{item.package_name}</td>
                    </tr>
                  )}
                  {!only && (
                    <tr className={HEADING}>
                      <td colSpan={4} className="pb-1 pt-3">
                        <span className="text-[13px] font-bold">{item.test_name}</span>
                        <span className="block text-[10px] text-neutral-600">{about}</span>
                        {item.method && (
                          <span className={`block text-[10px] text-neutral-600 ${shows('method')}`}>Method: {item.method}</span>
                        )}
                      </td>
                    </tr>
                  )}
                  {item.results.map((result, at) => (
                    <Fragment key={result.id}>
                      {result.section && result.section !== item.results[at - 1]?.section && (
                        <tr className={HEADING}>
                          <td colSpan={4} className="pt-2 font-bold">{result.section}</td>
                        </tr>
                      )}
                      <ResultRow
                        result={result}
                        strong={only}
                        note={only ? about : ''}
                        method={result.method ?? (only ? item.method : null)}
                        methodClass={shows('method')}
                      />
                    </Fragment>
                  ))}
                  {item.result_notes && (
                    <tr className={shows('result_notes')}>
                      <td colSpan={4} className="whitespace-pre-line pb-2 pt-1 italic">Remark: {item.result_notes}</td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-center text-[11px] font-semibold">End of report</p>

      <div className={`print-block mt-4 flex items-center gap-3 ${shows('qr')}`}>
        <QRCodeSVG value={labReportCheckUrl(order.report_token)} size={76} marginSize={1} />
        <p className="max-w-52 text-[10px] leading-relaxed text-neutral-600">
          Scan to check that this report is real and is the latest one.
        </p>
      </div>
    </PrintSheet>
  );
}

interface ResultRowProps {
  result: HmsLabResult;
  strong: boolean;
  note: string;
  method: string | null | undefined;
  methodClass: string;
}

function ResultRow({ result, strong, note, method, methodClass }: ResultRowProps) {
  return (
    <tr className="border-b border-neutral-200">
      <td className={CELL}>
        <span className={strong ? 'text-[13px] font-bold' : ''}>{result.name}</span>
        {note && <span className="block text-[10px] text-neutral-600">{note}</span>}
        {method && <span className={`block text-[10px] text-neutral-600 ${methodClass}`}>Method: {method}</span>}
      </td>
      <td className={`${CELL} ${result.flag ? 'font-bold text-rose-700' : 'font-semibold'}`}>
        {result.value === 'NA' ? 'Not measured' : result.value}
        {result.flag && <span className="block text-[10px]">{FLAG_LABELS[result.flag]}</span>}
      </td>
      <td className={CELL}>{result.unit}</td>
      <td className="whitespace-pre-line py-1.5 align-top">{result.range}</td>
    </tr>
  );
}
