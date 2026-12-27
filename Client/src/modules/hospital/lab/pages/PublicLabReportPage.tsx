/** Opened by the QR code on a lab report. Says whether the paper is real, and shows no results. */
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Loader from '@shared/components/Loader';
import { getPublicLabReport } from '@shared/api/publicLabReportApi';
import type { HmsPublicLabReport } from '@hospital/types';
import { errorMessage, formatDateTime } from '@hospital/lab/components/labFormat';

export default function PublicLabReportPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { data, error, isLoading } = useQuery({
    queryKey: ['public-lab-report', token],
    queryFn: () => getPublicLabReport(token),
    retry: false,
  });

  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-50 p-4">
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6">
        {isLoading ? <Loader embedded label="Checking the report..." /> : data ? <Found report={data} /> : (
          <Verdict tone="bad" title="This report could not be confirmed" text={`${errorMessage(error)}. Ask the hospital before using it.`} />
        )}
      </div>
    </main>
  );
}

function Verdict({ tone, title, text }: { tone: 'good' | 'wait' | 'bad'; title: string; text: string }) {
  const look = {
    good: 'fa-circle-check text-emerald-600',
    wait: 'fa-clock text-amber-600',
    bad: 'fa-circle-xmark text-rose-600',
  }[tone];
  return (
    <div className="flex gap-3">
      <i className={`fa-solid ${look} mt-0.5 text-2xl`} aria-hidden />
      <div>
        <h1 className="text-lg font-bold leading-snug text-neutral-900">{title}</h1>
        <p className="mt-1 text-sm leading-relaxed text-neutral-600">{text}</p>
      </div>
    </div>
  );
}

function Found({ report }: { report: HmsPublicLabReport }) {
  const facts = [
    ['Hospital', report.hospital],
    ['Report no.', report.report_no],
    ['Patient', report.patient],
    ['Approved on', formatDateTime(report.approved_at)],
    ['Approved by', [report.approver_name, report.approver_qualification].filter(Boolean).join(', ')],
    ['Version', report.version_no === 1 ? '1 (original)' : `${report.version_no} (revised)`],
  ];
  return (
    <>
      {report.is_being_revised ? (
        <Verdict tone="wait" title="This report is being corrected" text="The hospital will give a revised report. Ask them before using the paper you have." />
      ) : (
        <Verdict
          tone="good"
          title="This is a real report"
          text={
            report.version_no === 1
              ? 'Match the details below with your paper.'
              : 'It was revised. Your paper must say "Revised report" and show the same approval time as below.'
          }
        />
      )}
      <dl className="mt-5 divide-y divide-neutral-100 border-t border-neutral-200 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="flex gap-3 py-2">
            <dt className="w-28 shrink-0 text-neutral-500">{label}</dt>
            <dd className="min-w-0 font-semibold text-neutral-900">{value || '--'}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
