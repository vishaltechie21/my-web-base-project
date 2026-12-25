let clientIp: string | null = null
let started = false

/** Starts the public IP lookup while the login page is open, once per page load. */
export function startClientIpLookup(): void {
  if (started) return
  started = true
  fetch('https://api4.ipify.org?format=json')
    .then((response) => (response.ok ? response.json() : null))
    .then((data: { ip?: string } | null) => {
      clientIp = data?.ip ?? null
    })
    .catch(() => undefined)
}

/** The looked-up IP, or null if it is not known yet: the server then works it out. */
export function getClientIp(): string | null {
  return clientIp
}
