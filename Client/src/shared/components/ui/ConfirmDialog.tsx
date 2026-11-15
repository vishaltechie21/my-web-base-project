import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'

export interface ConfirmDialogProps {
  isOpen: boolean
  title: string
  message: string | React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'primary' | 'warning'
  tone?: 'danger' | 'primary' | 'warning'
  loading?: boolean
  onConfirm: () => void | Promise<void>
  onCancel: () => void
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  tone,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const effectiveVariant = tone || variant

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, loading, onCancel])

  if (!isOpen || typeof document === 'undefined') return null

  const confirmBtnStyles =
    effectiveVariant === 'danger'
      ? 'bg-error text-white hover:bg-error/90 focus:ring-error/20'
      : effectiveVariant === 'warning'
      ? 'bg-amber-600 text-white hover:bg-amber-700 focus:ring-amber-500/20'
      : 'bg-primary text-white hover:bg-primary-dark focus:ring-primary/20'

  const content = (
    <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
      <div
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden transform transition-all"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div
              className={`flex items-center justify-center w-10 h-10 rounded-full shrink-0 ${
                effectiveVariant === 'danger'
                  ? 'bg-error-light text-error'
                  : effectiveVariant === 'warning'
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-primary-50 text-primary'
              }`}
            >
              <i
                className={`fa-solid ${
                  effectiveVariant === 'danger'
                    ? 'fa-triangle-exclamation'
                    : effectiveVariant === 'warning'
                    ? 'fa-circle-exclamation'
                    : 'fa-circle-question'
                } text-base`}
                aria-hidden
              />
            </div>
            <div className="min-w-0 flex-1">
              <h3 id="confirm-dialog-title" className="text-base font-bold text-neutral-900 leading-snug">
                {title}
              </h3>
              <div className="text-xs sm:text-sm text-neutral-500 mt-1 leading-relaxed">
                {message}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-neutral-50 border-t border-neutral-200">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-200/70 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg shadow-2xs focus:outline-none focus:ring-2 transition-all cursor-pointer disabled:opacity-50 ${confirmBtnStyles}`}
          >
            {loading && <i className="fa-solid fa-circle-notch fa-spin text-xs" aria-hidden />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}

export default ConfirmDialog
