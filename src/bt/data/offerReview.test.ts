import { describe, expect, it } from 'vitest'
import { availability } from './domain'
import { canPreviewReviewImage, isOfferUnderReview } from './offerReview'
import type { Offer } from './types'

const offer: Offer = {
  id: 'offer', ownerId: 'poster', title: 'Dress', brand: '', category: 'Fashion', image: '',
  city: 'Hyderabad', area: '', description: '', lat: null, lng: null, capacity: 3, joined: 1,
  createdAt: '', store: 'Shop', offerType: 'Buy 1 Get 2', originalPrice: 1500, totalPrice: 1500,
  quantity: 3, claimedPieces: 2, minParticipants: 1, expiresAt: '2099-01-01', status: 'Processing', meetingArea: '',
}
describe('split-bill image review rules', () => {
  it('does not allow interest while a photo is processing', () => {
    expect(availability(offer)).toBe(false)
    expect(isOfferUnderReview(offer)).toBe(true)
  })
  it('does not allow interest in a rejected photo', () => {
    expect(availability({ ...offer, status: 'Rejected' })).toBe(false)
  })
  it('allows interest after approval with pieces still available', () => {
    expect(availability({ ...offer, status: 'Open', imageReview: 'approved' })).toBe(true)
  })
  it('limits private previews to active owners and administrators', () => {
    expect(canPreviewReviewImage('poster', 'poster', true, false)).toBe(true)
    expect(canPreviewReviewImage('poster', 'admin', true, true)).toBe(true)
    expect(canPreviewReviewImage('poster', 'buyer', true, false)).toBe(false)
    expect(canPreviewReviewImage('poster', 'admin', false, true)).toBe(false)
  })
})