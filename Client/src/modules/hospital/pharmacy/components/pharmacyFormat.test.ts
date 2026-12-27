import { describe, expect, it } from 'vitest'
import { movementValue } from './pharmacyFormat'

describe('movementValue', () => {
  const movements = [
    { movement_type: 'purchase' as const, quantity: 10, unit_price: 12 },
    { movement_type: 'dispense' as const, quantity: -5, unit_price: 20 },
    { movement_type: 'adjustment' as const, quantity: -1, unit_price: 99 },
  ]

  it('keeps purchase cost and sale value apart', () => {
    expect(movementValue(movements, 'purchase')).toBe(120)
    expect(movementValue(movements, 'dispense')).toBe(100)
  })

  it('is zero when there are no movements of that type', () => {
    expect(movementValue([], 'purchase')).toBe(0)
  })
})
