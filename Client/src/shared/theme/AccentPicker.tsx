import { useRef, type ReactNode } from 'react'
import { useTheme } from '@shared/hooks/useTheme'
import { ACCENT_PRESETS, DEFAULT_ACCENT, ensureReadable } from './accent'

interface SwatchProps {
  label: string
  color?: string
  selected: boolean
  onClick: () => void
  children?: ReactNode
}

function Swatch({ label, color, selected, onClick, children }: SwatchProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={onClick}
      style={{ backgroundColor: color }}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-800 ${
        color ? 'text-white' : 'border border-dashed border-neutral-400 bg-white text-neutral-600'
      } ${selected ? 'ring-2 ring-neutral-800 ring-offset-2' : ''}`}
    >
      {selected ? <i className="fa-solid fa-check" aria-hidden /> : children}
    </button>
  )
}

export default function AccentPicker() {
  const { accent, setAccent } = useTheme()
  const customInputRef = useRef<HTMLInputElement>(null)

  const current = accent.toUpperCase()
  const isCustom = !ACCENT_PRESETS.some((preset) => preset.hex === current)
  const readable = ensureReadable(current)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 p-1">
        {ACCENT_PRESETS.map((preset) => (
          <Swatch
            key={preset.id}
            label={preset.label}
            color={preset.hex}
            selected={preset.hex === current}
            onClick={() => setAccent(preset.hex)}
          />
        ))}

        <span className="relative">
          <Swatch
            label="Custom color"
            color={isCustom ? readable : undefined}
            selected={isCustom}
            onClick={() => customInputRef.current?.click()}
          >
            <i className="fa-solid fa-eye-dropper" aria-hidden />
          </Swatch>
          {/* Kept next to its button so the browser opens the color dialog there. */}
          <input
            ref={customInputRef}
            type="color"
            tabIndex={-1}
            aria-hidden
            value={current.toLowerCase()}
            onChange={(event) => setAccent(event.target.value)}
            className="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
          />
        </span>
      </div>

      {readable !== current && (
        <p className="text-[11px] text-neutral-500" role="status">
          Darkened a little so text stays readable
        </p>
      )}

      {current !== DEFAULT_ACCENT && (
        <button
          type="button"
          onClick={() => setAccent(DEFAULT_ACCENT)}
          className="text-[11px] font-semibold text-primary underline cursor-pointer"
        >
          Reset to default
        </button>
      )}
    </div>
  )
}
