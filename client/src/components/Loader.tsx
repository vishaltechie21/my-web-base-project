import type { FC } from 'react'

interface LoaderProps {
  label?: string
  fullScreen?: boolean
  embedded?: boolean
  className?: string
}

interface SessionLike {
  name?: string
  role?: string
  organization_name?: string
  org_name?: string
}

function getAutoLabel(pathname: string): string {
  const path = pathname.toLowerCase()
  if (path.startsWith('/hrms/attendance')) return 'Loading attendance...'
  if (path.startsWith('/hrms/leaves')) return 'Loading leaves...'
  if (path.startsWith('/hrms/managedocuments') || path.startsWith('/hrms/documents')) return 'Loading documents...'
  if (path.startsWith('/hrms/performance')) return 'Loading performance...'
  if (path.startsWith('/hrms/tasks')) return 'Loading tasks...'
  if (path.startsWith('/hrms/onboarding')) return 'Loading onboarding...'
  if (path.startsWith('/hrms/offboarding')) return 'Loading offboarding...'
  if (path === '/hrms') return 'Loading dashboard data...'
  if (path.startsWith('/leads')) return 'Loading leads...'
  if (path.startsWith('/deals')) return 'Loading deals...'
  if (path.startsWith('/calls')) return 'Loading call data...'
  if (path.startsWith('/activities')) return 'Loading tasks...'
  if (path.startsWith('/organizations')) return 'Loading organizations...'
  if (path.startsWith('/projects')) return 'Loading projects...'
  if (path.startsWith('/dashboard')) return 'Loading dashboard data...'
  return 'Loading...'
}

function getOrganizationName(): string | null {
  try {
    const raw = localStorage.getItem('user_session')
    if (!raw) return null

    const session = JSON.parse(raw) as SessionLike
    if (session.organization_name && session.organization_name.trim()) return session.organization_name.trim()
    if (session.org_name && session.org_name.trim()) return session.org_name.trim()
    if (session.role === 'organization' && session.name && session.name.trim()) return session.name.trim()

    return null
  } catch {
    return null
  }
}

const Loader: FC<LoaderProps> = ({ label, fullScreen = false, embedded = false, className }) => {
  const orgName = getOrganizationName()
  const fallbackLabel = getAutoLabel(window.location.pathname)
  const effectiveLabel = label ?? (orgName ? `Loading ${orgName}...` : fallbackLabel)

  const loaderShell = (
    <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-8 text-center shadow-sm">
      <div className="mx-auto mb-4 h-12 w-12 rounded-full border-4 border-neutral-200 border-t-primary animate-spin" aria-hidden />
      <p className="text-base font-semibold text-neutral-800">{effectiveLabel}</p>
      {orgName ? <p className="mt-1 text-sm text-neutral-500">Organization: {orgName}</p> : null}
    </div>
  )

  if (fullScreen) {
    return (
      <div className={`min-h-screen flex items-center justify-center bg-neutral-50 px-4 py-8 ${className ?? ''}`}>
        <div className="w-full max-w-md">{loaderShell}</div>
      </div>
    )
  }

  if (embedded) {
    return (
      <div className={`py-8 sm:py-10 ${className ?? ''}`}>
        <div className="mx-auto w-full max-w-sm">{loaderShell}</div>
      </div>
    )
  }

  return (
    <div className={`mx-auto w-full max-w-7xl p-4 sm:p-6 ${className ?? ''}`}>
      <div className="mx-auto w-full max-w-md">{loaderShell}</div>
    </div>
  )
}

export default Loader
