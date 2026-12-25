import { useMemo } from 'react'
import { usePermissions } from '@core/auth/permissions-context'
import { resolveHospitalHome, visibleHospitalNav } from '@shared/utils/hospitalNav'
import DualRailModuleSidebar from './DualRailModuleSidebar'

export interface HospitalSidebarNavProps {
  onNavigate?: () => void
  isMobile?: boolean
}

export function HospitalSidebarNav({ onNavigate, isMobile = false }: HospitalSidebarNavProps) {
  const { hasPermission } = usePermissions()

  // `hasPermission` is a new function on every render, and the sidebar resets
  // its open section when `sections` changes. Key on what is visible instead.
  const visible = visibleHospitalNav(hasPermission)
  const visibleKey = visible.flatMap((section) => section.items.map((item) => item.to)).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sections = useMemo(() => visible, [visibleKey])

  return (
    <DualRailModuleSidebar
      sections={sections}
      tagline="Hospital (HMS)"
      homePath={resolveHospitalHome(hasPermission) ?? '/hospital'}
      storageKey="hospital-sidebar"
      defaultCategoryId="front_desk"
      isMobile={isMobile}
      onNavigate={onNavigate}
    />
  )
}

export default HospitalSidebarNav
