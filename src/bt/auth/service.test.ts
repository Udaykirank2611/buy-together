import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(), updateProfile: vi.fn(), refresh: vi.fn(),
}))
vi.mock('../data/core', () => ({
  api: { updateProfile: mocks.updateProfile },
  client: { auth: { signInWithOAuth: mocks.signInWithOAuth } },
  refresh: mocks.refresh, demoLogin: vi.fn(), demoSignup: vi.fn(),
}))
import { finishOnboarding, googleLogin } from './service'
import { oauthReturnKey } from './oauth'

describe('existing authentication integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    mocks.signInWithOAuth.mockResolvedValue({ error: null })
    mocks.updateProfile.mockResolvedValue(undefined)
  })
  it('uses the existing client and saves only a sanitized return path', async () => {
    await googleLogin('https://evil.example')
    expect(sessionStorage.getItem(oauthReturnKey)).toBe('/dashboard')
    expect(mocks.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google', options: {
        redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: 'select_account' },
      },
    })
  })
  it('leaves the default destination for secure role-based routing', async () => {
    await googleLogin('')
    expect(sessionStorage.getItem(oauthReturnKey)).toBe('')
  })
  it('clears the return path after provider errors', async () => {
    mocks.signInWithOAuth.mockResolvedValue({ error: { message: 'provider-secret' } })
    await expect(googleLogin('/rooms')).rejects.toThrow('unavailable')
    expect(sessionStorage.getItem(oauthReturnKey)).toBeNull()
  })
  it('saves mobile and locality only in private preferences without marking them verified', async () => {
    await finishOnboarding({ name: ' Google Buyer ', city: 'Hyderabad', state: 'Telangana', phone: '+919876543210', locality: 'Kondapur', interests: [] })
    expect(mocks.updateProfile).toHaveBeenCalledWith({
      name: 'Google Buyer', city: 'Hyderabad', state: 'Telangana', interests: [],
      preferences: { contact_phone: '+919876543210', locality: 'Kondapur', onboarding_complete: true },
    })
    expect(mocks.updateProfile).toHaveBeenCalledTimes(1)
  })
})