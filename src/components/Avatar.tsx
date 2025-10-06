import { generateAvatarConfig } from '../utils/avatarUtils'

interface AvatarProps {
  name: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const sizeConfig = {
  sm: { size: 32, fontSize: 12 },
  md: { size: 40, fontSize: 16 },
  lg: { size: 48, fontSize: 20 },
  xl: { size: 64, fontSize: 24 }
}

export default function Avatar({ name, size = 'md', className = '' }: AvatarProps) {
  const config = generateAvatarConfig(name, sizeConfig[size])
  
  return (
    <div
      className={`${config.backgroundColor} ${config.textColor} rounded-full flex items-center justify-center font-semibold shadow-sm ${className}`}
      style={{
        width: `${config.size}px`,
        height: `${config.size}px`,
        fontSize: `${config.fontSize}px`
      }}
      title={name}
      aria-label={`Avatar for ${name}`}
    >
      {config.initials}
    </div>
  )
}
