import { ReportCenterPage } from '@shared/reports'
import { FACTORY_REPORTS } from './factoryReports'

export default function FactoryReportsPage() {
  return <ReportCenterPage module="factory" reports={FACTORY_REPORTS} document="factory_report" />
}
