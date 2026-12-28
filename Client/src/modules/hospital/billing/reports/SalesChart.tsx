/** Billed against collected, period by period. */
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney } from '../components/billingFormat';
import type { PeriodTotal } from './salesReport';

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const INK = '#4B5563';

export default function SalesChart({ rows }: { rows: PeriodTotal[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%" maxBarSize={28}>
          <CartesianGrid vertical={false} stroke="#E5E7EB" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: INK }} axisLine={{ stroke: '#D1D5DB' }} tickLine={false} minTickGap={12} />
          <YAxis width={52} tickFormatter={(value: number) => `₹${compact.format(value)}`} tick={{ fontSize: 11, fill: INK }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(value) => formatMoney(Number(value))} cursor={{ fill: 'rgba(0,0,0,0.04)' }} contentStyle={{ borderRadius: 8, fontSize: 12 }} itemStyle={{ color: '#111827' }} />
          <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12 }} formatter={(name) => <span style={{ color: INK }}>{name}</span>} />
          <Bar dataKey="billed" name="Billed" fill="#0D9488" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="collected" name="Collected" fill="#7C3AED" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
