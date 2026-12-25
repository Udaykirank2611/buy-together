import { activity, notify, now } from './demo'
import type { DemoStore } from './seed'
import type { RatingSummary, SplitHistory } from './types'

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
    if (!mine && !owner) continue
    const others = owner
      ? members.filter(m => m.userId !== actor).map(m => m.userId)
      : [o.ownerId]
    const partners = others.map(id => {
      const user = s.profiles.find(p => p.id === id)
      return {
        id, name: user?.name || 'Member', avatar: user?.avatar || '',
        stars: scores.find(r => r.offerId === o.id && r.author === actor && r.recipient === id)?.stars ?? null,
      }
    })
    const { id, title, image, store, city, createdAt, expiresAt, status, quantity, totalPrice } = o
    splits.push({
      id, title, image, store, city, createdAt, expiresAt, status, quantity, totalPrice,
      pieces: mine?.pieces ?? quantity / o.capacity, role: owner ? 'posted' : 'joined',
      completedAt: o.completedAt ?? null, partners,
      canComplete: owner && partners.length > 0 && ['Open', 'Full'].includes(status),
    })
  }
  return { ratings, splits }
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
  s.saved = s.saved.filter(saved => saved.kind !== 'offer' || saved.targetId !== id)
  activity(s, actor, 'Deleted ' + offer.title)
}

export function completeDemoSplit(s: DemoStore, actor: string, id: string) {
  const split = demoSplitData(s, actor).splits.find(item => item.id === id)
  const offer = s.offers.find(o => o.id === id)
  if (!split?.canComplete || !offer) throw new Error('This split cannot be completed.')
  offer.status = 'Closed'
  offer.completedAt = now()
  for (const member of [actor, ...split.partners.map(p => p.id)]) {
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
  if (!split?.completedAt || !partner || partner.stars !== null)
    throw new Error('This rating is unavailable or was already submitted.')
  if (!Number.isInteger(stars) || stars < 1 || stars > 5)
    throw new Error('Select a rating from 1 to 5.')
  s.ratings ??= []
  s.ratings.push({ offerId: id, author: actor, recipient: partnerId, stars })
}
