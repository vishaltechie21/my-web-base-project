// Avatar generation utilities
export interface AvatarConfig {
  size?: number
  fontSize?: number
  backgroundColor?: string
  textColor?: string
}

// Predefined color schemes for avatars
const avatarColors = [
  'bg-error',
  'bg-primary', 
  'bg-success',
  'bg-warning',
  'bg-primary',
  'bg-primary',
  'bg-primary',
  'bg-primary',
  'bg-warning',
  'bg-primary',
  'bg-success',
  'bg-primary'
]

/**
 * Generates initials from a full name
 * @param name - Full name string
 * @returns Initials string (max 2 characters)
 */
export function getInitials(name: string): string {
  if (!name || typeof name !== 'string') return 'U'
  
  const words = name.trim().split(/\s+/)
  if (words.length === 0) return 'U'
  
  if (words.length === 1) {
    return words[0].charAt(0).toUpperCase()
  }
  
  return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase()
}

/**
 * Generates a consistent color class based on name
 * @param name - Full name string
 * @returns Tailwind color class
 */
export function getAvatarColor(name: string): string {
  if (!name || typeof name !== 'string') return avatarColors[0]
  
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  
  const index = Math.abs(hash) % avatarColors.length
  return avatarColors[index]
}

/**
 * Generates avatar configuration for a user
 * @param name - User's full name
 * @param config - Optional configuration overrides
 * @returns Avatar configuration object
 */
export function generateAvatarConfig(name: string, config: AvatarConfig = {}): {
  initials: string
  backgroundColor: string
  textColor: string
  size: number
  fontSize: number
} {
  const initials = getInitials(name)
  const backgroundColor = getAvatarColor(name)
  
  return {
    initials,
    backgroundColor,
    textColor: 'text-white',
    size: config.size || 40,
    fontSize: config.fontSize || 16
  }
}