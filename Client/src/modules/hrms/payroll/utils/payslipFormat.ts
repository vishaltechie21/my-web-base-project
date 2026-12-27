import type { PrintFormat } from '@shared/print';
import type { PayslipDetailPayload } from '../types';

const STANDARD_NOTE =
  'This is a computer-generated electronic payslip and does not require a physical signature.';

/**
 * The payslip's look. Payroll settings have their own payslip template, which
 * still applies; a print format set by the administrator wins over it.
 */
export function payslipFormat(
  format: PrintFormat,
  payload: PayslipDetailPayload | null | undefined
): PrintFormat {
  const { header, footer } = payload?.template?.layout ?? {};
  return {
    ...format,
    name: format.name || payload?.organizationName || 'Organization Payroll',
    address: format.address || payload?.organizationAddress || '',
    showLogo: header?.showLogo !== false,
    showName: header?.companyName !== false,
    showAddress: header?.showAddress !== false,
    accentColor: header?.primaryColor || format.accentColor,
    footerText: footer?.note || STANDARD_NOTE,
    showSignature: footer?.showSignatory === true,
    signatureLabel: footer?.signatoryLabel || format.signatureLabel,
    ...format.custom,
  };
}
