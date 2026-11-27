import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
const mocks = vi.hoisted(() => ({ signOut: vi.fn(), navigate: vi.fn() }))
vi.mock('../data/core', () => ({ api: { signOut: mocks.signOut } }))
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: mocks.navigate }) }))
import { useSignOut } from './useSignOut'

describe('logout account isolation', () => {
  it('cancels queries and clears private cached data before sign-out and replaces history with login', async () => {
    const cache = new QueryClient()
    cache.setQueryData(['private-rooms'], ['private listing'])
    const cancel = vi.spyOn(cache, 'cancelQueries')
    const clear = vi.spyOn(cache, 'clear')
    mocks.signOut.mockImplementation(async () => {
      expect(cache.getQueryData(['private-rooms'])).toBeUndefined()
    })
    const hook = renderHook(() => useSignOut(), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={cache}>{children}</QueryClientProvider>,
    })
    await act(async () => { await hook.result.current() })
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(clear).toHaveBeenCalledTimes(1)
    expect(mocks.signOut).toHaveBeenCalledTimes(1)
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/login', replace: true })
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(clear.mock.invocationCallOrder[0] ?? 0)
    expect(clear.mock.invocationCallOrder[0]).toBeLessThan(mocks.signOut.mock.invocationCallOrder[0] ?? 0)
  })
})