import { createClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import { oauthInitializer } from './oauth'

it('awaits the SDK automatic PKCE exchange exactly once for concurrent callback mounts', async () => {
  const previous = window.location.href
  window.history.replaceState(null, '', '/auth/callback?code=test-authorization-code')
  const storage = new Map<string, string>([['test-auth-code-verifier', JSON.stringify('test-code-verifier')]])
  const actor = {
    id: '00000000-0000-0000-0000-000000000456', aud: 'authenticated',
    email: 'test@example.com', email_confirmed_at: '2026-11-27T00:00:00Z',
    app_metadata: { provider: 'google' }, user_metadata: {}, created_at: '2026-11-27T00:00:00Z',
  }
  const jwt = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: actor.id, exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
  const requests: string[] = []
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    requests.push(new URL(url).pathname)
    return new Response(JSON.stringify(url.includes('/token') ? {
      access_token: jwt, refresh_token: 'test-refresh-token', token_type: 'bearer',
      expires_in: 3600, user: actor,
    } : actor), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  const app = createClient('https://test.supabase.co', 'test-publishable-key', {
    auth: {
      flowType: 'pkce', detectSessionInUrl: true, autoRefreshToken: false,
      storageKey: 'test-auth', storage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => { storage.set(key, value) },
        removeItem: (key: string) => { storage.delete(key) },
      },
    },
    global: { fetch: fetcher },
  })
  try {
    const initialize = oauthInitializer(app.auth)
    const users = await Promise.all([initialize(), initialize()])
    expect(users.map((user) => user.id)).toEqual([actor.id, actor.id])
    expect(requests.filter((path) => path === '/auth/v1/token')).toHaveLength(1)
    expect(new URLSearchParams(window.location.search).has('code')).toBe(false)
  } finally {
    await app.auth.stopAutoRefresh()
    window.history.replaceState(null, '', previous)
  }
})