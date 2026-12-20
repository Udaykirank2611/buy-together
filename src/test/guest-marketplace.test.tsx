import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import Dashboard from '@/bt/dashboard/Dashboard'
import { demoSession, makeSeed } from '@/bt/data'
import { STORE } from '@/bt/data/demo'
import { RouteBase } from '@/bt/router'

vi.mock('@/integrations/supabase/client', () => ({ supabase: null }))

const seed = makeSeed()
const open = {
  ...seed.offers[0],
  title: 'One piece left',
  status: 'Open' as const,
  expiresAt: '2099-01-01',
  capacity: 3,
  joined: 1,
  quantity: 3,
  claimedPieces: 2,
}
const full = { ...open, id: seed.offers[1].id, title: 'No pieces left', claimedPieces: 3 }
const car = { ...seed.groups.find((g) => g.category === 'Cars')!, status: 'Recruiting', joined: 1, capacity: 5 }

beforeEach(async () => {
  sessionStorage.clear()
  localStorage.clear()
  localStorage.setItem(STORE, JSON.stringify({ ...seed, offers: [open, full], groups: [car] }))
  await demoSession(null)
})

function visit(path: string) {
  const root = createRootRoute()
  const getParentRoute = () => root
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute,
        path: '/dashboard/$',
        component: () => <RouteBase base="/dashboard"><Dashboard /></RouteBase>,
      }),
      createRoute({ getParentRoute, path: '/login', component: () => <h1>Account sign-in</h1> }),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

it('lets guests browse open offers and keeps the return address when saving', async () => {
  const router = visit('/dashboard/offers')
  await screen.findByText(open.title)
  expect(screen.queryByText(full.title)).toBeNull()
  fireEvent.click(screen.getByText('View details'))
  await screen.findByText('Offer details')
  expect(screen.queryByText('Your requested pieces')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByText('Account sign-in')
  expect(router.state.location.search).toMatchObject({ next: '/dashboard/offers/' + open.id })
})

it('shows public car details without opening private tabs or asking guests for a phone', async () => {
  visit('/dashboard/groups/' + car.id + '?tab=Members&interest=1')
  await screen.findByText('About this group')
  expect(screen.getByText('Sign in to show interest')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText('Members')).toBeNull()
})

it('hides a fully reserved offer even through a shared URL', async () => {
  visit('/dashboard/offers/' + full.id)
  await screen.findByText('Listing unavailable')
  expect(screen.queryByText(full.title)).toBeNull()
})

it.each(['offers/new', 'groups/new', 'saved', 'messages', 'offers/' + open.id + '/chat'])(
  'keeps /dashboard/%s private',
  async (path) => {
    const router = visit('/dashboard/' + path)
    await screen.findByText('Account sign-in')
    expect(router.state.location.search).toMatchObject({ next: '/dashboard/' + path })
  },
)
