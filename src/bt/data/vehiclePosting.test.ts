import { beforeEach, expect, it, vi } from 'vitest'
import { api, demoSession, snapshot } from './core'
import { STORE } from './demo'
import { demoId, makeSeed } from './seed'

vi.mock('@/integrations/supabase/client', () => ({ supabase: null }))

const base = { title: 'New listing', city: 'Hyderabad', capacity: 2 }
const offer = {
  ...base,
  store: 'Local shop',
  quantity: 2,
  originalPrice: 1000,
  totalPrice: 1500,
  expiresAt: '2099-01-01',
}
const group = { ...base, budget: 1000, targetDiscount: 200, windowDays: 14 }

beforeEach(async () => {
  sessionStorage.clear()
  localStorage.setItem(STORE, JSON.stringify(makeSeed()))
  await demoSession(demoId(1, 0))
})

it.each(['Cars', 'Bikes and Scooters'])(
  'reserves %s split offers and buying groups for administrators',
  async (category) => {
    expect(() => api.createOffer({ ...offer, category })).toThrow(/administrators/)
    expect(() => api.createGroup({ ...group, category })).toThrow(/administrators/)

    const admin = demoId(1, 1)
    await demoSession(admin)
    const offerId = await api.createOffer({ ...offer, category })
    const groupId = await api.createGroup({ ...group, category })
    expect(snapshot().offers.find((o) => o.id === offerId)).toMatchObject({ category, ownerId: admin })
    expect(snapshot().groups.find((g) => g.id === groupId)).toMatchObject({ category, ownerId: admin })
  },
)

it('keeps other split offers and groups open to customers', async () => {
  await expect(api.createOffer({ ...offer, category: 'Groceries' })).resolves.toBeTruthy()
  await expect(api.createGroup({ ...group, category: 'Furniture' })).resolves.toBeTruthy()
})
