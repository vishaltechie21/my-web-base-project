import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import { hospitalBillingApi } from '@shared/api/hospitalApi';
import type { HmsPaymentMethod, HmsRevenueSummary } from '@hospital/types';
import {
  PAYMENT_METHOD_ICONS,
  errorMessage,
  formatCount,
  formatMoney,
  paymentMethodLabel,
} from '../components/billingFormat';

/** Distinguishable at a glance, but every series is also labelled in text. */
const SERIES_COLORS = [
  '#0D9488',
  '#2563EB',
  '#7C3AED',
  '#D97706',
  '#DB2777',
  '#0891B2',
  '#65A30D',
  '#64748B',
];

interface MethodDatum {
  key: string;
  label: string;
  amount: number;
  amountLabel: string;
  count: number;
  share: number;
  color: string;
  icon: string;
}

interface TooltipPayloadEntry {
  payload?: MethodDatum;
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  const datum = active ? payload?.[0]?.payload : undefined;
  if (!datum) return null;
  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-bold text-neutral-900">{datum.label}</p>
      <p className="tabular-nums text-neutral-600">{datum.amountLabel}</p>
      <p className="text-[11px] text-neutral-400">
        {formatCount(datum.count)} {datum.count === 1 ? 'receipt' : 'receipts'} ·{' '}
        {datum.share.toFixed(1)}%
      </p>
    </div>
  );
}

/** Short axis ticks: ₹1.2L / ₹45K, so long money strings do not crowd the axis. */
function compactMoney(value: number): string {
  const amount = Number.isFinite(value) ? value : 0;
  if (Math.abs(amount) >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
  if (Math.abs(amount) >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (Math.abs(amount) >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${amount.toFixed(0)}`;
}

export default function RevenueSummaryPage() {
  const navigate = useNavigate();

  const [summary, setSummary] = useState<HmsRevenueSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const result = await hospitalBillingApi.summary();
      setSummary(result);
      setLoadError(null);
    } catch (err) {
      const message = errorMessage(err);
      setSummary(null);
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const methodData = useMemo<MethodDatum[]>(() => {
    const rows = summary?.by_payment_method ?? [];
    const total = rows.reduce((sum, row) => sum + (row.amount ?? 0), 0);

    return rows
      .map((row, index) => {
        const amount = row.amount ?? 0;
        return {
          key: row.payment_method,
          label: paymentMethodLabel(row.payment_method),
          amount,
          amountLabel: formatMoney(amount),
          count: row.count ?? 0,
          share: total > 0 ? (amount / total) * 100 : 0,
          color: SERIES_COLORS[index % SERIES_COLORS.length],
          icon: PAYMENT_METHOD_ICONS[row.payment_method as HmsPaymentMethod] ?? 'fa-ellipsis',
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [summary]);

  const collectedTotal = useMemo(
    () => methodData.reduce((sum, row) => sum + row.amount, 0),
    [methodData],
  );

  const tiles = [
    {
      id: 'today',
      label: 'Revenue today',
      value: summary?.revenue_today ?? 0,
      icon: 'fa-calendar-day',
      accent: 'text-primary',
      iconClass: 'bg-primary-50 text-primary',
    },
    {
      id: 'month',
      label: 'Revenue this month',
      value: summary?.revenue_month ?? 0,
      icon: 'fa-chart-line',
      accent: 'text-emerald-700',
      iconClass: 'bg-emerald-50 text-emerald-700',
    },
    {
      id: 'outstanding',
      label: 'Outstanding total',
      value: summary?.outstanding_total ?? 0,
      icon: 'fa-hourglass-half',
      accent: 'text-rose-700',
      iconClass: 'bg-rose-50 text-rose-700',
    },
  ];

  const chartHeight = Math.max(220, methodData.length * 46 + 48);

  const chartSummaryText = methodData.length
    ? `Collection by payment method. ${methodData
        .map((row) => `${row.label} ${row.amountLabel}`)
        .join(', ')}.`
    : 'No collections recorded.';

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-6">
      <PageHeader
        title="Revenue Summary"
        subtitle="What has been collected, and what is still owed."
        icon="fa-solid fa-chart-pie"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Billing' },
          { label: 'Revenue' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/billing/outstanding')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary/50 hover:text-primary"
            >
              <i className="fa-solid fa-hourglass-half text-[11px]" aria-hidden />
              Outstanding
            </button>
            <button
              type="button"
              onClick={() => void loadSummary()}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:opacity-50"
            >
              <i
                className={`fa-solid fa-rotate-right text-[11px] ${loading ? 'fa-spin' : ''}`}
                aria-hidden
              />
              Refresh
            </button>
          </>
        }
      />

      {loading ? (
        <div className="rounded-xl border border-neutral-200 bg-white py-10">
          <Loader embedded label="Loading revenue summary..." />
        </div>
      ) : !summary ? (
        <div className="rounded-xl border border-neutral-200 bg-white">
          <EmptyState
            icon="fa-chart-simple"
            title="Revenue summary could not be loaded"
            description={loadError ?? 'Try again in a moment.'}
            actionLabel="Retry"
            onAction={() => void loadSummary()}
          />
        </div>
      ) : (
        <>
          {/* Headline tiles */}
          <section aria-label="Revenue headlines" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {tiles.map((tile) => (
              <div
                key={tile.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    {tile.label}
                  </span>
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tile.iconClass}`}
                  >
                    <i className={`fa-solid ${tile.icon} text-xs`} aria-hidden />
                  </span>
                </div>
                <p className={`mt-1.5 text-xl font-bold tabular-nums ${tile.accent}`}>
                  {formatMoney(tile.value)}
                </p>
              </div>
            ))}
          </section>

          {/* Collection by payment method */}
          <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-2xs sm:p-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-neutral-900">Collection by payment method</h2>
                <p className="text-[11px] text-neutral-500 sm:text-xs">
                  {formatMoney(collectedTotal)} collected across {methodData.length}{' '}
                  {methodData.length === 1 ? 'method' : 'methods'}
                </p>
              </div>
            </div>

            {methodData.length === 0 ? (
              <EmptyState
                compact
                icon="fa-chart-simple"
                title="No collections recorded yet"
                description="Once payments are recorded against invoices, the split by method appears here."
              />
            ) : (
              <>
                <div
                  role="img"
                  aria-label={chartSummaryText}
                  style={{ height: chartHeight }}
                  className="w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={methodData}
                      layout="vertical"
                      margin={{ top: 8, right: 72, bottom: 8, left: 8 }}
                      barCategoryGap="22%"
                    >
                      <CartesianGrid horizontal={false} stroke="#E5E7EB" strokeDasharray="3 3" />
                      <XAxis
                        type="number"
                        tickFormatter={compactMoney}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={{ stroke: '#E5E7EB' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={92}
                        tick={{ fontSize: 11, fill: '#374151' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip cursor={{ fill: 'rgba(13,148,136,0.06)' }} content={<ChartTooltip />} />
                      <Bar dataKey="amount" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                        {methodData.map((datum) => (
                          <Cell key={datum.key} fill={datum.color} />
                        ))}
                        <LabelList
                          dataKey="amountLabel"
                          position="right"
                          className="fill-neutral-700"
                          style={{ fontSize: 11, fontWeight: 600 }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Visible legend, which doubles as the readable data table. */}
                <div className="overflow-x-auto rounded-lg border border-neutral-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <caption className="px-3 pt-2.5 text-left text-[11px] font-semibold text-neutral-500">
                      Legend and figures for the chart above
                    </caption>
                    <thead>
                      <tr className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                        <th scope="col" className="px-3 py-2">
                          Method
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          Amount
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          Receipts
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          Share
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {methodData.map((datum) => (
                        <tr key={datum.key}>
                          <th scope="row" className="px-3 py-2 text-left font-semibold text-neutral-800">
                            <span className="flex items-center gap-2">
                              <span
                                aria-hidden
                                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                style={{ backgroundColor: datum.color }}
                              />
                              <i
                                className={`fa-solid ${datum.icon} text-[10px] text-neutral-400`}
                                aria-hidden
                              />
                              {datum.label}
                            </span>
                          </th>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums text-neutral-900">
                            {datum.amountLabel}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-neutral-600">
                            {formatCount(datum.count)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-neutral-600">
                            {datum.share.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-neutral-200 bg-neutral-50 text-neutral-900">
                        <th scope="row" className="px-3 py-2 text-left font-bold">
                          Total collected
                        </th>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums">
                          {formatMoney(collectedTotal)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatCount(methodData.reduce((sum, row) => sum + row.count, 0))}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">100.0%</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
