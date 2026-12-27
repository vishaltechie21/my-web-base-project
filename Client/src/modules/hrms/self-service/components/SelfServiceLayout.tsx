import React from 'react'
import { Outlet } from 'react-router-dom'

export function SelfServiceLayout({ children }: { children?: React.ReactNode }) {
  return (
    <div className="w-full max-w-7xl mx-auto">
      {children || <Outlet />}
    </div>
  )
}

export default SelfServiceLayout
