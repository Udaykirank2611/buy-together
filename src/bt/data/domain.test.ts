import { describe, it, expect } from 'vitest'
import {
  allocateItems,
  calculateSavings,
  matchListings,
  distanceKm,
  withinRadius,
  assertJoin,
  validateListing,
} from './domain'
import { makeSeed } from './seed'

const fixture = makeSeed()
const [offer] = fixture.offers,
  [group] = fixture.groups
describe('transparent pricing', () => {
  it('uses actual offer totals and currency precision', () => {
    expect(calculateSavings(2500, 2, 4000, 2)).toEqual({
      unitPrice: 2000,
      paymentPerParticipant: 2000,
      savingsPerParticipant: 500,
      totalSavings: 1000,
      percentage: 20,
    })
    expect(calculateSavings(19.99, 3, 49.95, 3).savingsPerParticipant).toBe(
      3.34,
    )
    expect(() => calculateSavings(50, 0, 100, 2)).toThrow()
  })
  it('assigns mixed-value items to their actual recipient', () => {
    expect(
      allocateItems([
        { original: 100, paid: 80, participant: 'A' },
        { original: 50, paid: 30, participant: 'B' },
        { original: 15, paid: 10, participant: 'A' },
      ]),
    ).toEqual({ A: { paid: 90, saved: 25 }, B: { paid: 30, saved: 20 } })
    expect(() =>
      validateListing({ ...offer, quantity: 3, capacity: 2 }),
    ).toThrow('whole number')
  })
})
describe('discovery and participation', () => {
  it('rejects expired, full and duplicate membership', () => {
    expect(() => assertJoin(offer, ['abc'], 'abc')).toThrow('already joined')
    expect(() =>
      assertJoin({ ...offer, expiresAt: '2000-01-01' }, [], 'abc'),
    ).toThrow('expired')
    expect(() =>
      assertJoin({ ...group, joined: group.capacity }, [], 'abc'),
    ).toThrow('full')
  })
  it('computes location from real coordinates and falls back to city', () => {
    expect(distanceKm(17.385, 78.4867, 17.385, 78.4867)).toBe(0)
    expect(
      withinRadius(
        { ...group, lat: 17.39, lng: 78.49 },
        'Hyderabad',
        [17.385, 78.4867],
        2,
      ),
    ).toBe(true)
    expect(
      withinRadius(
        { ...group, lat: 17.39, lng: 78.49 },
        'Hyderabad',
        [19, 72],
        2,
      ),
    ).toBe(false)
    expect(
      withinRadius(
        { ...group, lat: null, lng: null },
        'Hyderabad',
        [19, 72],
        2,
      ),
    ).toBe(true)
  })
  it('excludes incompatible variants and expired listings and explains score', () => {
    const pref = {
      product: 'Hyundai Creta',
      variant: 'SX',
      city: group.city,
      budget: group.budget,
      windowDays: 30,
    }
    const matches = matchListings(
      [
        group,
        { ...group, id: 'different', variant: 'EX' },
        { ...group, id: 'late', windowDays: 90 },
      ],
      pref,
    )
    expect(matches.map((m) => m.listing.id)).toEqual([group.id, 'late'])
    expect(matches[0].score).toBe(100)
    expect(matches[1].score).toBeLessThan(100)
    expect(matches[0].reasons).toContain('Within your selected area')
    expect(
      matchListings([{ ...offer, expiresAt: '2000-01-01' }], {
        city: offer.city,
      }),
    ).toHaveLength(0)
  })
  it('seeds coherent membership, pricing and dealer quotations', () => {
    expect(fixture.profiles).toHaveLength(60)
    expect(fixture.offers).toHaveLength(50)
    expect(fixture.groups).toHaveLength(35)
    expect(fixture.dealers).toHaveLength(12)
    expect(fixture.quotes).toHaveLength(25)
    expect(fixture.notifications).toHaveLength(100)
    for (const o of fixture.offers) {
      expect(
        fixture.offerMembers.filter((m) => m.offerId === o.id),
      ).toHaveLength(o.joined)
      validateListing(o)
    }
    for (const g of fixture.groups) {
      expect(
        fixture.groupMembers.filter((m) => m.groupId === g.id),
      ).toHaveLength(g.joined)
      validateListing(g)
    }
    for (const q of fixture.quotes)
      expect(q.finalAmount).toBe(
        q.basePrice - q.discount + q.charges + q.taxes + q.insurance,
      )
  })
})
