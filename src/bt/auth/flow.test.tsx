import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import type { Profile } from '../data/types'
const mocks = vi.hoisted(() => ({
  initialize: vi.fn(), finish: vi.fn(), refresh: vi.fn(), getUser: vi.fn(), googleLogin: vi.fn(),
  market: { user: null as Profile | null, isAdmin: false, ready: true, error: '' },
}))
vi.mock('../data/core', () => ({
  client: { auth: { getUser: mocks.getUser } }, isDemo: false,
  refresh: mocks.refresh, snapshot: () => mocks.market, useMarket: () => mocks.market,
}))
vi.mock('./service', () => ({
  initializeOAuth: mocks.initialize, finishOnboarding: mocks.finish,
  googleLogin: mocks.googleLogin,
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
  const authRoutes = ['/auth/callback', '/auth/onboarding', '/auth/reset', '/login', '/signup'].map((path) => createRoute({ getParentRoute: () => root, path, component: Auth }))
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
  it.each(['/login', '/signup', '/auth/reset'])('offers only Google on %s and preserves the requested return destination', async (path) => {
    open(path + '?next=%2Frooms%2Froom-1')
    const google = await screen.findByRole('button', { name: 'Continue with Google' })
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByLabelText(/password/i)).toBeNull()
    fireEvent.click(google)
    await waitFor(() => expect(mocks.googleLogin).toHaveBeenCalledWith('/rooms/room-1'))
  })
  it('lets first-time buyers complete their profile without a phone or shopping interests', async () => {
    const router = open('/auth/callback')
    await screen.findByRole('heading', { name: 'Make yourself at home.' })
    expect(screen.getByLabelText('Full name')).toHaveValue('Google Buyer')
    expect(screen.getByLabelText('Mobile number (optional)')).not.toBeRequired()
    fireEvent.change(screen.getByLabelText('Locality'), { target: { value: 'Kondapur' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Save profile/ }))
    await screen.findByRole('heading', { name: 'Buyer dashboard' })
    expect(router.state.location.pathname).toBe('/dashboard')
    expect(mocks.finish).toHaveBeenCalledWith({ name: 'Google Buyer', city: 'Hyderabad', state: 'Telangana', phone: '', locality: 'Kondapur', interests: [] })
    expect(mocks.market.user?.verified).toBe(false)
  })
  it.each(['Cars', 'Bikes and Scooters'])('asks for a phone when a buyer selects %s', async (interest) => {
    open('/auth/onboarding')
    const option = await screen.findByRole('button', { name: interest })
    fireEvent.click(option)
    expect(screen.getByLabelText('Mobile number (required)')).toBeRequired()
    fireEvent.click(option)
    expect(screen.getByLabelText('Mobile number (optional)')).not.toBeRequired()
    fireEvent.click(option)
    fireEvent.change(screen.getByLabelText('Locality'), { target: { value: 'Kondapur' } })
    fireEvent.click(screen.getByRole('checkbox'))
    const submit = screen.getByRole('button', { name: /Save profile/ })
    fireEvent.click(submit)
    expect(mocks.finish).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Mobile number (required)'), { target: { value: '98765 43210' } })
    fireEvent.click(submit)
    await screen.findByRole('heading', { name: 'Buyer dashboard' })
    expect(mocks.finish).toHaveBeenCalledWith(expect.objectContaining({ phone: '+919876543210', interests: [interest] }))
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
