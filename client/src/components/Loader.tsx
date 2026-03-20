import type { FC } from 'react'

interface LoaderProps {
  label?: string
  fullScreen?: boolean
  embedded?: boolean
  className?: string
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

const Loader: FC<LoaderProps> = ({ label, fullScreen = false, embedded = false, className }) => {
  const effectiveLabel = label ?? getAutoLabel(window.location.pathname)
  if (fullScreen) {
    return (
      <div className={`min-h-screen flex items-center justify-center bg-neutral-50 ${className ?? ''}`}>
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl" aria-hidden></i>
          </div>
          <p className="text-neutral-600 text-lg">{effectiveLabel}</p>
        </div>
      </div>
    )
  }

  if (embedded) {
    return (
      <div className={`py-12 text-center ${className ?? ''}`}>
        <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
          <i className="fas fa-spinner fa-spin text-primary text-2xl" aria-hidden></i>
        </div>
        <p className="text-neutral-600">{effectiveLabel}</p>
      </div>
    )
  }

  return (
    <div className={`mx-auto w-full max-w-7xl p-6 ${className ?? ''}`}>
      <div className="p-12 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
          <i className="fas fa-spinner fa-spin text-primary text-2xl" aria-hidden></i>
        </div>
        <p className="text-neutral-600 text-lg">{effectiveLabel}</p>
      </div>
    </div>
  )
}

export default Loader
