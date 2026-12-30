import { useMemo } from 'react'
import { usePermissions } from '@core/auth/permissions-context'
import { resolveFactoryHome, visibleFactoryNav } from '@shared/utils/factoryNav'
import DualRailModuleSidebar from './DualRailModuleSidebar'

interface FactorySidebarNavProps {
  onNavigate?: () => void
  isMobile?: boolean
}

export default function FactorySidebarNav({ onNavigate, isMobile = false }: FactorySidebarNavProps) {
  const { hasPermission } = usePermissions()

  // The sidebar resets its open section when `sections` changes, and
  // `hasPermission` is new on every render. Key on what is visible instead.
  const visible = visibleFactoryNav(hasPermission)
  const visibleKey = visible.flatMap((section) => section.items.map((item) => item.to)).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sections = useMemo(() => visible, [visibleKey])

  return (
    <DualRailModuleSidebar
      sections={sections}
      tagline="Factory"
      homePath={resolveFactoryHome(hasPermission) ?? '/factory'}
      storageKey="factory-sidebar"
      defaultCategoryId="stock"
      isMobile={isMobile}
      onNavigate={onNavigate}
    />
  )
}
