import type { ReactNode } from 'react'

export default function VishrayLoader({
  brand = 'Vishray',
  className = '',
  label
}: {
  brand?: string
  label?: ReactNode
  className?: string
}) {
  return (
    <div
      className={`relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-theme ${className}`}
      aria-busy="true"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-50 blur-[100px] animate-pulse" />
      </div>

      <div className="relative z-10 flex flex-col items-center">
        <div className="relative mb-8 flex h-32 w-32 items-center justify-center">
          <svg
            className="absolute inset-0 h-full w-full animate-spin"
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="vishray-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--color-primary-light)" />
                <stop offset="100%" stopColor="var(--color-primary-dark)" />
              </linearGradient>
            </defs>

            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="var(--color-gray-200)"
              strokeWidth="2"
            />
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="url(#vishray-grad)"
              strokeWidth="3"
              strokeDasharray="80 250"
              strokeLinecap="round"
            />
          </svg>

          <svg
            width="60"
            height="60"
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="vishray-v-glow"
            aria-hidden="true"
          >
            <path
              d="M 15 20 L 50 85 L 85 20"
              stroke="url(#vishray-grad)"
              strokeWidth="14"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="vishray-v-path"
            />
          </svg>
        </div>

        <div className="relative flex h-10 items-center justify-center overflow-hidden">
          <h1 className="vishray-brand-text text-theme-primary">
            {brand}
          </h1>
        </div>

        {label ? (
          <div className="mt-3 text-sm text-theme-secondary">{label}</div>
        ) : null}
      </div>
    </div>
  )
}

