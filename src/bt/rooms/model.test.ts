import { describe, expect, it } from 'vitest'
import {
  approximateCoordinate,
  calculateRoomCosts,
  emptyRoomData,
  formatPaise,
  restoreRoomDraft,
  validateRoomStep,
  type RoomExpense,
} from './model'

describe('Room Sharing costs', () => {
  it('reproduces the three-occupant rent, bills, deposit and move-in example', () => {
    const costs = {
      ...emptyRoomData().costs,
      rentPaise: 1800000,
      depositPaise: 3600000,
      occupants: 3,
      expenses: [
        { key: 'maintenance', mode: 'shared', amountPaise: 150000, estimated: false },
        { key: 'wifi', mode: 'shared', amountPaise: 90000, estimated: false },
        { key: 'electricity', mode: 'usage', amountPaise: 40000, estimated: false },
      ] as RoomExpense[],
    }
    const total = calculateRoomCosts(costs)
    expect(total).toMatchObject({
      rentPaise: 600000,
      monthlyPaise: 720000,
      depositPaise: 1200000,
      moveInPaise: 1920000,
      estimated: true,
    })
    expect(formatPaise(total.monthlyPaise)).toBe('₹7,200')
  })
  it('splits custom contributions, ignores included or inapplicable charges and keeps brokerage out of monthly costs', () => {
    const costs = {
      ...emptyRoomData().costs,
      rentPaise: 500000,
      customRentPaise: 230000,
      depositPaise: 1000000,
      customDepositPaise: 475000,
      split: 'custom' as const,
      occupants: 3,
      expenses: [
        { key: 'wifi', mode: 'included', amountPaise: 99000, estimated: true },
        { key: 'water', mode: 'na', amountPaise: 80000, estimated: false },
        { key: 'parking', mode: 'fixed', amountPaise: 10001, estimated: false },
        { key: 'brokerage', mode: 'shared', amountPaise: 25001, estimated: true },
      ] as RoomExpense[],
    }
    expect(calculateRoomCosts(costs)).toMatchObject({
      rentPaise: 230000,
      monthlyPaise: 240001,
      oneTimePaise: 8334,
      depositPaise: 475000,
      moveInPaise: 723335,
      monthlyEstimated: false,
      oneTimeEstimated: true,
    })
  })
  it('rejects invalid denominators and fractional or negative paise', () => {
    const c = emptyRoomData().costs
    expect(() => calculateRoomCosts({ ...c, occupants: 0 })).toThrow()
    expect(() => calculateRoomCosts({ ...c, rentPaise: 0.5 })).toThrow()
    expect(() => calculateRoomCosts({ ...c, depositPaise: -1 })).toThrow()
  })
})
describe('Room Sharing posting rules', () => {
  it('requires shared housing opt-in for gender/age preferences and limits ages to adults', () => {
    const d = emptyRoomData()
    d.preferences.roommate = 'Female'
    expect(validateRoomStep(d, 2)).toMatch(/Confirm shared/)
    d.preferences.sharedAccommodation = true
    d.preferences.minAge = 17
    expect(validateRoomStep(d, 2)).toMatch(/adult/)
    d.preferences.minAge = 25
    d.preferences.maxAge = 22
    expect(validateRoomStep(d, 2)).toMatch(/Maximum age/)
    d.preferences.maxAge = null
    expect(validateRoomStep(d, 2)).toBe('')
  })
  it('validates requirement-specific budgets or rent and final authorization', () => {
    const d = emptyRoomData()
    expect(validateRoomStep(d, 3)).toMatch(/monthly rent/)
    d.basic.type = 'need_room'
    d.costs.maxBudgetPaise = 800000
    expect(validateRoomStep(d, 3)).toBe('')
    d.costs.minBudgetPaise = 900000
    expect(validateRoomStep(d, 3)).toMatch(/maximum/i)
    expect(validateRoomStep(d, 5)).toMatch(/Confirm/)
    d.confirmed = true
    expect(validateRoomStep(d, 5)).toBe('')
  })
  it('treats coordinates as paired, rounded neighbourhood values and validates PIN codes', () => {
    const d = emptyRoomData()
    Object.assign(d.location, {
      state: 'Telangana',
      city: 'Hyderabad',
      locality: 'Madhapur',
      pin: 'invalid',
    })
    expect(validateRoomStep(d, 1)).toMatch(/PIN/)
    Object.assign(d.location, { pin: '500081', lat: 17.42 })
    expect(validateRoomStep(d, 1)).toMatch(/locality/)
    d.location.lng = approximateCoordinate(78.39127)
    expect(d.location.lng).toBe(78.39)
    expect(validateRoomStep(d, 1)).toBe('')
  })
  it('restores incomplete drafts and requires confirmation again when editing', () => {
    const d = emptyRoomData()
    const restored = restoreRoomDraft({
      basic: { ...d.basic, title: 'Existing title' },
      costs: { ...d.costs, expenses: [] },
      confirmed: true,
    })
    expect(restored.basic.title).toBe('Existing title')
    expect(restored.costs.expenses).toHaveLength(10)
    expect(restored.confirmed).toBe(false)
  })
})
