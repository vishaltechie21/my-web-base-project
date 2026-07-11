import type { FC } from 'react'
import VLogoLoader from './VLogoLoader'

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
      <VLogoLoader
        size="full"
        overlay
        showLabel={effectiveLabel}
        className={className}
      />
    )
  }

  if (embedded) {
    return (
      <VLogoLoader
        size="lg"
        embedded
        showLabel={effectiveLabel}
        className={className}
      />
    )
  }

  return (
    <VLogoLoader
      size="md"
      embedded
      showLabel={effectiveLabel}
      className={className}
    />
  )
}

export default Loader
