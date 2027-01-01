import { describe, expect, it } from 'vitest'
import { punchState } from '@hrms/self-service/utils/punchState'

const at = '2026-12-31T04:00:00Z'

describe('punchState', () => {
  it('does not call a person clocked in who was marked absent', () => {
    expect(punchState({ status: 'absent', check_in_time: null, check_out_time: null })).toMatchObject({
      isClockedIn: false, isCompleted: false, isMarkedAbsent: true, clockInLabel: null,
    })
  })

  it('knows clocked in, completed and no record', () => {
    expect(punchState({ status: 'present', check_in_time: at })).toMatchObject({ isClockedIn: true, isMarkedAbsent: false })
    expect(punchState({ status: 'present', check_in_time: at, check_out_time: at })).toMatchObject({ isClockedIn: false, isCompleted: true })
    expect(punchState(null)).toMatchObject({ isClockedIn: false, isCompleted: false, isMarkedAbsent: false })
  })
})
