import { useMemo, useState } from 'react'

interface PieSegment {
  key: string
  label: string
  value: number
  color: string
  description?: string
}

interface UnitStatusPieChartProps {
  segments: PieSegment[]
  footerNote?: string
  showLegend?: boolean
}

const CHART_SIZE = 180
const RADIUS = CHART_SIZE / 2
const CENTER = CHART_SIZE / 2

const toRadians = (angle: number) => (angle * Math.PI) / 180

const describeArc = (startAngle: number, endAngle: number) => {
  const start = {
    x: CENTER + RADIUS * Math.cos(toRadians(startAngle)),
    y: CENTER + RADIUS * Math.sin(toRadians(startAngle))
  }
  const end = {
    x: CENTER + RADIUS * Math.cos(toRadians(endAngle)),
    y: CENTER + RADIUS * Math.sin(toRadians(endAngle))
  }

  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1'

  return [
    `M ${CENTER} ${CENTER}`,
    `L ${start.x} ${start.y}`,
    `A ${RADIUS} ${RADIUS} 0 ${largeArcFlag} 1 ${end.x} ${end.y}`,
    'Z'
  ].join(' ')
}

export default function UnitStatusPieChart({
  segments,
  footerNote,
  showLegend = true
}: UnitStatusPieChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)

  const { arcs, total } = useMemo(() => {
    const sum = segments.reduce((acc, item) => acc + item.value, 0)
    if (sum === 0) {
      return {
        total: 0,
        arcs: [
          {
            path: describeArc(0, 359.999),
            color: 'var(--color-gray-200)',
            key: 'empty',
            value: 0
          }
        ]
      }
    }

      let cumulative = -90 // start at top
    const mapped = segments
      .filter(segment => segment.value > 0)
      .map(segment => {
        const sweepAngle = (segment.value / sum) * 360
        const startAngle = cumulative
        const endAngle = cumulative + sweepAngle
        cumulative = endAngle
        return {
          path: describeArc(startAngle, endAngle),
          color: segment.color,
          key: segment.key,
          value: segment.value
        }
      })

    return { arcs: mapped, total: sum }
  }, [segments])

  const activeSegment = hoveredKey ? segments.find(segment => segment.key === hoveredKey) : null

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-center lg:items-start">
      <div className="relative">
        <svg
          width={CHART_SIZE}
          height={CHART_SIZE}
          viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}
          className="drop-shadow-md"
        >
          <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="var(--color-background-secondary)" />
          {arcs.map(arc => (
            <path
              key={arc.key || arc.color}
              d={arc.path}
              fill={arc.color}
              opacity={hoveredKey && arc.key !== hoveredKey ? 0.4 : 1}
              className="transition-opacity duration-200 cursor-pointer"
              onMouseEnter={() => setHoveredKey(arc.key)}
              onMouseLeave={() => setHoveredKey(null)}
            ></path>
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-3xl font-bold text-neutral-900">{total}</span>
          <span className="text-xs uppercase text-neutral-700 tracking-wide">Units</span>
        </div>
        {activeSegment && (
          <div className="absolute left-1/2 -bottom-4 -translate-x-1/2 bg-neutral-900 text-white text-xs px-3 py-1.5 rounded-lg shadow-lg pointer-events-none whitespace-nowrap">
            {activeSegment.label}: <span className="font-semibold">{activeSegment.value}</span>
          </div>
        )}
      </div>

      {showLegend && (
        <div className="flex-1 space-y-2 w-full">
          {segments.length === 0 || segments.every(segment => segment.value === 0) ? (
            <p className="text-sm text-neutral-500">No unit data available for this view.</p>
          ) : (
            segments.map(segment => (
              <div
                key={segment.key}
                className="flex items-center justify-between border border-neutral-100 rounded-lg px-3 py-2 bg-white shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full inline-block border border-neutral-200"
                    style={{ backgroundColor: segment.color }}
                  ></span>
                  <div>
                    <p className="text-sm font-semibold text-neutral-800">{segment.label}</p>
                    {segment.description && <p className="text-xs text-neutral-500">{segment.description}</p>}
                  </div>
                </div>
                <div className="text-neutral-800 font-bold text-base">{segment.value}</div>
              </div>
            ))
          )}
          {footerNote && (
            <p className="text-[11px] text-neutral-400 uppercase tracking-wide mt-2">{footerNote}</p>
          )}
        </div>
      )}
    </div>
  )
}

