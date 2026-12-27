import React from 'react'
import { Link } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import type { EssModuleKey } from '@hrms/portal/types'
import { isEssModuleAllowed } from '../utils/essModuleAccess'
import Loader from '@shared/components/Loader'

export function EssModuleGuard({
  module: moduleKey,
  children,
}: {
  module: EssModuleKey
  children: React.ReactNode
}) {
  const { data: profile, loading: profileLoading } = useProfile()
  const { data: settings, isLoading: settingsLoading } = usePortalSettings()

  if (profileLoading || settingsLoading) {
    return <Loader label="Checking self-service access..." />
  }

  const allowed = isEssModuleAllowed(settings, profile?.role, moduleKey)
  if (!allowed) {
    return (
      <div className="mx-auto w-full max-w-2xl py-14 px-4">
        <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center space-y-3 shadow-2xs">
          <div className="w-12 h-12 rounded-full bg-neutral-100 text-neutral-500 flex items-center justify-center mx-auto">
            <i className="fa-solid fa-lock text-lg" />
          </div>
          <h2 className="text-base font-bold text-neutral-900">Module Disabled</h2>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            This self-service section is currently disabled for your organization or role by Portal Setup.
          </p>
          <div className="pt-2">
            <Link
              to="/hrms/me"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 transition"
            >
              <i className="fa-solid fa-home text-xs" />
              <span>Back to Portal Home</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return <>{children}</>
}

export default EssModuleGuard
