import { openSplitOffer } from './offerPieces'
import { canPostCategory } from './groupCategories'
import type {
  Group,
  MatchPreference,
  Offer,
  GroupInput,
  OfferInput,
} from './types'

export const cities = [
  'Hyderabad',
  'Bengaluru',
  'Chennai',
  'Pune',
  'Mumbai',
  'Delhi',
]
export const categories = [
  'Cars',
  'Bikes and Scooters',
  'Electronics',
  'Fashion',
  'Groceries',
  'Home Appliances',
  'Furniture',
  'Beauty',
  'Fitness',
  'Home Improvement',
  'Building Materials',
  'Other',
]
export const cityCoordinates: Record<string, [number, number]> = {
  Hyderabad: [17.385, 78.4867],
  Bengaluru: [12.9716, 77.5946],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
}
export const localities: { name: string; lat: number; lng: number }[] = [
  { name: 'Kukatpally', lat: 17.4849, lng: 78.4138 },
  { name: 'Miyapur', lat: 17.496, lng: 78.357 },
  { name: 'Gachibowli', lat: 17.4401, lng: 78.3489 },
  { name: 'Madhapur', lat: 17.4483, lng: 78.3915 },
  { name: 'Kondapur', lat: 17.4621, lng: 78.3561 },
  { name: 'Secunderabad', lat: 17.4399, lng: 78.4983 },
]
const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
})
export const money = (amount: number) =>
  rupees.format(amount).replace(/\.00$/, '')
const cents = (amount: number) => Math.round((amount + Number.EPSILON) * 100)
export const quoteExpiry = (value: string) =>
  Date.parse(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T23:59:59.999+05:30' : value,
  )
export function calculateSavings(
  originalUnitPrice: number,
  quantity: number,
  totalPrice: number,
  participants: number,
) {
  if (
    ![originalUnitPrice, totalPrice, quantity, participants].every(
      Number.isFinite,
    ) ||
    originalUnitPrice < 0 ||
    totalPrice < 0 ||
    !Number.isInteger(quantity) ||
    !Number.isInteger(participants) ||
    quantity < 1 ||
    participants < 1
  ) {
    throw new Error('Enter valid prices, quantities and participant counts.')
  }
  const original = cents(originalUnitPrice) * quantity,
    total = cents(totalPrice),
    saved = original - total
  return {
    unitPrice: Math.round(total / quantity) / 100,
    paymentPerParticipant: Math.round(total / participants) / 100,
    savingsPerParticipant: Math.round(saved / participants) / 100,
    percentage: original ? Math.round((saved / original) * 10000) / 100 : 0,
    totalSavings: saved / 100,
  }
}
export function allocateItems(
  items: { original: number; paid: number; participant: string }[],
) {
  const totals: Record<string, { paid: number; saved: number }> = {}
  for (const { original, paid, participant } of items) {
    if (
      !participant.trim() ||
      ![original, paid].every((v) => Number.isFinite(v) && v >= 0)
    )
      throw new Error('Every item needs a participant and valid prices.')
    const current = totals[participant] ?? { paid: 0, saved: 0 }
    totals[participant] = {
      paid: (cents(current.paid) + cents(paid)) / 100,
      saved: (cents(current.saved) + cents(original) - cents(paid)) / 100,
    }
  }
  return totals
}
export function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) {
  const rad = (n: number) => (n * Math.PI) / 180
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) *
      Math.cos(rad(lat2)) *
      Math.sin(rad(lon2 - lon1) / 2) ** 2
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, a)))
}
export const withinRadius = (
  point: { city: string; lat: number | null; lng: number | null },
  city: string,
  origin: [number, number] | null,
  radius?: number,
) =>
  origin && point.lat != null && point.lng != null && radius != null
    ? distanceKm(origin[0], origin[1], point.lat, point.lng) <= radius
    : point.city === city
export function availability(listing: Offer | Group, now = Date.now()) {
  if ('expiresAt' in listing) return openSplitOffer(listing, now)
  return listing.joined < listing.capacity &&
    !['Closed', 'Cancelled', 'Full', 'Processing', 'Rejected'].includes(listing.status)
}
export function assertJoin(
  listing: Offer | Group,
  members: string[],
  userId: string,
) {
  if (members.includes(userId)) throw new Error('You already joined.')
  if (!availability(listing))
    throw new Error('This listing is closed, full or expired.')
}
export const defaultWeights = {
  product: 35,
  location: 25,
  timing: 20,
  budget: 10,
  preferences: 10,
}
export function matchListings<T extends Group | Offer>(
  list: T[],
  pref: MatchPreference,
  weights = defaultWeights,
) {
  const normalize = (s?: string) => s?.trim().toLowerCase() || ''
  const result: { listing: T; score: number; reasons: string[] }[] = []
  for (const listing of list) {
    if (!availability(listing)) continue
    const candidate: Group | Offer = listing
    const title = normalize(candidate.title),
      group = 'variant' in candidate ? (candidate as Group) : null
    if (pref.product && !title.includes(normalize(pref.product))) continue
    if (
      pref.category &&
      normalize(listing.category) !== normalize(pref.category)
    )
      continue
    if (pref.brand && normalize(listing.brand) !== normalize(pref.brand))
      continue
    if (
      pref.quantity &&
      'quantity' in listing &&
      pref.quantity > listing.quantity
    )
      continue
    if (
      (pref.variant && normalize(group?.variant) !== normalize(pref.variant)) ||
      (pref.fuel && normalize(group?.fuel) !== normalize(pref.fuel)) ||
      (pref.transmission &&
        normalize(group?.transmission) !== normalize(pref.transmission))
    )
      continue
    let score = 0,
      possible = 0
    const reasons: string[] = []
    const factor = (weight: number, yes: boolean, reason: string) => {
      possible += weight
      if (yes) {
        score += weight
        reasons.push(reason)
      }
    }
    if (pref.product || pref.category || pref.brand || pref.interests?.length)
      factor(
        weights.product,
        !!(
          pref.product ||
          pref.category ||
          pref.brand ||
          pref.interests?.includes(listing.category)
        ),
        'Matches your product interests',
      )
    if (pref.city)
      factor(
        weights.location,
        withinRadius(
          listing,
          pref.city,
          pref.lat != null && pref.lng != null ? [pref.lat, pref.lng] : null,
          pref.radius,
        ),
        'Within your selected area',
      )
    if (pref.windowDays)
      factor(
        weights.timing,
        group
          ? group.windowDays <= pref.windowDays
          : Date.parse((listing as Offer).expiresAt) > Date.now(),
        'Fits your purchase window',
      )
    if (pref.budget)
      factor(
        weights.budget,
        ('budget' in listing
          ? listing.budget
          : listing.totalPrice / listing.capacity) <= pref.budget,
        'Within your budget',
      )
    if (pref.variant || pref.fuel || pref.transmission || pref.quantity)
      factor(weights.preferences, true, 'Matches your selected specification')
    if (score > 0)
      result.push({
        listing,
        score: Math.round((100 * score) / possible),
        reasons,
      })
  }
  return result.sort(
    (a, b) => b.score - a.score || b.listing.joined - a.listing.joined,
  )
}
export function validatePosting(input: OfferInput | GroupInput, isAdmin: boolean) {
  if (!canPostCategory(input.category, isAdmin))
    throw new Error('Only administrators can post car, bike or scooter listings.')
  validateListing(input)
}

export function validateListing(input: OfferInput | GroupInput) {
  if (
    !input.title.trim() ||
    !input.city.trim() ||
    !categories.includes(input.category)
  )
    throw new Error('Choose a category, product and city.')
  if (
    !Number.isInteger(input.capacity) ||
    input.capacity < 2 ||
    input.capacity > 1000
  )
    throw new Error('Choose a group size between 2 and 1,000.')
  if ('store' in input) {
    if (
      !input.store.trim() ||
      !Number.isInteger(input.quantity) ||
      input.quantity < 1 ||
      !Number.isFinite(Date.parse(input.expiresAt)) ||
      Date.parse(input.expiresAt) <= Date.now()
    )
      throw new Error('Enter a store, quantity and future expiry.')
    const s = calculateSavings(
      input.originalPrice,
      input.quantity,
      input.totalPrice,
      input.capacity,
    )
    if (input.quantity % input.capacity !== 0)
      throw new Error(
        'Equal splits require the same whole number of items per participant.',
      )
    if (s.totalSavings < 0 || input.originalPrice <= 0)
      throw new Error('Offer total must be within the regular price.')
    if (
      input.minParticipants != null &&
      (!Number.isInteger(input.minParticipants) ||
        input.minParticipants < 1 ||
        input.minParticipants > input.capacity)
    )
      throw new Error('Minimum participants must fit the group.')
  } else if (
    !Number.isInteger(input.windowDays) ||
    input.windowDays < 1 ||
    ![input.budget, input.targetDiscount].every(
      (v) => Number.isFinite(v) && v >= 0,
    ) ||
    input.budget <= 0 ||
    input.targetDiscount > input.budget
  )
    throw new Error(
      'Enter a valid budget, target discount and purchase window.',
    )
}
