import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { authDestination, callbackProblem, googleOptions, oauthInitializer, profileComplete } from './oauth'
import { onboardingSchema } from './validation'
import type { Profile } from '../data/types'

const user = { id: 'customer-1', user_metadata: {}, email: 'buyer@example.com' } as User
const profile: Profile = {
  id: user.id, name: 'Google Buyer', avatar: '', city: 'Hyderabad', state: '',
  interests: [], createdAt: '', status: 'active', verified: false, completed: 0,
  preferences: {},
}

describe('Google OAuth rules', () => {
  it('requests account selection and an exact same-origin public callback', () => {
    expect(googleOptions('https://buytogetherr.lovable.app')).toEqual({
      provider: 'google', options: {
        redirectTo: 'https://buytogetherr.lovable.app/auth/callback',
        queryParams: { prompt: 'select_account' },
      },
    })
  })
  it('does not accept an external return destination', () => {
    expect(authDestination('https://evil.example', true)).toBe('/dashboard')
    expect(authDestination('//evil.example', false)).toBe('/dashboard')
  })
  it('does not send a customer to the administrator dashboard', () => {
    expect(authDestination('/admin/cars', false)).toBe('/dashboard')
    expect(authDestination(null, false)).toBe('/dashboard')
    expect(authDestination(null, true)).toBe('/admin/cars')
    expect(authDestination('/rooms/room-1', true)).toBe('/rooms/room-1')
  })
  it('routes an incomplete Google profile to onboarding without treating metadata roles as admin', () => {
    expect(profileComplete(profile, { ...user, user_metadata: { role: 'admin' } })).toBe(false)
    expect(profileComplete({ ...profile, state: 'Telangana', preferences: { onboarding_complete: true } }, user)).toBe(true)
  })
  it('preserves completion for existing signup profiles', () => {
    expect(profileComplete({ ...profile, state: 'Telangana' }, { ...user, user_metadata: { onboarding_complete: true } })).toBe(true)
  })
  it('requires locality and allows a blank mobile number for general onboarding', () => {
    const input = { name: 'Google Buyer', city: 'Hyderabad', state: 'Telangana', phone: '+91 98765 43210', locality: 'Kondapur', interests: [] }
    expect(onboardingSchema.parse(input).phone).toBe('+919876543210')
    expect(onboardingSchema.safeParse({ ...input, phone: '' }).success).toBe(true)
    expect(onboardingSchema.safeParse({ ...input, locality: '' }).success).toBe(false)
  })
  it.each(['Cars', 'Bikes and Scooters'])('asks returning buyers interested in %s for a missing phone number', (category) => {
    const buyer = { ...profile, state: 'Telangana', interests: [category], preferences: { onboarding_complete: true } }
    expect(profileComplete(buyer, user)).toBe(false)
    expect(profileComplete({ ...buyer, preferences: { ...buyer.preferences, contact_phone: '+919876543210' } }, user)).toBe(true)
  })
  it('handles cancellation and does not expose provider error descriptions', () => {
    expect(callbackProblem('?error=access_denied', '')).toContain('cancelled')
    expect(callbackProblem('', '#error_description=private-token')).not.toContain('private-token')
    expect(callbackProblem('', '#error_code=unexpected')).toContain('could not')
  })
  it('coalesces concurrent callback initialization and never manually exchanges a code', async () => {
    const getSession = vi.fn(async () => ({ data: { session: { user } }, error: null }))
    const getUser = vi.fn(async () => ({ data: { user }, error: null }))
    const exchangeCodeForSession = vi.fn()
    const initialize = oauthInitializer({ getSession, getUser, exchangeCodeForSession } as unknown as SupabaseClient['auth'])
    const results = await Promise.all([initialize(), initialize()])
    expect(results.map((result) => result.id)).toEqual(['customer-1', 'customer-1'])
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(getUser).toHaveBeenCalledTimes(1)
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
    await initialize()
    expect(getUser).toHaveBeenCalledTimes(2)
  })
  it('rejects expired sessions and revalidates the identity with Auth', async () => {
    const missing = oauthInitializer({ getSession: async () => ({ data: { session: null }, error: null }) } as unknown as SupabaseClient['auth'])
    await expect(missing()).rejects.toThrow('expired')
    const unverified = oauthInitializer({
      getSession: async () => ({ data: { session: { user } }, error: null }),
      getUser: async () => ({ data: { user: { ...user, id: 'other-user' } }, error: null }),
    } as unknown as SupabaseClient['auth'])
    await expect(unverified()).rejects.toThrow('verified')
  })
})
