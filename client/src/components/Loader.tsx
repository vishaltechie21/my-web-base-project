import type { FC } from 'react'
import VishrayLoader from './VishrayLoader'

interface LoaderProps {
  label?: string
  fullScreen?: boolean
  embedded?: boolean
  className?: string
}

const Loader: FC<LoaderProps> = ({ label, fullScreen = false, embedded = false, className }) => {
  const loaderShell = (
    <VishrayLoader
      brand="Vishray"
      label={label}
      className={className ?? ''}
    />
  )

  if (fullScreen) {
    return loaderShell
  }

  if (embedded) {
    return (
      <div className={`py-8 sm:py-10 ${className ?? ''}`}>
        <div className="mx-auto w-full max-w-sm">
          <VishrayLoader brand="Vishray" label={label} className="min-h-[18rem]" />
        </div>
      </div>
    )
  }

  return (
    <div className={`mx-auto w-full max-w-7xl p-4 sm:p-6 ${className ?? ''}`}>
      <div className="mx-auto w-full max-w-md">
        <VishrayLoader brand="Vishray" label={label} className="min-h-[22rem]" />
      </div>
    </div>
  )
}

export default Loader
