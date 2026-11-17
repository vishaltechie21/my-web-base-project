import React from 'react'
import { Outlet } from 'react-router-dom'

export function PortalSetupLayout({ children }: { children?: React.ReactNode }) {
  return (
    <div className="w-full max-w-7xl mx-auto pb-10">
      {children || <Outlet />}
    </div>
  )
}

export default PortalSetupLayout
