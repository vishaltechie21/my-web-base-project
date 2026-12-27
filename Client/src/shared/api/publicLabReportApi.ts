/** What the QR code on a lab report opens. Works without signing in. */
import { API_BASE_URL } from '@core/http/api';
import type { HmsPublicLabReport } from '@hospital/types';

export const labReportCheckUrl = (token: string) => `${window.location.origin}/lab-report/${token}`;

export async function getPublicLabReport(token: string): Promise<HmsPublicLabReport> {
  const response = await fetch(`${API_BASE_URL}/api/public/hospital/reports/${encodeURIComponent(token)}`).catch(() => {
    throw new Error('No connection. Check your internet and try again.');
  });
  const body = (await response.json().catch(() => null)) as { data?: HmsPublicLabReport; error?: string } | null;
  if (!response.ok || !body?.data) throw new Error(body?.error || 'Report not found');
  return body.data;
}
