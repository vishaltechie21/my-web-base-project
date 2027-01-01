/**
 * Print formats: what an administrator can change about every printed page.
 *
 * Settings are layered, later ones winning: the app's defaults, the document's
 * own defaults, the organization's letterhead (`default`), then what was set
 * for that one document.
 */

export type PrintDocumentKey =
  | 'default'
  | 'hospital_prescription'
  | 'hospital_invoice'
  | 'hospital_receipt'
  | 'hospital_lab_report'
  | 'hospital_list'
  | 'hospital_report'
  | 'factory_document'
  | 'factory_bill'
  | 'factory_report'
  | 'crm_report'
  | 'hrms_report'
  | 'payslip'
  | 'form16'
  | 'accounts_report'
  | 'performance_report'

export interface PrintSettings {
  name: string
  tagline: string
  address: string
  phone: string
  email: string
  website: string
  taxId: string
  logoUrl: string
  showLogo: boolean
  showName: boolean
  showAddress: boolean
  showContact: boolean
  showTaxId: boolean
  /** `blank` leaves room for paper that already has a printed letterhead. */
  headerStyle: 'split' | 'centered' | 'blank'
  headerSpaceMm: number
  logoHeightMm: number
  accentColor: string
  font: 'sans' | 'serif'
  fontSizePt: number
  paper: 'A4' | 'A5' | 'Letter' | 'Legal' | '80mm' | '58mm'
  orientation: 'portrait' | 'landscape'
  marginMm: number
  title: string
  footerText: string
  showPrintedOn: boolean
  showSignature: boolean
  signatureLabel: string
  /** Printed as a QR code on receipts, so the customer can pay by scanning. */
  upiId: string
  hiddenSections: string[]
}

export type PrintOverrides = Partial<PrintSettings>

export interface PrintFormat extends PrintSettings {
  /** Only what this organization has set, for documents with older settings of their own. */
  custom: PrintOverrides
}

export interface OrganizationPrintFormats {
  organization: { id: string; name: string | null; address: string; logoUrl: string | null } | null
  formats: Partial<Record<PrintDocumentKey, PrintOverrides>>
  /** False until the print_formats table exists. */
  ready: boolean
}

export interface PrintDocument {
  key: PrintDocumentKey
  label: string
  group: string
  icon: string
  description: string
  defaults: PrintOverrides
  /** Parts of the page that can be left off the paper. */
  sections: Array<{ id: string; label: string }>
  /** Column headings of the sample shown in the editor. */
  sampleColumns: string[]
  /** Drawn at fixed positions on portrait A4, so paper settings do not apply. */
  fixedPaper?: boolean
  /** Printed on a thermal roll. Its paper settings do not follow the letterhead. */
  isRoll?: boolean
}

const BASE_SETTINGS: PrintSettings = {
  name: '',
  tagline: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  taxId: '',
  logoUrl: '',
  showLogo: true,
  showName: true,
  showAddress: true,
  showContact: true,
  showTaxId: true,
  headerStyle: 'split',
  headerSpaceMm: 35,
  logoHeightMm: 16,
  accentColor: '#0f766e',
  font: 'sans',
  fontSizePt: 9,
  paper: 'A4',
  orientation: 'portrait',
  marginMm: 12,
  title: '',
  footerText: '',
  showPrintedOn: false,
  showSignature: false,
  signatureLabel: 'Authorised Signatory',
  upiId: '',
  hiddenSections: [],
}

/** Short and long side of each paper. A roll has no length of its own. */
export const PAPER_MM: Record<PrintSettings['paper'], [number, number]> = {
  A4: [210, 297],
  A5: [148, 210],
  Letter: [216, 279],
  Legal: [216, 356],
  '80mm': [80, 200],
  '58mm': [58, 200],
}

const APP_LOGO = '/icons/v-logo-512.png'

export const PRINT_DOCUMENTS: PrintDocument[] = [
  {
    key: 'default',
    label: 'Letterhead for all',
    group: 'All documents',
    icon: 'fa-solid fa-stamp',
    description: 'Every document starts from this. Change one document below to make it different.',
    defaults: {},
    sections: [],
    sampleColumns: ['Item', 'Details', 'Amount'],
  },
  {
    key: 'hospital_prescription',
    label: 'Prescription',
    group: 'Hospital',
    icon: 'fa-solid fa-file-prescription',
    description: 'Printed from a prescription.',
    defaults: { title: 'Prescription', showSignature: true, signatureLabel: 'Signature & seal' },
    sections: [
      { id: 'alerts', label: 'Allergy and safety alerts' },
      { id: 'doctor', label: 'Doctor name, degrees and registration' },
      { id: 'clinical', label: 'Diagnosis and symptoms' },
      { id: 'tests', label: 'Lab tests advised' },
      { id: 'advice', label: 'Advice and instructions' },
      { id: 'follow_up', label: 'Follow-up date' },
    ],
    sampleColumns: ['Medicine', 'Dosage', 'Frequency', 'Duration'],
  },
  {
    key: 'hospital_invoice',
    label: 'Hospital Invoice',
    group: 'Hospital',
    icon: 'fa-solid fa-file-invoice',
    description: 'Printed from a hospital bill.',
    defaults: {
      title: 'Tax Invoice',
      footerText: 'This is a computer generated invoice and does not require a signature.',
    },
    sections: [
      { id: 'encounter', label: 'Visit details' },
      { id: 'payments', label: 'Payment history' },
      { id: 'notes', label: 'Notes' },
    ],
    sampleColumns: ['Description', 'Qty', 'Rate', 'Amount'],
  },
  {
    key: 'hospital_receipt',
    label: 'Pharmacy Receipt',
    group: 'Hospital',
    icon: 'fa-solid fa-receipt',
    description: 'The small bill from a thermal printer at the pharmacy counter.',
    defaults: { paper: '80mm', orientation: 'portrait', marginMm: 4, fontSizePt: 9 },
    sections: [
      { id: 'batch', label: 'Batch and expiry of each medicine' },
      { id: 'tax', label: 'GST included' },
      { id: 'upi', label: 'UPI code for the amount due' },
    ],
    sampleColumns: ['Medicine', 'Amount'],
    isRoll: true,
  },
  {
    key: 'hospital_lab_report',
    label: 'Lab Report',
    group: 'Hospital',
    icon: 'fa-solid fa-flask-vial',
    description: 'Printed from a laboratory order.',
    defaults: {
      title: 'Laboratory Report',
      footerText: 'Results relate only to the sample tested and should be read with the clinical picture.',
      showSignature: true,
      showPrintedOn: true,
    },
    sections: [
      { id: 'timings', label: 'Ordered, collected and reported times' },
      { id: 'result_notes', label: 'Notes under each test' },
      { id: 'method', label: 'Method of each test' },
      { id: 'qr', label: 'QR code to check the report is real' },
    ],
    sampleColumns: ['Test', 'Result', 'Unit', 'Reference range'],
  },
  {
    key: 'hospital_list',
    label: 'Patient List',
    group: 'Hospital',
    icon: 'fa-solid fa-hospital-user',
    description: 'The patient register, when printed.',
    defaults: { orientation: 'landscape', showPrintedOn: true },
    sections: [],
    sampleColumns: ['UHID', 'Name', 'Mobile', 'City'],
  },
  {
    key: 'hospital_report',
    label: 'Hospital Reports',
    group: 'Hospital',
    icon: 'fa-solid fa-chart-column',
    description: 'Everything in the Reports menu, sales reports and the scheduled drug register, when printed.',
    defaults: { orientation: 'landscape', showPrintedOn: true },
    sections: [],
    sampleColumns: ['Date', 'Bills', 'Billed', 'Collected'],
  },
  {
    key: 'factory_document',
    label: 'Factory Papers',
    group: 'Factory',
    icon: 'fa-solid fa-industry',
    description: 'Orders, receipts, issues, counts, job cards, job work challans and wage sheets.',
    defaults: { showSignature: true },
    sections: [
      { id: 'rates', label: 'Rates and amounts' },
      { id: 'notes', label: 'Notes and other details' },
    ],
    sampleColumns: ['Material', 'Quantity', 'Rate', 'Amount'],
  },
  {
    key: 'factory_bill',
    label: 'Factory Bills',
    group: 'Factory',
    icon: 'fa-solid fa-file-invoice',
    description: 'GST bills and credit notes. Write your bank details and terms in the footer.',
    defaults: { showSignature: true, showTaxId: false },
    sections: [
      { id: 'sizes', label: 'Sizes of each product' },
      { id: 'hsn', label: 'GST by HSN code' },
    ],
    sampleColumns: ['Product', 'HSN', 'Quantity', 'Rate', 'Amount'],
  },
  {
    key: 'factory_report',
    label: 'Factory Reports',
    group: 'Factory',
    icon: 'fa-solid fa-chart-column',
    description: 'Everything in the Reports menu of the factory.',
    defaults: { showPrintedOn: true },
    sections: [],
    sampleColumns: ['Product', 'Quantity', 'Sales', 'Cost'],
  },
  {
    key: 'crm_report',
    label: 'CRM Reports',
    group: 'CRM',
    icon: 'fa-solid fa-chart-column',
    description: 'Everything in the Reports menu of the CRM.',
    defaults: { showPrintedOn: true },
    sections: [],
    sampleColumns: ['Lead', 'Source', 'Status', 'Person'],
  },
  {
    key: 'hrms_report',
    label: 'HRMS Reports',
    group: 'HRMS',
    icon: 'fa-solid fa-chart-column',
    description: 'Everything in the Reports menu of HRMS.',
    defaults: { showPrintedOn: true },
    sections: [],
    sampleColumns: ['Employee', 'Department', 'Days', 'Net pay'],
  },
  {
    key: 'payslip',
    label: 'Payslip',
    group: 'HRMS',
    icon: 'fa-solid fa-file-invoice-dollar',
    description: 'Printed payslips and the payslip PDF. The salary lines still come from the payslip template.',
    defaults: { logoUrl: APP_LOGO },
    sections: [],
    sampleColumns: ['Earnings', 'Amount', 'Deductions', 'Amount'],
  },
  {
    key: 'form16',
    label: 'Form 16',
    group: 'HRMS',
    icon: 'fa-solid fa-file-invoice',
    description: 'The yearly salary and tax certificate PDF.',
    defaults: { logoUrl: APP_LOGO },
    sections: [],
    sampleColumns: ['Quarter', 'Salary paid', 'Tax deducted', 'Tax deposited'],
  },
  {
    key: 'accounts_report',
    label: 'Accounts Reports',
    group: 'Accounts',
    icon: 'fa-solid fa-scale-balanced',
    description: 'The accounts dashboard, vouchers, masters and reports, when printed.',
    defaults: { showPrintedOn: true },
    sections: [],
    sampleColumns: ['Ledger', 'Group', 'Debit', 'Credit'],
  },
  {
    key: 'performance_report',
    label: 'Performance Report',
    group: 'Administration',
    icon: 'fa-solid fa-chart-line',
    description: 'The team performance PDF.',
    defaults: { title: 'Performance Analytics', logoUrl: APP_LOGO, accentColor: '#14b8a6', footerText: 'CONFIDENTIAL - FOR INTERNAL MANAGEMENT USE ONLY', showPrintedOn: true },
    sections: [],
    sampleColumns: ['Work category', 'Duration', 'Actions', 'Share'],
    fixedPaper: true,
  },
]

export function printDocument(key: PrintDocumentKey): PrintDocument {
  return PRINT_DOCUMENTS.find((document) => document.key === key) ?? PRINT_DOCUMENTS[0]
}

/** What a document looks like before its own changes: the layer its editor starts from. */
export function inheritedSettings(
  key: PrintDocumentKey,
  data: OrganizationPrintFormats | undefined
): PrintSettings {
  const organization = data?.organization
  const document = printDocument(key)
  return {
    ...BASE_SETTINGS,
    ...document.defaults,
    ...(organization?.name && { name: organization.name }),
    ...(organization?.address && { address: organization.address }),
    ...(organization?.logoUrl && { logoUrl: organization.logoUrl }),
    ...(key !== 'default' && data?.formats.default),
    ...(document.isRoll && document.defaults),
  }
}

export function resolvePrintFormat(
  key: PrintDocumentKey,
  data: OrganizationPrintFormats | undefined
): PrintFormat {
  const own = data?.formats[key]
  return {
    ...inheritedSettings(key, data),
    ...own,
    custom: { ...data?.formats.default, ...own },
  }
}

/** Only what differs, so a later letterhead change still reaches this document. */
export function changedSettings(values: PrintSettings, inherited: PrintSettings): PrintOverrides {
  const names = Object.keys(BASE_SETTINGS) as Array<keyof PrintSettings>
  return Object.fromEntries(
    names
      .filter((name) => String(values[name]) !== String(inherited[name]))
      .map((name) => [name, values[name]])
  )
}

/** Keeps a section on screen but off the paper when the format leaves it out. */
export function sectionClass(format: PrintFormat, section: string): string {
  return format.hiddenSections.includes(section) ? 'print-hide' : ''
}

export function contactLine(format: PrintSettings): string {
  return [format.phone, format.email, format.website].filter(Boolean).join(' · ')
}

export function rollWidthMm(format: PrintSettings): number {
  return format.paper === '58mm' ? 58 : 80
}

/** Any UPI app reads this and fills in the shop, the amount and the bill number. */
export function upiLink(upiId: string, name: string, amount: number, note: string): string {
  const query = new URLSearchParams({ pa: upiId, pn: name, am: amount.toFixed(2), cu: 'INR', tn: note })
  // Some apps want the @ of the UPI ID as it is.
  return `upi://pay?${query.toString().replace(/\+/g, '%20').replace('%40', '@')}`
}
