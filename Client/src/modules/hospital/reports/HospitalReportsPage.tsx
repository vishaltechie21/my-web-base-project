import { ReportCenterPage } from '@shared/reports'
import { HOSPITAL_REPORTS } from './hospitalReports'

export default function HospitalReportsPage() {
  return <ReportCenterPage module="hospital" reports={HOSPITAL_REPORTS} document="hospital_report" />
}
