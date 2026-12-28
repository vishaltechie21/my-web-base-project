import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'

interface ChartDataItem {
  name: string
  value: number
  color: string
}

interface DashboardDoughnutChartProps {
  data: ChartDataItem[]
  centerValue: string | number
  centerLabel: string
  height?: number
}

export default function DashboardDoughnutChart({
  data,
  centerValue,
  centerLabel,
  height = 160
}: DashboardDoughnutChartProps) {
  // Prevent division by zero
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const chartData = total > 0 ? data : [{ name: 'Empty', value: 1, color: '#f3f4f6' }]

  return (
    <div className="relative w-full min-w-[96px] flex items-center justify-center" style={{ height }}>
      <ResponsiveContainer width="100%" height={height} minWidth={96}>
        <PieChart>
          <Pie
            data={chartData}
            cx="50%"
            cy="50%"
            innerRadius="65%"
            outerRadius="88%"
            paddingAngle={2}
            dataKey="value"
          >
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>

      {/* Central absolute text overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-base sm:text-lg font-extrabold text-neutral-800 tracking-tight leading-none">
          {centerValue.toLocaleString()}
        </span>
        <span className="text-[9px] font-semibold text-neutral-400 tracking-wider uppercase mt-0.5">
          {centerLabel}
        </span>
      </div>
    </div>
  )
}
