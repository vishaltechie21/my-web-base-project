import { useEffect, useState } from 'react'

type VLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full' | number

interface VLogoLoaderProps {
  size?: VLogoSize
  animate?: boolean
  showLabel?: string
  overlay?: boolean
  embedded?: boolean
  className?: string
}

const SIZE_MAP: Record<Exclude<VLogoSize, number>, number> = {
  xs: 24,
  sm: 40,
  md: 64,
  lg: 96,
  xl: 128,
  full: 160,
}

function resolveSize(size: VLogoSize): number {
  if (typeof size === 'number') return size
  return SIZE_MAP[size]
}

/** A wait shorter than this shows no loader at all, so quick screens do not blink. */
const SHOW_AFTER_MS = 200
/** One loader following another within this time carries straight on. */
const CARRY_ON_MS = 400

let lastShownAt = 0

function useQuietStart(enabled: boolean): string {
  const [carryOn] = useState(() => Date.now() - lastShownAt < CARRY_ON_MS)

  useEffect(() => {
    if (!enabled) return
    const mountedAt = Date.now()
    return () => {
      if (carryOn || Date.now() - mountedAt > SHOW_AFTER_MS) lastShownAt = Date.now()
    }
  }, [enabled, carryOn])

  return enabled && !carryOn ? 'loader-quiet-start' : ''
}

export default function VLogoLoader({
  size = 'md',
  animate = true,
  showLabel,
  overlay = false,
  embedded = false,
  className = '',
}: VLogoLoaderProps) {
  const px = resolveSize(size)
  const quietStart = useQuietStart(animate)
  const dotCount = 12
  const baseDotR = px * 0.045
  const orbitRadius = px * 0.48
  const cx = px / 2
  const cy = px / 2
  const scale = px / 64

  // Fixed dot positions around the ring — no rotation group
  const dots = Array.from({ length: dotCount }, (_, i) => {
    const angle = (i / dotCount) * 2 * Math.PI - Math.PI / 2
    const x = cx + orbitRadius * Math.cos(angle)
    const y = cy + orbitRadius * Math.sin(angle)
    // Each dot gets its own animation-delay so the "wave" travels around the ring
    const delay = (i / dotCount) * 1.6
    return { x, y, i, delay }
  })

  // Left arm of V: from top-left corner down to the bottom tip
  const leftArmD = `M ${cx - 17 * scale} ${cy - 12 * scale} L ${cx} ${cy + 14 * scale}`
  // Right arm of V: from bottom tip up to top-right corner
  const rightArmD = `M ${cx} ${cy + 14 * scale} L ${cx + 17 * scale} ${cy - 12 * scale}`

  // Stroke length approx — SVG strokeDasharray trick for draw/erase
  // Left arm length ≈ sqrt((17+0)²+(12+14)²)*scale
  const leftLen = Math.hypot(17, 26) * scale
  const rightLen = Math.hypot(17, 26) * scale

  const svgEl = (
    <svg
      width={px}
      height={px}
      viewBox={`0 0 ${px} ${px}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={`vg-${px}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2bd2bd" />
          <stop offset="100%" stopColor="#17a692" />
        </linearGradient>

        {animate && (
          <>
            {/* V break-and-join: dash offset draws the stroke on/off */}
            <style>{`
              @keyframes v-draw-left {
                0%   { stroke-dashoffset: ${leftLen};  opacity: 0.3; }
                40%  { stroke-dashoffset: 0;           opacity: 1;   }
                60%  { stroke-dashoffset: 0;           opacity: 1;   }
                100% { stroke-dashoffset: ${leftLen};  opacity: 0.3; }
              }
              @keyframes v-draw-right {
                0%   { stroke-dashoffset: ${rightLen}; opacity: 0.3; }
                40%  { stroke-dashoffset: 0;           opacity: 1;   }
                60%  { stroke-dashoffset: 0;           opacity: 1;   }
                100% { stroke-dashoffset: ${rightLen}; opacity: 0.3; }
              }
              .v-left-arm {
                stroke-dasharray: ${leftLen};
                stroke-dashoffset: ${leftLen};
                animation: v-draw-left 2.2s ease-in-out 0s infinite;
              }
              .v-right-arm {
                stroke-dasharray: ${rightLen};
                stroke-dashoffset: ${rightLen};
                animation: v-draw-right 2.2s ease-in-out 0.18s infinite;
              }
            `}</style>
          </>
        )}
      </defs>



      {/* V — two stroked arms that draw/erase */}
      {animate ? (
        <>
          <path
            d={leftArmD}
            stroke={`url(#vg-${px})`}
            strokeWidth={5.5 * scale}
            strokeLinecap="round"
            className="v-left-arm"
          />
          <path
            d={rightArmD}
            stroke={`url(#vg-${px})`}
            strokeWidth={5.5 * scale}
            strokeLinecap="round"
            className="v-right-arm"
          />
        </>
      ) : (
        /* Static filled V for non-animated usage (sidebar logo etc.) */
        <path
          d={`
            M ${cx - 17 * scale} ${cy - 12 * scale}
            L ${cx} ${cy + 14 * scale}
            L ${cx + 17 * scale} ${cy - 12 * scale}
            L ${cx + 10 * scale} ${cy - 12 * scale}
            L ${cx} ${cy + 3 * scale}
            L ${cx - 10 * scale} ${cy - 12 * scale}
            Z
          `}
          fill={`url(#vg-${px})`}
        />
      )}
    </svg>
  )

  if (overlay) {
    return (
      <div
        className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm ${quietStart} ${className}`}
      >
        {svgEl}
        {showLabel && (
          <p className="mt-4 text-neutral-600 text-base font-medium tracking-wide" style={{ animation: 'v-logo-pulse 2s ease-in-out infinite' }}>
            {showLabel}
          </p>
        )}
      </div>
    )
  }

  if (embedded) {
    return (
      <div className={`flex flex-col items-center justify-center py-10 ${quietStart} ${className}`}>
        {svgEl}
        {showLabel && (
          <p className="mt-3 text-neutral-500 text-sm font-medium">{showLabel}</p>
        )}
      </div>
    )
  }

  if (showLabel) {
    return (
      <div className={`flex flex-col items-center justify-center ${quietStart} ${className}`}>
        {svgEl}
        <p className="mt-3 text-neutral-500 text-sm font-medium">{showLabel}</p>
      </div>
    )
  }

  return (
    <span className={`inline-flex items-center justify-center ${quietStart} ${className}`}>
      {svgEl}
    </span>
  )
}
