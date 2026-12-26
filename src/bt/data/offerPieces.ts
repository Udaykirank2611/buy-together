import type { Offer } from './types'

export const splitOfferTypes = [
  'Buy 1 Get 1',
  'Buy 1 Get 2',
  'Multi-buy discount',
  'Family pack',
  'Bulk discount',
  'Combo deal',
  'Bundle offer',
  'Other',
]

export function offerPiecePrice(offer: Pick<Offer, 'totalPrice' | 'quantity'>) {
  return Math.round((offer.totalPrice / offer.quantity) * 100) / 100
}

type OfferCounts = Pick<Offer, 'quantity' | 'claimedPieces' | 'joined' | 'capacity'>

export function remainingOfferPieces(offer: OfferCounts) {
  const reserved = offer.claimedPieces ?? offer.joined * (offer.quantity / offer.capacity)
  return Math.max(0, offer.quantity - reserved)
}

export function openSplitOffer(
  offer: OfferCounts & { status: string; expiresAt: string },
  now = Date.now(),
) {
  return offer.status === 'Open' && Date.parse(offer.expiresAt) > now &&
    offer.joined < offer.capacity && remainingOfferPieces(offer) > 0
}

export function validateOfferPieces(pieces: number, available: number) {
  if (!Number.isInteger(pieces) || pieces < 1 || pieces > available)
    throw new Error('Choose a whole number of pieces within the remaining quantity.')
}

export function pieceOfferTerms(originalPrice: number, pricePerPiece: number, quantity: number, ownerPieces: number) {
  if (!Number.isInteger(quantity) || quantity < 2 || quantity > 1000)
    throw new Error('Choose between 2 and 1,000 total pieces.')
  validateOfferPieces(ownerPieces, quantity)
  if (!Number.isFinite(pricePerPiece) || pricePerPiece <= 0 || pricePerPiece > originalPrice || Math.abs(pricePerPiece * 100 - Math.round(pricePerPiece * 100)) > 0.00001)
    throw new Error('Price per piece must be positive, within the original price, and use at most two decimal places.')
  return {
    totalPrice: Math.round(pricePerPiece * quantity * 100) / 100,
    capacity: quantity,
    minParticipants: 1,
    ownerPieces,
    pricePerPiece,
  }
}
