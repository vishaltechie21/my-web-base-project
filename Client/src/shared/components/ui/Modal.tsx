import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@shared/utils/cn';
import { EntrySection } from '@shared/components/workbench/entry/EntrySection';
import { PHONE_SAVE_BAR } from '@shared/components/workbench/tokens';
import { Button } from './Button';
import { FormSurfaceContext, useFormSurface } from './form-surface';

/**
 * The one modal in the app.
 *
 * Replaces the hand-rolled `fixed inset-0` overlays scattered across the
 * codebase, which each re-implemented some of this and skipped the rest. This
 * one handles, in one place: Escape to close, click-outside to close, locking
 * background scroll, moving focus into the dialog and restoring it on close,
 * and the ARIA wiring that makes it announce as a dialog.
 *
 * On narrow screens it becomes a bottom sheet, which is what the rest of the
 * app already does by hand.
 */
export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

const SIZES: Record<ModalSize, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
  full: 'sm:max-w-[95vw]',
};

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** FontAwesome class shown beside the title. */
  icon?: string;
  size?: ModalSize;
  children: React.ReactNode;
  /** Pinned action bar. Use `ModalActions` for the usual Cancel/Save pair. */
  footer?: React.ReactNode;
  /** Hide the X in the header. */
  hideCloseButton?: boolean;
  /** Ignore Escape and backdrop clicks — for a modal mid-save. */
  disableDismiss?: boolean;
  /** False for a form that a stray click outside must not throw away. */
  closeOnBackdrop?: boolean;
  className?: string;
  bodyClassName?: string;
}

/**
 * A popup, unless the page is showing its forms in place (see `form-surface`),
 * in which case the same content renders as a section of the page.
 */
export function Modal(props: ModalProps) {
  const surface = useFormSurface();
  return surface === 'inline' ? <InlineForm {...props} /> : <DialogModal {...props} />;
}

function InlineForm({ isOpen, title, subtitle, icon, children, footer, bodyClassName }: ModalProps) {
  if (!isOpen) return null;

  return (
    // Not clipped: a dropdown near the bottom has to be able to hang over.
    <EntrySection title={title} icon={icon} collapsible={false} className="!overflow-visible">
      <FormSurfaceContext.Provider value="entry">
        <div className={cn('px-3 py-2.5', bodyClassName)}>
          {subtitle && <p className="mb-2 text-[11px] text-neutral-500">{subtitle}</p>}
          {children}
        </div>
      </FormSurfaceContext.Provider>
      {footer && (
        <div className={cn('rounded-b-lg border-t border-neutral-200 bg-neutral-50/80 px-3 py-2', PHONE_SAVE_BAR)}>
          {footer}
        </div>
      )}
    </EntrySection>
  );
}

function DialogModal({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  size = 'md',
  children,
  footer,
  hideCloseButton = false,
  disableDismiss = false,
  closeOnBackdrop = true,
  className,
  bodyClassName,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useRef(`modal-title-${Math.random().toString(36).slice(2, 9)}`);

  const dismiss = useCallback(() => {
    if (!disableDismiss) onClose();
  }, [disableDismiss, onClose]);

  // Escape to close.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Only the dialog on top answers, or one press would close them all.
        const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
        if (open[open.length - 1] !== panelRef.current) return;
        event.stopPropagation();
        dismiss();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, dismiss]);

  // Lock background scroll, and put it back exactly as it was. Restoring the
  // previous inline value rather than clearing it keeps nested modals honest.
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  // Move focus into the dialog, and hand it back to whatever opened it.
  useEffect(() => {
    if (!isOpen) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;

    const panel = panelRef.current;
    if (panel) {
      const focusable = panel.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
      );
      (focusable ?? panel).focus({ preventScroll: true });
    }

    return () => {
      restoreFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center"
      role="presentation"
    >
      <div
        className="absolute inset-0 bg-neutral-900/50 backdrop-blur-[2px] animate-in fade-in-0"
        onClick={closeOnBackdrop ? dismiss : undefined}
        aria-hidden
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId.current : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden bg-white shadow-xl outline-none',
          'rounded-t-2xl sm:rounded-xl',
          'animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 sm:zoom-in-95',
          SIZES[size],
          className
        )}
      >
        {/* Grab handle, bottom-sheet affordance on mobile only. */}
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-neutral-300 sm:hidden" />

        {(title || !hideCloseButton) && (
          <div className="flex shrink-0 items-start gap-3 border-b border-neutral-200 px-4 py-3 sm:px-5">
            {icon && (
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-700">
                <i className={cn(icon, 'text-xs')} aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {title && (
                <h2 id={titleId.current} className="truncate text-sm font-bold text-neutral-900">
                  {title}
                </h2>
              )}
              {subtitle && <p className="mt-0.5 text-xs text-neutral-500">{subtitle}</p>}
            </div>
            {!hideCloseButton && (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon="fa-solid fa-xmark"
                aria-label="Close"
                onClick={dismiss}
                className="-mr-1 shrink-0"
              />
            )}
          </div>
        )}

        <div className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5', bodyClassName)}>
          <FormSurfaceContext.Provider value="dialog">{children}</FormSurfaceContext.Provider>
        </div>

        {footer && (
          <div className="shrink-0 border-t border-neutral-200 bg-neutral-50/80 px-4 py-3 sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

/** The usual right-aligned action row; side by side and full width on a phone. */
export function ModalActions({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const surface = useFormSurface();
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2 max-sm:[&>button]:min-h-11 max-sm:[&>button]:flex-1 sm:justify-end',
        surface === 'entry' && PHONE_SAVE_BAR,
        className
      )}
    >
      {children}
    </div>
  );
}

export default Modal;
