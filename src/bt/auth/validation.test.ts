import { describe, expect, it } from 'vitest'
import {
  onboardingSchema,
  profileContactSchema,
  safeNext,
} from './validation'

describe('account validation and return paths', () => {
  it('preserves an allowed marketplace query after sign-in', () => {
    expect(safeNext('/dashboard/offers?q=coffee&city=Pune')).toBe(
      '/dashboard/offers?q=coffee&city=Pune',
    )
    expect(safeNext('/contact')).toBe('/contact')
    expect(safeNext('/rooms/123?action=interest')).toBe('/rooms/123?action=interest')
    expect(safeNext('/travel#waitlist')).toBe('/travel#waitlist')
    expect(safeNext('/rooms/../login')).toBe('/dashboard')
  })
  it.each([
    'https://example.org',
    '//example.org',
    '/dashboard\\/example.org',
    '/administer',
    '/login',
    '/dashboard\r\nother',
    '/admin/..//example.org',
    '/dashboard/%2e%2e/login',
    null,
  ])('uses the dashboard for an unsafe return path', (value) => {
    expect(safeNext(value)).toBe('/dashboard')
  })
  const buyer = { name: ' Priya K ', city: 'Pune', state: 'Maharashtra', locality: 'Baner', interests: [] }
  it('accepts an omitted or blank phone without vehicle interests', () => {
    expect(onboardingSchema.parse(buyer)).toMatchObject({ name: 'Priya K', phone: '' })
    expect(profileContactSchema.parse({ interests: ['Fashion'], phone: ' ' }).phone).toBe('')
  })
  it.each(['Cars', 'Bikes and Scooters'])('requires a valid phone for %s on onboarding and profile edits', (interest) => {
    const interests = ['Fashion', interest]
    expect(onboardingSchema.safeParse({ ...buyer, interests }).success).toBe(false)
    expect(profileContactSchema.safeParse({ interests, phone: '' }).success).toBe(false)
    expect(onboardingSchema.parse({ ...buyer, interests, phone: '98765 43210' }).phone).toBe('+919876543210')
    expect(profileContactSchema.parse({ interests, phone: '+1 (202) 555-0148' }).phone).toBe('+12025550148')
  })
  it.each(['abc', '+91', '----'])('rejects a supplied invalid phone, even for nonvehicle interests', (phone) => {
    expect(onboardingSchema.safeParse({ ...buyer, phone }).success).toBe(false)
  })
  it.each(['name', 'city', 'state', 'locality'])('requires a complete %s during onboarding', (field) => {
    expect(onboardingSchema.safeParse({ ...buyer, [field]: ' ' }).success).toBe(false)
  })
})
