import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import type { Profile } from '../data/types'
const mocks = vi.hoisted(() => ({
  initialize: vi.fn(), finish: vi.fn(), refresh: vi.fn(), getUser: vi.fn(),
  market: { user: null as Profile | null, isAdmin: false, ready: true, error: '' },
}))
vi.mock('../data/core', () => ({
  client: { auth: { getUser: mocks.getUser } }, isDemo: false,
  refresh: mocks.refresh, snapshot: () => mocks.market, useMarket: () => mocks.market,
}))
vi.mock('./service', () => ({
  initializeOAuth: mocks.initialize, finishOnboarding: mocks.finish,
  googleLogin: vi.fn(), requestOtp: vi.fn(), requestRecovery: vi.fn(), resendSignup: vi.fn(),
  resetPassword: vi.fn(), signIn: vi.fn(), signUp: vi.fn(), verifyOtp: vi.fn(),
}))
import Auth from './Auth'

const actor: User = {
  id: 'google-user', aud: 'authenticated', app_metadata: { provider: 'google' },
  user_metadata: { role: 'admin' }, created_at: '2026-11-27T00:00:00Z',
}
const profile: Profile = {
  id: actor.id, name: 'Google Buyer', city: 'Hyderabad', state: '', avatar: '',
  interests: [], preferences: {}, verified: false, status: 'active', createdAt: '', completed: 0,
}
function open(path: string) {
  window.history.replaceState(null, '', path)
  const root = createRootRoute()
  const authRoutes = ['/auth/callback', '/auth/onboarding', '/login'].map((path) => createRoute({ getParentRoute: () => root, path, component: Auth }))
  const dashboard = createRoute({ getParentRoute: () => root, path: '/dashboard', component: () => <h1>Buyer dashboard</h1> })
  const router = createRouter({ routeTree: root.addChildren([...authRoutes, dashboard]), history: createMemoryHistory({ initialEntries: [path] }) })
  render(<RouterProvider router={router} />)
  return router
}

describe('callback and onboarding navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    mocks.market = { user: { ...profile, preferences: {} }, isAdmin: false, ready: true, error: '' }
    mocks.initialize.mockResolvedValue(actor)
    mocks.getUser.mockResolvedValue({ data: { user: actor }, error: null })
    mocks.finish.mockResolvedValue(undefined)
  })
  it('takes a first-time user through required mobile/locality completion with optional preferences', async () => {
    const router = open('/auth/callback')
    await screen.findByRole('heading', { name: 'Make yourself at home.' })
    expect(screen.getByLabelText('Full name')).toHaveValue('Google Buyer')
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '+919876543210' } })
    fireEvent.change(screen.getByLabelText('Locality'), { target: { value: 'Kondapur' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Save profile/ }))
    await screen.findByRole('heading', { name: 'Buyer dashboard' })
    expect(router.state.location.pathname).toBe('/dashboard')
    expect(mocks.finish).toHaveBeenCalledWith({ name: 'Google Buyer', city: 'Hyderabad', state: 'Telangana', phone: '+919876543210', locality: 'Kondapur', interests: [] })
    expect(mocks.market.user?.verified).toBe(false)
  })
  it('reuses an existing completed profile without writing profile changes', async () => {
    mocks.market.user = { ...profile, name: 'Existing Buyer', state: 'Telangana', preferences: { onboarding_complete: true, contact_phone: '+919876543210', locality: 'Kondapur' } }
    const original = mocks.market.user
    open('/auth/callback')
    await screen.findByRole('heading', { name: 'Buyer dashboard' })
    expect(mocks.market.user).toBe(original)
    expect(mocks.finish).not.toHaveBeenCalled()
  })
  it('does not grant administrator routing based on user-editable Google metadata', async () => {
    mocks.market.user = { ...profile, state: 'Telangana', preferences: { onboarding_complete: true } }
    const router = open('/auth/callback?next=%2Fadmin%2Fcars')
    await screen.findByRole('heading', { name: 'Buyer dashboard' })
    expect(router.state.location.pathname).toBe('/dashboard')
    expect(mocks.market.isAdmin).toBe(false)
  })
  it('shows session errors instead of redirecting into a signed-in dashboard', async () => {
    mocks.initialize.mockRejectedValue(new Error('Your session could not be verified. Please sign in again.'))
    open('/auth/callback')
    await screen.findByRole('heading', { name: 'Check your sign-in link' })
    await waitFor(() => expect(screen.getByRole('link', { name: 'Return to sign in' })).toBeVisible())
    expect(screen.queryByRole('heading', { name: 'Buyer dashboard' })).toBeNull()
  })
})