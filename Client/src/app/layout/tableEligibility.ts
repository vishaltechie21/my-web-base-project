/** Which tables the app-wide table treatments may touch. */
export function isEligibleTable(table: HTMLTableElement): boolean {
  // Ignore nested tables
  if (table.parentElement?.closest('table')) return false
  // Ignore tables inside dialogs/datepickers/calendars/editors
  if (table.closest('.react-datepicker, .swal2-container, [role="grid"], .tox-tinymce')) return false
  // A print preview shows the paper as it will come out
  if (table.closest('[data-print-preview]')) return false
  // Ignore invisible tables (e.g. hidden md:block on mobile viewport)
  if (table.getBoundingClientRect().width === 0) return false
  // Require a table header (skips layout/calendar grids without th)
  if (!table.querySelector('thead th')) return false
  return true
}
