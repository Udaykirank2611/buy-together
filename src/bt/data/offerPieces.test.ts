import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pieceOfferTerms, offerPiecePrice, remainingOfferPieces, openSplitOffer } from './offerPieces'
import { availability, matchListings } from './domain'
import { adminMutation, api, demoSession, snapshot } from './core'
import { STORE } from './demo'
import { demoId, makeSeed } from './seed'

vi.mock('@/integrations/supabase/client', () => ({ supabase: null }))

describe('piece-based offer sharing', () => {
  const owner = demoId(1, 0), buyer = demoId(1, 4), outsider = demoId(1, 5)
  let id: string
  beforeEach(async () => {
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem(STORE, JSON.stringify(makeSeed()))
    await demoSession(owner)
    id = await api.createOffer({ title: 'Dress split test', category: 'Fashion', city: 'Hyderabad', store: 'Test store', originalPrice: 1500, quantity: 3, ...pieceOfferTerms(1500, 500, 3, 2), expiresAt: '2099-01-01' })
  })

  it('prices a ₹1500 buy-one-get-two offer at ₹500 a piece and reserves two for the owner', () => {
    const offer = snapshot().offers.find((o) => o.id === id)
    if (!offer) throw new Error('Missing offer')
    expect(offer.totalPrice).toBe(1500)
    expect(offerPiecePrice(offer)).toBe(500)
    expect(remainingOfferPieces(offer)).toBe(1)
    expect(snapshot().offerMembers.find((m) => m.offerId === id && m.userId === owner)?.pieces).toBe(2)
  })

  it('hides complete offers even when the status or one counter lags behind', () => {
    const offer = snapshot().offers.find((o) => o.id === id)!
    const cases = [
      { ...offer, quantity: 2, claimedPieces: 2 },
      { ...offer, claimedPieces: 3 },
      { ...offer, joined: offer.capacity, claimedPieces: 1 },
      { ...offer, joined: offer.capacity, claimedPieces: undefined },
      { ...offer, status: 'Full' as const },
      { ...offer, expiresAt: '2001-01-01' },
    ]
    expect(openSplitOffer(offer)).toBe(true)
    for (const closed of cases) expect(availability(closed)).toBe(false)
    expect(matchListings(cases, { city: offer.city, interests: [offer.category] })).toEqual([])
  })

  it('rejects requests exceeding the one remaining piece', async () => {
    await demoSession(buyer)
    await expect(api.joinOffer(id, 2)).rejects.toThrow('remaining quantity')
    await expect(api.joinOffer(id, 0)).rejects.toThrow()
    await expect(api.joinOffer(id, 1.5)).rejects.toThrow()
    expect(snapshot().joinedOffers).not.toContain(id)
  })

  it('uses one group chat, adds the buyer, and ignores repeated joins', async () => {
    await demoSession(buyer)
    await api.joinOffer(id, 1)
    await api.joinOffer(id, 1)
    const chat = await api.openConversation('offer', id)
    expect(await api.openConversation('offer', id)).toBe(chat)
    expect(snapshot().offers.find((o) => o.id === id)).toMatchObject({ joined: 2, claimedPieces: 3, status: 'Full' })
    expect(snapshot().conversations.filter((c) => c.kind === 'offer' && c.targetId === id)).toHaveLength(1)
    expect(snapshot().conversationMembers.filter((m) => m.conversationId === chat).map((m) => m.userId).sort()).toEqual([owner, buyer].sort())
  })

  it('allows only the owner to remove another buyer and frees their pieces and chat access', async () => {
    await demoSession(buyer)
    await api.joinOffer(id, 1)
    const chat = await api.openConversation('offer', id)
    await demoSession(outsider)
    await expect(api.removeOfferMember(id, buyer)).rejects.toThrow('Only the offer owner')
    await demoSession(owner)
    await expect(api.removeOfferMember(id, owner)).rejects.toThrow('organizer')
    await api.removeOfferMember(id, buyer)
    expect(snapshot().offers.find((o) => o.id === id)).toMatchObject({ joined: 1, claimedPieces: 2, status: 'Open' })
    expect(snapshot().conversationMembers.some((m) => m.conversationId === chat && m.userId === buyer)).toBe(false)
    await demoSession(buyer)
    await expect(api.sendMessage(chat, 'hi')).rejects.toThrow('unavailable')
    await api.joinOffer(id, 1)
    expect(await api.openConversation('offer', id)).toBe(chat)
  })

  it('removes group chat access when a buyer becomes not interested', async () => {
    await demoSession(buyer)
    await api.joinOffer(id, 1)
    const chat = await api.openConversation('offer', id)
    await api.leave('offer', id)
    expect(snapshot().joinedOffers).not.toContain(id)
    expect(snapshot().conversations.some((c) => c.id === chat)).toBe(false)
    expect(snapshot().offers.find((o) => o.id === id)?.claimedPieces).toBe(2)
  })

  it('keeps an offer full when it is reapproved with all three pieces reserved by two people', async () => {
    await demoSession(buyer)
    await api.joinOffer(id, 1)
    await demoSession(demoId(1, 1))
    await adminMutation('approveOffer', { id })
    expect(snapshot().offers.find((o) => o.id === id)).toMatchObject({ joined: 2, claimedPieces: 3, status: 'Full' })
  })
})
