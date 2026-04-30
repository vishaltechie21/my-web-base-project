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
  
  const Spinner = () => (
    <div className="premium-loader">
      <div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div>
    </div>
  )

  if (fullScreen) {
    return (
      <div className={`loader-overlay ${className ?? ''}`}>
        <div className="text-center">
          <div className="mb-6 flex justify-center transform scale-75">
            <Spinner />
          </div>
          <p className="text-neutral-600 text-xl font-medium tracking-wide animate-pulse">{effectiveLabel}</p>
        </div>
      </div>
    )
  }

  if (embedded) {
    return (
      <div className={`py-12 flex flex-col items-center justify-center text-center ${className ?? ''}`}>
        <div className="mb-4 flex justify-center transform scale-50">
          <Spinner />
        </div>
        <p className="text-neutral-500 font-medium">{effectiveLabel}</p>
      </div>
    )
  }

  return (
    <div className={`flex flex-col items-center justify-center py-12 ${className ?? ''}`}>
      <div className="mb-4 flex justify-center transform scale-50">
        <Spinner />
      </div>
      <p className="text-neutral-500 font-medium">{effectiveLabel}</p>
    </div>
  )
}


export default Loader
