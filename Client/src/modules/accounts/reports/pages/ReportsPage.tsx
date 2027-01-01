import { ReportCenterPage } from '@shared/reports'
import { ACCOUNTS_REPORTS } from '../accountsReports'

export const ReportsPage = () => <ReportCenterPage module="accounts" reports={ACCOUNTS_REPORTS} document="accounts_report" />
export default ReportsPage
