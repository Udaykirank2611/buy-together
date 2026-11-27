import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Dashboard from '@/bt/dashboard/Dashboard'
import { api, demoSession, makeSeed, snapshot } from '@/bt/data'
import { STORE } from '@/bt/data/demo'
import { RouteBase } from '@/bt/router'

vi.mock('@/integrations/supabase/client', () => ({ supabase: null }))

function openDashboard(path: string) {
  const root = createRootRoute()
  const dashboard = createRoute({
    getParentRoute: () => root,
    path: '/dashboard/$',
    component: () => (
      <RouteBase base="/dashboard">
        <Dashboard />
      </RouteBase>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([dashboard]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { ...view, router }
}

async function send(text: string) {
  const composer = await screen.findByRole('textbox', { name: /message/i })
  fireEvent.change(composer, { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: /send message/i }))
  await waitFor(() => expect(composer).toHaveValue(''))
}

describe('offer chat', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('opens a private thread, keeps the offer available, and delivers both replies with listing context', async () => {
    const seed = makeSeed()
    const offer = seed.offers[0]
    const seller = seed.profiles.find((p) => p.id === offer.ownerId)!
    const buyer = seed.profiles[4]
    seller.name = 'Uday'
    buyer.name = 'Pranavi'
    localStorage.setItem(STORE, JSON.stringify(seed))
    await demoSession(buyer.id)

    const shopper = openDashboard('/dashboard/offers/' + offer.id)
    fireEvent.click(await screen.findByRole('link', { name: /message owner/i }))
    await waitFor(() =>
      expect(shopper.router.state.location.pathname).toBe(
        '/dashboard/messages',
      ),
    )
    const thread = new URLSearchParams(
      shopper.router.state.location.searchStr,
    ).get('conversation')!
    expect(thread).toBeTruthy()
    expect(
      snapshot()
        .conversationMembers.filter((m) => m.conversationId === thread)
        .map((m) => m.userId)
        .sort(),
    ).toEqual([buyer.id, seller.id].sort())
    expect(snapshot().joinedOffers).not.toContain(offer.id)
    expect(
      snapshot().messages.filter((m) => m.conversationId === thread),
    ).toHaveLength(0)
    await send('Hi Uday, can we split this deal?')
    shopper.unmount()

    await demoSession(seller.id)
    const owner = openDashboard('/dashboard/messages?conversation=' + thread)
    const timeline = await screen.findByRole('log')
    expect(
      await within(timeline).findByText('Hi Uday, can we split this deal?'),
    ).toBeInTheDocument()
    expect(
      (
        await screen.findAllByRole('link', {
          name: new RegExp(offer.title, 'i'),
        })
      ).some(
        (link) => link.getAttribute('href') === '/dashboard/offers/' + offer.id,
      ),
    ).toBe(true)
    await send('Yes, let’s split it.')
    owner.unmount()

    await demoSession(buyer.id)
    expect(
      snapshot().messages.some(
        (m) =>
          m.conversationId === thread &&
          m.senderId === seller.id &&
          m.body.includes('Yes, let’s split it.'),
      ),
    ).toBe(true)
    expect(await api.openOfferChat(offer.id)).toBe(thread)
    await demoSession(seller.id)
    await expect(api.openOfferChat(offer.id)).rejects.toThrow()
    await demoSession(seed.profiles[6].id)
    expect(snapshot().conversations.some((c) => c.id === thread)).toBe(false)
  })
})
