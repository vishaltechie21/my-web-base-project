import type { KeyboardEvent } from 'react';

const FOCUSABLE_SELECTOR = [
  'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([disabled]):not([readonly])',
  'select:not([disabled])',
  'textarea:not([disabled]):not([readonly])',
].join(', ');

export interface ErpKeyDownOptions {
  /** Called when user presses Ctrl+S / Cmd+S or Ctrl+Enter / Cmd+Enter. */
  onSave?: () => void;
  /** Called when user presses Escape (when not inside an open popup/combobox). */
  onCancel?: () => void;
}

/**
 * Keyboard handler for dense ERP data-entry forms:
 * - `Enter` on an input or select jumps focus to the next field (or submits on the last field).
 * - `Enter` inside a textarea keeps normal newline behavior; `Ctrl+Enter` saves.
 * - `Ctrl+S` / `Cmd+S` saves immediately from any field.
 * - `Escape` calls `onCancel` when no combobox/listbox popup is open.
 */
export function handleErpKeyDown(
  event: KeyboardEvent<HTMLFormElement>,
  options: ErpKeyDownOptions = {}
): void {
  const form = event.currentTarget;
  const target = event.target as HTMLElement | null;
  if (!target) return;

  const isMod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  if (isMod && (key === 's' || key === 'enter')) {
    event.preventDefault();
    if (options.onSave) {
      options.onSave();
    } else {
      form.requestSubmit();
    }
    return;
  }

  if (event.key === 'Escape') {
    const isPopupOpen =
      target.getAttribute('aria-expanded') === 'true' ||
      target.getAttribute('role') === 'combobox';
    if (!isPopupOpen && options.onCancel) {
      event.preventDefault();
      options.onCancel();
    }
    return;
  }

  if (event.key !== 'Enter' || isMod || event.shiftKey || event.altKey) {
    return;
  }

  const tag = target.tagName.toLowerCase();
  if (tag === 'textarea' || tag === 'button' || tag === 'a') {
    return;
  }

  // Let open combobox/autocomplete popups handle Enter themselves.
  if (
    target.getAttribute('role') === 'combobox' &&
    target.getAttribute('aria-expanded') === 'true'
  ) {
    return;
  }

  if (target.dataset.erpNoEnter === 'true') {
    return;
  }

  const fields = Array.from(form.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null && el.tabIndex !== -1
  );

  const currentIndex = fields.indexOf(target);
  if (currentIndex === -1) return;

  event.preventDefault();

  const nextField = fields[currentIndex + 1];
  if (nextField) {
    nextField.focus();
    if (nextField instanceof HTMLInputElement && nextField.type === 'text') {
      nextField.select();
    }
  } else if (options.onSave) {
    options.onSave();
  } else {
    form.requestSubmit();
  }
}
