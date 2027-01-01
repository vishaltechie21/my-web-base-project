interface PunchRecord {
  status?: string | null
  check_in_time?: string | null
  check_out_time?: string | null
}

const timeLabel = (time: string | null | undefined): string | null =>
  time ? new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null

/** Where somebody stands today. A record without a check-in time is no clock-in: it can be an absence. */
export function punchState(today: PunchRecord | null | undefined) {
  const hasClockedIn = Boolean(today?.check_in_time)
  return {
    isClockedIn: hasClockedIn && !today?.check_out_time,
    isCompleted: hasClockedIn && Boolean(today?.check_out_time),
    isMarkedAbsent: !hasClockedIn && today?.status === 'absent',
    clockInLabel: timeLabel(today?.check_in_time),
    clockOutLabel: timeLabel(today?.check_out_time),
  }
}
