/**
 * Names and icons of the administration pages, for the workspace tabs and the
 * top bar. Without an entry both fall back to the last part of the address,
 * which reads as "Create" or as a record id.
 */
export interface PageInfo {
  title: string
  icon: string
}

const PAGES: Array<[path: string, title: string, icon: string]> = [
  ['/superadmin/dashboard', 'Dashboard', 'fas fa-chart-pie'],
  ['/organizations', 'Organizations', 'fas fa-building'],
  ['/organizations/create', 'Add Organization', 'fas fa-building-circle-check'],
  ['/organizations/tokens', 'Organization Tokens', 'fas fa-key'],
  ['/organizations/access', 'Organization Access', 'fas fa-shield-halved'],
  ['/users', 'Users', 'fas fa-users'],
  ['/channel-partners', 'Channel Partners', 'fas fa-handshake'],
  ['/independent-team', 'Independent Agents', 'fas fa-people-group'],
  ['/analytics', 'Analytics', 'fas fa-chart-line'],
  ['/subscriptions/plans', 'Plans', 'fas fa-list-ul'],
  ['/subscriptions/active', 'Subscriptions', 'fas fa-credit-card'],
  ['/subscriptions/create', 'Create Subscription', 'fas fa-file-invoice-dollar'],
  ['/subscriptions/requests', 'Subscription Requests', 'fas fa-file-invoice'],
  ['/my-subscription', 'My Subscription', 'fas fa-credit-card'],
  ['/active-sessions', 'Active Sessions', 'fas fa-user-clock'],
  ['/performance-reports', 'Performance Reports', 'fas fa-chart-line'],
  ['/activity-logs', 'Activity Logs', 'fas fa-file-signature'],
  ['/settings/print-formats', 'Print Formats', 'fas fa-print'],
  ['/settings/database-studio', 'Database Studio', 'fas fa-database'],
  ['/tools/notification', 'Communication Test', 'fas fa-paper-plane'],
  ['/permission', 'Permissions', 'fas fa-shield-halved'],
  ['/profile', 'My Profile', 'fas fa-user-circle'],
  ['/feedback', 'Feedback', 'fas fa-comment-dots'],
  ['/feedback/create', 'New Feedback', 'fas fa-comment-dots'],
  ['/support-tickets', 'Support Tickets', 'fas fa-headset'],
]

const BY_PATH = new Map(PAGES.map(([path, title, icon]) => [path, { title, icon }]))

/** Undefined when the address is not an administration page. */
export function adminPageInfo(pathname: string): PageInfo | undefined {
  const path = pathname.replace(/\/+$/, '')
  const known = BY_PATH.get(path) ?? BY_PATH.get(path.replace(/^\/superadmin(?=\/)/, ''))
  if (known) return known
  const organizationPage = path.match(/^(?:\/superadmin)?\/organizations\/[^/]+(\/access|\/team)?$/)
  if (organizationPage) {
    if (organizationPage[1] === '/access') return { title: 'Organization Access', icon: 'fas fa-shield-halved' }
    if (organizationPage[1] === '/team') return { title: 'Organization Team', icon: 'fas fa-users' }
    return { title: 'Organization Details', icon: 'fas fa-building' }
  }
  if (/^\/feedback\/[^/]+$/.test(path)) return { title: 'Feedback Details', icon: 'fas fa-comment-dots' }
  return undefined
}
