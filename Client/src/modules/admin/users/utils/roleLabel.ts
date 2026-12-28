/** "channel_partner" as "Channel Partner". */
export function roleLabel(role: string | null | undefined): string {
  if (!role) return 'Unknown'
  return role.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}
