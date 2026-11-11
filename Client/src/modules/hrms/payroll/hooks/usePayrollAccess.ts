import { useProfile } from '@shared/hooks/useProfile';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { usePermissions } from '@core/auth/permissions-context';

export function usePayrollAccess() {
  const { data: profile, loading: profileLoading } = useProfile();
  const { organization, organizationId, loading: orgLoading } = useHRMSOrganization();
  const { hasPermission } = usePermissions();

  const isAdminApprover = Boolean(
    profile?.role === 'administrator' ||
      profile?.role === 'organization' ||
      hasPermission('approve_payroll_admin') ||
      hasPermission('approve_payroll_org')
  );

  const hasAnyHrPayrollPerm = Boolean(
    hasPermission('manage_payroll_management') ||
      hasPermission('view_payroll') ||
      hasPermission('generate_payroll') ||
      hasPermission('configure_payroll') ||
      hasPermission('approve_payroll_admin') ||
      hasPermission('approve_payroll_org')
  );

  const hasPayrollAccess =
    isAdminApprover ||
    profile?.role === 'hr' ||
    hasAnyHrPayrollPerm;

  const canConfigurePayroll = Boolean(
    isAdminApprover ||
      hasPermission('configure_payroll') ||
      hasPermission('manage_payroll_management')
  );

  const canProcessPayroll = Boolean(
    isAdminApprover ||
      profile?.role === 'hr' ||
      hasPermission('generate_payroll') ||
      hasPermission('manage_payroll_management')
  );

  const effectiveOrgId = hasPayrollAccess ? organizationId : null;
  const loading = Boolean(
    profileLoading || (profile?.role === 'administrator' && orgLoading)
  );

  return {
    profile,
    organization,
    organizationId,
    effectiveOrgId,
    loading,
    isAdminApprover,
    hasPayrollAccess,
    canConfigurePayroll,
    canProcessPayroll,
  };
}
