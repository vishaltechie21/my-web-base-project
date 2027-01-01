/** Documents whose print format can be changed. `default` is the shared letterhead. */
export const PRINT_DOCUMENT_KEYS = [
  'default',
  'hospital_prescription',
  'hospital_invoice',
  'hospital_receipt',
  'hospital_lab_report',
  'hospital_list',
  'hospital_report',
  'factory_document',
  'factory_bill',
  'factory_report',
  'crm_report',
  'hrms_report',
  'payslip',
  'form16',
  'accounts_report',
  'performance_report',
] as const;

export type PrintDocumentKey = (typeof PRINT_DOCUMENT_KEYS)[number];
export type PrintFormatSettings = Record<string, string | number | boolean | string[]>;

export function isPrintDocumentKey(value: unknown): value is PrintDocumentKey {
  return PRINT_DOCUMENT_KEYS.includes(value as PrintDocumentKey);
}

const TEXT_LIMITS: Record<string, number> = {
  name: 120,
  tagline: 160,
  address: 300,
  phone: 60,
  email: 120,
  website: 120,
  taxId: 80,
  title: 80,
  footerText: 500,
  signatureLabel: 80,
  upiId: 80,
};
const FLAGS = ['showLogo', 'showName', 'showAddress', 'showContact', 'showTaxId', 'showSignature', 'showPrintedOn'];
const CHOICES: Record<string, readonly string[]> = {
  headerStyle: ['split', 'centered', 'blank'],
  paper: ['A4', 'A5', 'Letter', 'Legal', '80mm', '58mm'],
  orientation: ['portrait', 'landscape'],
  font: ['sans', 'serif'],
};
const RANGES: Record<string, readonly [number, number]> = {
  marginMm: [0, 40],
  headerSpaceMm: [0, 100],
  fontSizePt: [7, 16],
  logoHeightMm: [6, 50],
};
const MAX_LOGO_LENGTH = 350_000;

function isSafeLogo(value: string): boolean {
  return (
    /^https:\/\//i.test(value) ||
    /^data:image\/(png|jpe?g|webp);base64,/i.test(value) ||
    /^\/(?!\/)/.test(value)
  );
}

/**
 * Keeps known settings with usable values and drops the rest. Everything here
 * ends up in a stylesheet or on paper, so nothing passes through unchecked.
 */
export function cleanPrintSettings(input: unknown): PrintFormatSettings {
  const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const clean: PrintFormatSettings = {};

  for (const [key, limit] of Object.entries(TEXT_LIMITS)) {
    const value = source[key];
    if (typeof value === 'string') clean[key] = value.trim().slice(0, limit);
  }
  for (const key of FLAGS) {
    const value = source[key];
    if (typeof value === 'boolean') clean[key] = value;
  }
  for (const [key, allowed] of Object.entries(CHOICES)) {
    const value = source[key];
    if (typeof value === 'string' && allowed.includes(value)) clean[key] = value;
  }
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) clean[key] = Math.min(max, Math.max(min, value));
  }

  const { accentColor, logoUrl, hiddenSections } = source;
  if (typeof accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(accentColor)) clean.accentColor = accentColor;
  if (typeof logoUrl === 'string' && logoUrl.length <= MAX_LOGO_LENGTH && isSafeLogo(logoUrl)) clean.logoUrl = logoUrl;
  if (Array.isArray(hiddenSections)) {
    clean.hiddenSections = hiddenSections
      .filter((id): id is string => typeof id === 'string' && /^[a-z_]{1,40}$/.test(id))
      .slice(0, 30);
  }
  return clean;
}
