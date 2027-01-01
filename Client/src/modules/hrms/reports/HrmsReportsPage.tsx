import { ReportCenterPage } from '@shared/reports'
import Loader from '@shared/components/Loader'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { useProfile } from '@shared/hooks/useProfile'
import { useMemo } from 'react'
import { hrmsReports } from './hrmsReports'

export default function HrmsReportsPage() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const reports = useMemo(() => profile && hrmsReports(profile), [profile])
  if (!reports || !organizationId) return <Loader embedded />
  return <ReportCenterPage module="hrms" reports={reports} document="hrms_report" organizationId={organizationId} />
}
