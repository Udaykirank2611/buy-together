import { describe, expect, it } from 'vitest'
import {
  identitySchema,
  preferenceSchema,
  safeNext,
  signupPasswordSchema,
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
  it('validates international phone, email, name and interests', () => {
    expect(
      identitySchema.parse({
        name: ' Priya K ',
        email: 'priya@example.com',
        phone: '+91 98765 43210',
      }).phone,
    ).toBe('+919876543210')
    expect(
      identitySchema.safeParse({ name: 'P', email: 'bad', phone: '9876543210' })
        .success,
    ).toBe(false)
    expect(
      preferenceSchema.safeParse({
        name: 'Priya',
        city: 'Pune',
        state: 'Maharashtra',
        interests: [],
      }).success,
    ).toBe(false)
  })
  it('requires matching passwords and consent', () => {
    expect(
      signupPasswordSchema.safeParse({
        password: 'test-password!',
        confirmation: 'different',
        terms: true,
      }).success,
    ).toBe(false)
    expect(
      signupPasswordSchema.safeParse({
        password: 'test-password!',
        confirmation: 'test-password!',
        terms: false,
      }).success,
    ).toBe(false)
  })
})
