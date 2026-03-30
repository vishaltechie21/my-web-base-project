import type { FC } from 'react'

interface LoaderProps {
  label?: string
  fullScreen?: boolean
  embedded?: boolean
  className?: string
}

const Loader: FC<LoaderProps> = ({ fullScreen = false, embedded = false, className }) => {
  const loaderShell = (
    <div className="flex items-center justify-center">
      <img
        src="/logo.png"
        alt="Company logo"
        className="h-20 w-20 object-contain animate-pulse sm:h-24 sm:w-24"
      />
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
