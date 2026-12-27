import type { ReactNode } from 'react';
import Loader from '@shared/components/Loader';

interface PayrollAccessGateProps {
  loading: boolean;
  hasPayrollAccess: boolean;
  effectiveOrgId: string | null;
  loadingLabel?: string;
  children: ReactNode;
}

export default function PayrollAccessGate({
  loading,
  hasPayrollAccess,
  effectiveOrgId,
  loadingLabel = 'Loading Payroll Workspace...',
  children,
}: PayrollAccessGateProps) {
  if (loading) {
    return <Loader label={loadingLabel} />;
  }

  if (!hasPayrollAccess) {
    return (
      <div className="mx-auto w-full max-w-4xl py-12 px-4">
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2 shadow-2xs">
          <i className="fas fa-lock text-3xl text-rose-500" />
          <h2 className="text-lg font-bold text-neutral-900">Payroll Access Restricted</h2>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            You do not currently have payroll permissions assigned. Contact your Organization Administrator to grant view, processing, or approval rights.
          </p>
        </div>
      </div>
    );
  }

  if (!effectiveOrgId) {
    return (
      <div className="mx-auto w-full max-w-4xl py-12 px-4">
        <div className="bg-primary-50 rounded-2xl border border-primary-100 p-8 text-center space-y-2 shadow-2xs">
          <i className="fas fa-building text-3xl text-primary" />
          <h2 className="text-lg font-bold text-neutral-900">No Organization Selected</h2>
          <p className="text-xs text-neutral-500">
            Select an organization from the HRMS switcher to configure and process payroll.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
