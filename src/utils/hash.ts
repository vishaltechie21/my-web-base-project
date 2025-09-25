// Simple browser-side bcrypt-style hashing substitute using Web Crypto
// NOTE: For demo purposes. In production, prefer server-side hashing.

export async function hashPassword(plain: string): Promise<string> {
  const enc = new TextEncoder().encode(plain)
  const digest = await crypto.subtle.digest('SHA-256', enc)
  const bytes = new Uint8Array(digest)
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function generateTempPassword(): string {
  const part = Math.random().toString(36).slice(2, 8)
  return `Temp#${part}A1!`
}


