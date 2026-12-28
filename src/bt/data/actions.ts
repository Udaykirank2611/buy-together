import { activity, demoActor, demoAdmin, notify, now, uuid } from './demo'
import { defaultImage } from './seed'
import type { DemoStore } from './seed'
import { assertJoin, quoteExpiry, validatePosting } from './domain'
import { normalizeCarPhone, validatedCarFields } from './carFields'
import { isVehicleCategory } from './groupCategories'
import { remainingOfferPieces, validateOfferPieces } from './offerPieces'
import type {
  Group,
  GroupInput,
  Kind,
  Offer,
  OfferInput,
  Profile,
  Quote,
} from './types'

export function changeMembership(
  s: DemoStore,
  kind: Kind,
  id: string,
  joining: boolean,
  phone?: string,
  pieces = 1,
  removedUser?: string,
) {
  const viewer = demoActor(s),
    actor = removedUser ?? viewer,
    group = kind === 'group',
    listing = (group ? s.groups : s.offers).find((l) => l.id === id)
  if (!listing) throw new Error('Listing no longer available.')
  if (!group && (listing as Offer).completedAt)
    throw new Error('This split is already completed.')
  const members = () =>
    group
      ? s.groupMembers.filter((m) => m.groupId === id).map((m) => m.userId)
      : s.offerMembers.filter((m) => m.offerId === id).map((m) => m.userId)
  if (joining) {
    const currentMembers = members()
    if (!group) {
      if (currentMembers.includes(actor)) return
      validateOfferPieces(pieces, remainingOfferPieces(listing as Offer))
    }
    const contact = group && isVehicleCategory(listing.category)
      ? normalizeCarPhone(phone ?? '')
      : null
    const updatingContact = contact !== null && currentMembers.includes(actor)
    if (!updatingContact) assertJoin(listing, currentMembers, actor)
    if (contact) {
      const existing = s.carInterestContacts.find(
        (member) => member.groupId === id && member.userId === actor,
      )
      if (existing) existing.phone = contact
      else s.carInterestContacts.push({ userId: actor, groupId: id, phone: contact })
      if (updatingContact) return
    }
    if (group) s.groupMembers.push({ userId: actor, groupId: id })
    else {
      s.offerMembers.push({ userId: actor, offerId: id, pieces })
      ;(listing as Offer).claimedPieces = (listing as Offer).quantity - remainingOfferPieces(listing as Offer) + pieces
    }
    const thread = s.conversations.find(
      (c) => c.kind === kind && c.targetId === id,
    )
    if (
      thread &&
      !s.conversationMembers.some(
        (m) => m.conversationId === thread.id && m.userId === actor,
      )
    )
      s.conversationMembers.push({
        conversationId: thread.id,
        userId: actor,
        lastRead: now(),
      })
  } else {
    if (!members().includes(actor)) throw new Error('You are not a member.')
    if (listing.ownerId === actor)
      throw new Error('The organizer must stay with the listing.')
    if (group) {
      s.groupMembers = s.groupMembers.filter(
        (m) => m.groupId !== id || m.userId !== actor,
      )
      s.carInterestContacts = s.carInterestContacts.filter(
        (m) => m.groupId !== id || m.userId !== actor,
      )
    } else {
      const offer = listing as Offer
      const member = s.offerMembers.find((m) => m.offerId === id && m.userId === actor)
      const released = member?.pieces ?? offer.quantity / offer.capacity
      offer.claimedPieces = offer.quantity - remainingOfferPieces(offer) - released
      const previous = (s.pastOfferMembers ??= [])
      const saved = previous.find(m => m.offerId === id && m.userId === actor)
      const departed = { offerId: id, userId: actor, pieces: released, removed: viewer !== actor }
      if (saved) Object.assign(saved, departed)
      else previous.push(departed)
      s.offerMembers = s.offerMembers.filter(
        (m) => m.offerId !== id || m.userId !== actor,
      )
    }
    const thread = s.conversations.find(
      (c) => c.kind === kind && c.targetId === id,
    )
    if (thread)
      s.conversationMembers = s.conversationMembers.filter(
        (m) => m.conversationId !== thread.id || m.userId !== actor,
      )
  }
  listing.joined = members().length
  if (group && ['Recruiting', 'Ready for Quotations'].includes(listing.status))
    listing.status =
      listing.joined >= listing.capacity ? 'Ready for Quotations' : 'Recruiting'
  if (!group && ['Open', 'Full'].includes(listing.status))
    listing.status = remainingOfferPieces(listing as Offer) === 0 || listing.joined >= listing.capacity ? 'Full' : 'Open'
  if (removedUser) {
    activity(s, viewer, 'Removed a buyer from ' + listing.title)
    notify(s, actor, 'Offer participation ended', listing.title, '/dashboard/offers/' + id)
  } else activity(s, actor, (joining ? 'Joined ' : 'Left ') + listing.title)
  if (joining && actor !== listing.ownerId)
    notify(
      s,
      listing.ownerId,
      listing.joined === listing.capacity
        ? 'Target reached'
        : 'A shopper joined',
      listing.title,
      '/dashboard/' + (group ? 'groups/' : 'offers/') + id,
    )
}
export function publishListing(
  s: DemoStore,
  kind: Kind,
  input: OfferInput | GroupInput,
) {
  const actor = demoActor(s)
  validatePosting(input, demoAdmin(actor))
  const common = {
    image: defaultImage(input.category),
    brand: '',
    description: '',
    area: '',
    lat: null,
    lng: null,
    ...input,
    id: uuid(),
    ownerId: actor,
    joined: 1,
    createdAt: now(),
  }
  if (kind === 'offer') {
    const listing = {
      meetingArea: '',
      minParticipants: 2,
      offerType: 'Bundle Offer',
      ...common,
      status: 'Open',
      completedAt: null,
      claimedPieces: (input as OfferInput).ownerPieces ?? (input as OfferInput).quantity / input.capacity,
    } as Offer
    if (listing.claimedPieces === listing.quantity) listing.status = 'Full'
    s.offers.unshift(listing)
    s.offerMembers.push({ userId: actor, offerId: listing.id, pieces: listing.claimedPieces })
    openThread(s, 'offer', listing.id)
  } else {
    const listing = {
      variant: '',
      fuel: '',
      transmission: '',
      spec: '',
      color: '',
      condition: 'New',
      flexible: true,
      radius: 25,
      ...common,
      status: 'Recruiting',
    } as Group
    s.groups.unshift(listing)
    s.groupMembers.push({ userId: actor, groupId: listing.id })
  }
  activity(s, actor, 'Published ' + input.title)
  for (const p of s.profiles.filter(
    (p) =>
      p.id !== actor &&
      p.city === input.city &&
      p.interests.includes(input.category),
  )) {
    notify(
      s,
      p.id,
      kind === 'group' ? 'New group match' : 'New compatible offer',
      input.title,
      '/dashboard/' + (kind === 'group' ? 'groups/' : 'offers/') + common.id,
    )
  }
  return common.id
}
export function openThread(
  s: DemoStore,
  kind: Kind | 'direct',
  targetId: string,
) {
  const actor = demoActor(s)
  let title = '',
    members: string[] = []
  if (kind === 'direct') {
    const recipient = s.profiles.find(
      (p) => p.id === targetId && p.status === 'active',
    )
    if (
      !recipient ||
      actor === targetId ||
      s.blocks.some(
        (b) =>
          [actor, targetId].includes(b.userId) &&
          [actor, targetId].includes(b.targetId),
      )
    )
      throw new Error('Conversation unavailable.')
    const existing = s.conversations.find(
      (c) =>
        c.kind === 'direct' &&
        [actor, targetId].every((u) =>
          s.conversationMembers.some(
            (m) => m.conversationId === c.id && m.userId === u,
          ),
        ),
    )
    if (existing) return existing.id
    members = [actor, targetId]
    title = 'Direct conversation'
  } else {
    const listing = (kind === 'group' ? s.groups : s.offers).find(
      (l) => l.id === targetId,
    )
    if (!listing) throw new Error('Listing unavailable.')
    members =
      kind === 'group'
        ? s.groupMembers
            .filter((m) => m.groupId === targetId)
            .map((m) => m.userId)
        : s.offerMembers
            .filter((m) => m.offerId === targetId)
            .map((m) => m.userId)
    if (!members.includes(actor))
      throw new Error('Join to access the discussion.')
    const existing = s.conversations.find(
      (c) => c.kind === kind && c.targetId === targetId,
    )
    if (existing) return existing.id
    title = listing.title
  }
  const id = uuid()
  s.conversations.push({ id, kind, targetId, title, createdAt: now() })
  s.conversationMembers.push(
    ...members.map((userId) => ({
      userId,
      conversationId: id,
      lastRead: now(),
    })),
  )
  return id
}
export function postMessage(
  s: DemoStore,
  conversationId: string,
  body: string,
  attachment: string,
) {
  const actor = demoActor(s),
    members = s.conversationMembers.filter(
      (m) => m.conversationId === conversationId,
    )
  if (!members.some((m) => m.userId === actor))
    throw new Error('Conversation unavailable.')
  if ((!body.trim() && !attachment) || body.length > 5000)
    throw new Error(
      'Enter a message of up to 5,000 characters or an attachment.',
    )
  if (
    s.blocks.some(
      (b) =>
        (members.some((m) => m.userId === b.userId) && b.targetId === actor) ||
        (members.some((m) => m.userId === b.targetId) && b.userId === actor),
    )
  )
    throw new Error('Messaging is restricted in this conversation.')
  s.messages.push({
    id: uuid(),
    senderId: actor,
    conversationId,
    body: body.trim(),
    attachment,
    createdAt: now(),
  })
  members.find((m) => m.userId === actor)!.lastRead = now()
  for (const m of members.filter((m) => m.userId !== actor))
    notify(
      s,
      m.userId,
      'New message',
      body.slice(0, 120) || 'New attachment',
      '/dashboard/messages?conversation=' + conversationId,
    )
}
export function moderateDemo(
  s: DemoStore,
  action: string,
  p: Record<string, unknown>,
) {
  const actor = demoActor(s)
  if (!demoAdmin(actor)) throw new Error('Administrator access required.')
  const id = String(p.id || ''),
    lookup = <T extends { id: string }>(items: T[]) => {
      const item = items.find((r) => r.id === id)
      if (!item) throw new Error('Record unavailable.')
      return item
    }
  if (action === 'suspendUser' || action === 'restoreUser') {
    if (id === actor) throw new Error('You cannot suspend yourself.')
    lookup(s.profiles).status =
      action === 'suspendUser' ? 'suspended' : 'active'
  } else if (action === 'approveOffer' || action === 'closeOffer') {
    const o = lookup(s.offers)
    if (o.completedAt) throw new Error('This split is already completed.')
    o.status =
      action === 'closeOffer'
        ? 'Closed'
        : o.joined === o.capacity || remainingOfferPieces(o) === 0
          ? 'Full'
          : 'Open'
  } else if (action === 'editCar') {
    const group = lookup(s.groups)
    if (group.category !== 'Cars') throw new Error('Car group unavailable.')
    Object.assign(group, validatedCarFields(p))
  } else if (action === 'closeGroup') lookup(s.groups).status = 'Closed'
  else if (action === 'resolveReport' || action === 'dismissReport') {
    const r = lookup(s.reports)
    r.status = action === 'resolveReport' ? 'resolved' : 'dismissed'
    notify(
      s,
      r.userId,
      'Report updated',
      'Your report has been ' + r.status + '.',
      '/dashboard/notifications',
    )
  } else if (action === 'addDealer') {
    if (!String(p.name || '').trim() || !String(p.location || '').trim())
      throw new Error('Enter a dealer name and location.')
    s.dealers.push({
      id: uuid(),
      name: String(p.name),
      location: String(p.location),
      status: 'pending',
      createdAt: now(),
    })
  } else if (action === 'verifyDealer' || action === 'suspendDealer') {
    if (action === 'verifyDealer' && String(p.evidence || '').trim().length < 4)
      throw new Error('Record the evidence reviewed for this dealer.')
    lookup(s.dealers).status =
      action === 'verifyDealer' ? 'verified' : 'suspended'
  } else if (action === 'addQuote') {
    const g = s.groups.find((g) => g.id === p.groupId),
      d = s.dealers.find((d) => d.id === p.dealerId && d.status === 'verified')
    if (!g || !d || !['Negotiating', 'Quotes Received'].includes(g.status))
      throw new Error(
        'Choose a verified dealer and a group accepting quotations.',
      )
    const nums = ['basePrice', 'discount', 'charges', 'taxes', 'insurance'].map(
      (k) => Number(p[k] || 0),
    )
    const until = quoteExpiry(String(p.validUntil))
    if (
      nums.some((n) => !Number.isFinite(n) || n < 0) ||
      nums[0] <= 0 ||
      nums[1] > nums[0] ||
      !Number.isFinite(until) ||
      until <= Date.now() ||
      !Number.isInteger(Number(p.minimumBuyers)) ||
      Number(p.minimumBuyers) < 1 ||
      Number(p.minimumBuyers) > g.capacity ||
      !String(p.terms || '').trim()
    )
      throw new Error(
        'Enter valid quotation terms, prices, minimum buyers and validity.',
      )
    const [basePrice, discount, charges, taxes, insurance] = nums
    const q: Quote = {
      id: uuid(),
      groupId: g.id,
      dealerId: d.id,
      product: String(p.product || g.title),
      dealerName: d.name,
      location: d.location,
      basePrice,
      discount,
      charges,
      taxes,
      insurance,
      finalAmount:
        Math.round((basePrice - discount + charges + taxes + insurance) * 100) /
        100,
      validUntil: String(p.validUntil),
      minimumBuyers: Number(p.minimumBuyers),
      terms: String(p.terms),
      createdAt: now(),
    }
    s.quotes.push(q)
    g.status = 'Quotes Received'
    for (const m of s.groupMembers.filter((m) => m.groupId === g.id))
      notify(
        s,
        m.userId,
        'Dealer quotation received',
        g.title,
        '/dashboard/groups/' + g.id,
      )
  } else throw new Error('Unknown moderation action.')
  s.auditLogs.unshift({
    id: uuid(),
    actorId: actor,
    action,
    targetId: id || String(p.groupId || ''),
    createdAt: now(),
  })
}
export const profileFields = (p: Partial<Profile>) =>
  Object.fromEntries(
    Object.entries(p).filter(([key]) =>
      ['name', 'city', 'state', 'interests', 'avatar', 'preferences'].includes(
        key,
      ),
    ),
  )
