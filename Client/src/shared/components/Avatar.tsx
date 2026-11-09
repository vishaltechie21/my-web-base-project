import { generateAvatarConfig } from '@shared/utils/avatarUtils'

interface AvatarProps {
  name: string
  imageSrc?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const sizeConfig = {
  sm: { size: 32, fontSize: 12 },
  md: { size: 40, fontSize: 16 },
  lg: { size: 48, fontSize: 20 },
  xl: { size: 64, fontSize: 24 }
}

export default function Avatar({ name, imageSrc, size = 'md', className = '' }: AvatarProps) {
  const config = generateAvatarConfig(name, sizeConfig[size])
  const baseDimensions = {
    width: `${config.size}px`,
    height: `${config.size}px`
  }

  if (imageSrc) {
    return (
      <div
        className={`rounded-full overflow-hidden shadow-sm bg-neutral-200 ${className}`}
        style={baseDimensions}
        title={name}
        aria-label={`Avatar for ${name}`}
      >
        <img src={imageSrc} alt={name} className="h-full w-full object-cover" />
      </div>
    )
  }

  return (
    <div
      className={`${config.backgroundColor} ${config.textColor} rounded-full flex items-center justify-center font-semibold shadow-sm ${className}`}
      style={{
        ...baseDimensions,
        fontSize: `${config.fontSize}px`
      }}
      title={name}
      aria-label={`Avatar for ${name}`}
    >
      {config.initials}
    </div>
  )
}
