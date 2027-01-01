import { ReportCenterPage } from '@shared/reports'
import { CRM_REPORTS } from './crmReports'

export default function CrmReportsPage() {
  return <ReportCenterPage module="crm" reports={CRM_REPORTS} document="crm_report" />
}
