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
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import Dashboard from '@/bt/dashboard/Dashboard'
import { ListingCard } from '@/bt/dashboard/Marketplace'
import { demoSession, makeSeed, snapshot } from '@/bt/data'
import { STORE, storedDemo } from '@/bt/data/demo'
import { Vehicles } from '@/bt/landing/Collections'
import { RouteBase } from '@/bt/router'

vi.mock('@/integrations/supabase/client', () => ({ supabase: null }))

beforeAll(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true
    },
    close(this: HTMLDialogElement) {
      this.open = false
    },
  })
})
beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

async function openCar(path: '/' | '/card') {
  const seed = makeSeed()
  const car = seed.groups.find((group) => group.category === 'Cars')!
  seed.groups = [car]
  car.status = 'Recruiting'
  car.joined = 1
  car.capacity = 5
  seed.groupMembers = [{ groupId: car.id, userId: car.ownerId }]
  const buyer = seed.profiles.find((p) => p.id !== car.ownerId)!
  localStorage.setItem(STORE, JSON.stringify(seed))
  await demoSession(buyer.id)

  const root = createRootRoute()
  const home = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => <Vehicles city={car.city} />,
  })
  const card = createRoute({
    getParentRoute: () => root,
    path: '/card',
    component: () => <ListingCard item={car} kind="group" />,
  })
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
    routeTree: root.addChildren([home, card, dashboard]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { car, buyer }
}

it('requires contact confirmation from the public car link and the details page', async () => {
  const { car, buyer } = await openCar('/')
  fireEvent.click(await screen.findByRole('link', { name: 'Interested' }))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Confirm your interest' }),
  )
  expect(dialog.getByText(/marketplace administrators/i)).toHaveTextContent(
    car.title,
  )
  const phone = dialog.getByRole('textbox', { name: 'Phone number' })
  expect(phone).toBeRequired()
  fireEvent.change(phone, { target: { value: '123' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm interest' }))
  expect(await dialog.findByRole('alert')).toBeVisible()
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(snapshot().joinedGroups).not.toContain(car.id)

  fireEvent.click(screen.getByRole('button', { name: 'Interested' }))
  const reopened = within(
    await screen.findByRole('dialog', { name: 'Confirm your interest' }),
  )
  fireEvent.change(reopened.getByRole('textbox', { name: 'Phone number' }), {
    target: { value: '98765 43210' },
  })
  fireEvent.click(reopened.getByRole('button', { name: 'Confirm interest' }))
  await waitFor(() => expect(snapshot().joinedGroups).toContain(car.id))
  expect(storedDemo().carInterestContacts).toContainEqual({
    groupId: car.id,
    userId: buyer.id,
    phone: '+919876543210',
  })
})

it('opens the same contact confirmation from a marketplace card without joining on click', async () => {
  const { car } = await openCar('/card')
  fireEvent.click(await screen.findByRole('button', { name: 'Interested' }))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Confirm your interest' }),
  )
  expect(dialog.getByRole('textbox', { name: 'Phone number' })).toBeRequired()
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
  expect(snapshot().joinedGroups).not.toContain(car.id)
})
