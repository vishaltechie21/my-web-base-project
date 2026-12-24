/** Id the printable invoice sheet must carry for the print rules below to work. */
export const INVOICE_PRINT_ROOT_ID = 'hms-invoice-print-root';

/** Put this class on anything inside the sheet that must not be printed. */
export const PRINT_HIDE_CLASS = 'hms-print-hide';

/** Put this class on anything that must be shown when printing, whatever the
 *  responsive classes say (the paper width is not the viewport width). */
export const PRINT_SHOW_CLASS = 'hms-print-show';

/**
 * A4 print stylesheet for the invoice.
 *
 * `visibility: hidden` on everything, then visible again inside the invoice
 * root, strips the app chrome (sidebar, top bar, tab strip, toasts, modals)
 * without this page needing to know any of the layout's class names.
 */
const PRINT_CSS = `
@media print {
  @page {
    size: A4 portrait;
    margin: 12mm 10mm;
  }

  html, body {
    background: #ffffff !important;
    height: auto !important;
    overflow: visible !important;
  }

  body * {
    visibility: hidden !important;
    box-shadow: none !important;
    animation: none !important;
    transition: none !important;
  }

  #${INVOICE_PRINT_ROOT_ID},
  #${INVOICE_PRINT_ROOT_ID} * {
    visibility: visible !important;
  }

  #${INVOICE_PRINT_ROOT_ID} {
    position: absolute !important;
    inset: 0 auto auto 0 !important;
    width: 100% !important;
    max-width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    border-radius: 0 !important;
    background: #ffffff !important;
    color: #111827 !important;
    font-size: 11pt !important;
  }

  #${INVOICE_PRINT_ROOT_ID} .${PRINT_HIDE_CLASS} {
    display: none !important;
  }

  /* Paper is wider than the mobile breakpoint, but never trust that: force the
     tabular layout on and the stacked mobile cards off. */
  #${INVOICE_PRINT_ROOT_ID} .${PRINT_SHOW_CLASS} {
    display: block !important;
  }

  #${INVOICE_PRINT_ROOT_ID} table {
    width: 100% !important;
    border-collapse: collapse !important;
    page-break-inside: auto;
  }

  #${INVOICE_PRINT_ROOT_ID} thead {
    display: table-header-group;
  }

  #${INVOICE_PRINT_ROOT_ID} tr,
  #${INVOICE_PRINT_ROOT_ID} .hms-print-block {
    page-break-inside: avoid;
  }

  #${INVOICE_PRINT_ROOT_ID} th,
  #${INVOICE_PRINT_ROOT_ID} td {
    border-color: #d4d4d4 !important;
    color: #111827 !important;
  }

  #${INVOICE_PRINT_ROOT_ID} .hms-print-muted {
    color: #4b5563 !important;
  }
}
`;

/** Injects the invoice print rules. Render once, inside the detail page. */
export default function InvoicePrintStyles() {
  return <style media="print">{PRINT_CSS}</style>;
}
