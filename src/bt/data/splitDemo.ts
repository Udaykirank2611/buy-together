import { activity, notify, now } from './demo'
import type { DemoStore } from './seed'
import type { RatingSummary, SplitHistory } from './types'
import { canEditSplit, hasSplitChanges, type SplitEdit } from './splitEdit'
import { validateOfferPieces } from './offerPieces'

export function demoSplitData(s: DemoStore, actor: string) {
  const scores = s.ratings ?? []
  const totals = new Map<string, { sum: number; count: number }>()
  for (const { recipient, stars } of scores) {
    const total = totals.get(recipient) ?? { sum: 0, count: 0 }
    total.sum += stars
    total.count++
    totals.set(recipient, total)
  }
  const ratings: Record<string, RatingSummary> = {}
  for (const [id, { sum, count }] of totals) {
    ratings[id] = { average: Math.round((sum * 10) / count) / 10, count }
  }
  const splits: SplitHistory[] = []
  for (const o of s.offers) {
    const owner = actor === o.ownerId
    const members = s.offerMembers.filter(m => m.offerId === o.id)
    const mine = members.find(m => m.userId === actor)
    const departed = (s.pastOfferMembers ?? []).filter(m => m.offerId === o.id)
    if (!mine && !owner && !departed.some(m => m.userId === actor)) continue
    const active = new Set(members.map(m => m.userId))
    // A new reservation supersedes a prior departure without resetting either vote.
    const others = owner
      ? [...members.filter(m => m.userId !== actor), ...departed.filter(m => !active.has(m.userId))]
      : members.filter(m => m.userId === o.ownerId)
    const partners = others.map(({ userId: id, pieces }) => {
      const user = s.profiles.find(p => p.id === id)
      return {
        id, name: user?.name || 'Member', avatar: user?.avatar || '',
        pieces: pieces ?? o.quantity / o.capacity,
        left: !active.has(id),
        stars: scores.find(r => r.offerId === o.id && r.author === actor && r.recipient === id)?.stars ?? null,
      }
    }).sort((a, b) => Number(a.left) - Number(b.left) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    const { id, title, image, store, city, createdAt, expiresAt, status, quantity, totalPrice } = o
    splits.push({
      id, title, store, city, createdAt, expiresAt, status, quantity, totalPrice,
      image: o.imageReview === 'processing' || o.imageReview === 'rejected' ? '' : image,
      left: !owner && !mine,
      pieces: mine ? mine.pieces ?? quantity / o.capacity : 0, role: owner ? 'posted' : 'joined',
      completedAt: o.completedAt ?? null, partners,
      canComplete: canEditSplit(o, actor) && partners.some(p => !p.left),
    })
  }
  return { ratings, splits }
}

export function editDemoSplit(s: DemoStore, actor: string, input: SplitEdit) {
  const offer = s.offers.find(o => o.id === input.id)
  if (!offer || !canEditSplit(offer, actor)) throw new Error('Only your published, unfinished split offers can be edited.')
  const participants = s.offerMembers.filter(m => m.offerId === offer.id)
  const owner = participants.find(m => m.userId === actor)
  if (!owner) throw new Error('Your reservation is unavailable.')
  const pieces = owner.pieces ?? offer.quantity / offer.capacity
  const { ownerPieces, ...fields } = input
  const buyers = participants.filter(m => m.userId !== actor)
  if (buyers.length && (pieces !== ownerPieces || offer.quantity !== fields.quantity ||
      offer.capacity !== fields.capacity || offer.minParticipants !== fields.minParticipants))
    throw new Error('Piece counts are locked after another buyer joins.')
  validateOfferPieces(ownerPieces, fields.quantity)
  if (!hasSplitChanges(offer, pieces, input)) return offer.id
  Object.assign(offer, fields)
  if (!buyers.length) {
    owner.pieces = ownerPieces
    offer.claimedPieces = ownerPieces
    offer.status = ownerPieces === offer.quantity ? 'Full' : 'Open'
  }
  for (const buyer of buyers) {
    notify(s, buyer.userId, 'Split offer updated', offer.title + ' was edited by the owner. Review the latest details.', '/dashboard/offers/' + offer.id)
  }
  activity(s, actor, 'Edited ' + offer.title)
  return offer.id
}

export function deleteDemoSplit(s: DemoStore, actor: string, id: string) {
  const offer = s.offers.find(o => o.id === id)
  if (!offer || offer.ownerId !== actor) throw new Error('Only the person who posted this split can delete it.')
  if (offer.completedAt) throw new Error('Completed purchases and ratings stay in your history.')
  for (const p of s.offerMembers) {
    if (p.offerId === id && p.userId !== actor) {
      notify(s, p.userId, 'Split offer removed', offer.title + ' was removed by the organizer. Your reservation is cancelled.', '/dashboard/my-offers')
    }
  }
  s.offers = s.offers.filter(o => o.id !== id)
  s.offerMembers = s.offerMembers.filter(m => m.offerId !== id)
  s.pastOfferMembers = s.pastOfferMembers?.filter(m => m.offerId !== id)
  s.saved = s.saved.filter(saved => saved.kind !== 'offer' || saved.targetId !== id)
  activity(s, actor, 'Deleted ' + offer.title)
}

export function completeDemoSplit(s: DemoStore, actor: string, id: string) {
  const split = demoSplitData(s, actor).splits.find(item => item.id === id)
  const offer = s.offers.find(o => o.id === id)
  if (!split?.canComplete || !offer) throw new Error('This split cannot be completed.')
  offer.status = 'Closed'
  offer.completedAt = now()
  for (const member of [actor, ...split.partners.filter(p => !p.left).map(p => p.id)]) {
    const profile = s.profiles.find(p => p.id === member)
    if (profile) profile.completed++
    activity(s, member, 'Completed ' + offer.title)
    if (member !== actor) {
      notify(s, member, 'Split completed · Rate your partner', offer.title, '/dashboard/my-offers?offer=' + id)
    }
  }
}

export function rateDemoSplit(s: DemoStore, actor: string, id: string, partnerId: string, stars: number) {
  const split = demoSplitData(s, actor).splits.find(item => item.id === id)
  const partner = split?.partners.find(person => person.id === partnerId)
  if (!partner || partner.stars !== null)
    throw new Error('This rating is unavailable or was already submitted.')
  if (!Number.isInteger(stars) || stars < 1 || stars > 5)
    throw new Error('Select a rating from 1 to 5.')
  s.ratings ??= []
  s.ratings.push({ offerId: id, author: actor, recipient: partnerId, stars })
}
