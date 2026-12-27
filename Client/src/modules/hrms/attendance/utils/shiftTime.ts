const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return (hours ?? 0) * 60 + (minutes ?? 0)
}

const DAY = 24 * 60

/** "09:30" as "9:30 AM". */
export const formatShiftTime = (time: string) => {
  const total = toMinutes(time)
  const hours = Math.floor(total / 60)
  const minutes = String(total % 60).padStart(2, '0')
  return `${hours % 12 || 12}:${minutes} ${hours >= 12 ? 'PM' : 'AM'}`
}

export const shiftDuration = (start: string, end: string) => {
  const total = (toMinutes(end) - toMinutes(start) + DAY) % DAY
  const minutes = total % 60
  return minutes > 0 ? `${Math.floor(total / 60)}h ${minutes}m` : `${Math.floor(total / 60)}h`
}

/** The last minute that still counts as on time. */
export const onTimeUntil = (start: string, graceMinutes: number) => {
  const total = (toMinutes(start) + graceMinutes) % DAY
  return formatShiftTime(`${Math.floor(total / 60)}:${total % 60}`)
}
