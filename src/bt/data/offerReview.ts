import type { Offer } from './types'

export function isOfferUnderReview(offer: Pick<Offer, 'status'>) {
  return offer.status === 'Processing' || offer.status === 'Rejected'
}

export function offerReviewLabel(offer: Pick<Offer, 'status'>) {
  if (offer.status === 'Processing') return 'Processing — awaiting admin review'
  if (offer.status === 'Rejected') return 'Rejected'
  return ''
}

export function canPreviewReviewImage(ownerId: string, actorId: string, active: boolean, admin: boolean) {
  return active && (ownerId === actorId || admin)
}
