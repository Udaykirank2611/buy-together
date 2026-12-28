import { client, isDemo, refresh, snapshot } from './store'
import { completeDemoSplit, deleteDemoSplit, editDemoSplit, rateDemoSplit } from './splitDemo'
import type { SplitEdit } from './splitEdit'
import {
  transact,
  setDemoSession,
  registerDemo,
  checkDemo,
  demoActor,
  demoAdmin,
  activity,
  notify,
  now,
  uuid,
} from './demo'
import {
  changeMembership,
  publishListing,
  openThread,
  postMessage,
  moderateDemo,
  profileFields,
} from './actions'
import { quoteExpiry, validatePosting } from './domain'
import { normalizeCarPhone } from './carFields'
import { isVehicleCategory } from './groupCategories'
import { validateOfferPieces } from './offerPieces'
import { formatOfferMessage, messageCharacterLimit } from './chat'
import { attachmentUrl, upload } from './uploads'
// Text moderation paused (images still checked)
// import { assertSafePayload } from './moderation'
import type { DemoStore } from './seed'
import type { Profile, OfferInput, GroupInput, Kind } from './types'
export { client, isDemo, refresh, useMarket, snapshot } from './store'

async function change<T = void>(
  action: string,
  payload: Record<string, unknown>,
  demo: (s: DemoStore, user: string) => T,
) {
  if (!snapshot().user) throw new Error('Sign in to continue.')
  // assertSafePayload(payload)
  let value: T
  if (client) {
    const { data, error } = await client.rpc('market_action', {
      action,
      payload,
    })
    if (error) throw new Error(error.message)
    value = data as T
  } else if (isDemo) value = await transact((s) => demo(s, demoActor(s)))
  else throw new Error('Complete the backend configuration.')
  if ((action === 'message' || action === 'thread_read') && typeof payload.id === 'string')
    await refresh([payload.id])
  else await refresh(action === 'notice_read' ? [] : 'all')
  return value
}
export async function demoSession(id: string | null, remember = true) {
  if (!isDemo) throw new Error('Local demo mode is unavailable.')
  setDemoSession(id, remember)
  await refresh()
}
export async function demoSignup(
  p: Partial<Profile> & { email?: string; phone?: string },
  password: string,
) {
  if (!isDemo) throw new Error('Local demo mode is unavailable.')
  const profile = await registerDemo(p, password)
  await demoSession(profile.id)
  return profile
}
export async function demoLogin(
  email: string,
  password: string,
  remember = true,
) {
  if (!isDemo) throw new Error('Local demo mode is unavailable.')
  await demoSession(await checkDemo(email, password), remember)
}
export async function adminMutation(
  action: string,
  payload: Record<string, unknown>,
) {
  // assertSafePayload(payload)
  if (client) {
    const { error } = await client.rpc('moderate', { action, payload })
    if (error) throw new Error(error.message)
  } else if (isDemo) await transact((s) => moderateDemo(s, action, payload))
  else throw new Error('Complete the backend configuration.')
  await refresh()
}

const openConversation = (kind: Kind | 'direct', targetId: string) =>
  change('open_thread', { kind, id: targetId }, (s) =>
    openThread(s, kind, targetId),
  )

export const api = {
  editSplit: (input: SplitEdit, expectedUpdatedAt?: string) => {
    validatePosting(input, snapshot().isAdmin)
    return change('edit_offer', { ...input, expectedUpdatedAt }, (s, actor) => editDemoSplit(s, actor, input))
  },
  deleteSplit: (id: string) =>
    change('delete_split', { id }, (s, actor) => deleteDemoSplit(s, actor, id)),
  completeSplit: (id: string) =>
    change('complete_split', { id }, (s, actor) => completeDemoSplit(s, actor, id)),
  rateSplit: (id: string, partnerId: string, stars: number) =>
    change('rate_split', { id, partnerId, stars }, (s, actor) =>
      rateDemoSplit(s, actor, id, partnerId, stars),
    ),
  joinOffer: async (id: string, pieces: number) => {
    validateOfferPieces(pieces, 100000)
    return change('join', { kind: 'offer', id, pieces }, (s) =>
      changeMembership(s, 'offer', id, true, undefined, pieces),
    )
  },
  removeOfferMember: (id: string, userId: string) =>
    change('remove_offer_member', { id, userId }, (s, user) => {
      const offer = s.offers.find((o) => o.id === id)
      if (!offer || offer.ownerId !== user) throw new Error('Only the offer owner can remove a buyer.')
      changeMembership(s, 'offer', id, false, undefined, undefined, userId)
    }),
  async join(kind: Kind, id: string, phone?: string) {
    if (kind === 'offer') return api.joinOffer(id, 1)
    const group = snapshot().groups.find((item) => item.id === id)
    const contact = (group && isVehicleCategory(group.category)) || phone !== undefined
      ? { phone: normalizeCarPhone(phone ?? '') }
      : {}
    await change('join', { kind, id, ...contact }, (s) =>
      changeMembership(s, kind, id, true, contact.phone),
    )
  },
  leave: (kind: Kind, id: string) =>
    change('leave', { kind, id }, (s) => changeMembership(s, kind, id, false)),
  toggleSave: (kind: Kind, id: string) =>
    change('save', { kind, id }, (s, user) => {
      if (!(kind === 'offer' ? s.offers : s.groups).some((x) => x.id === id))
        throw new Error('Listing unavailable.')
      const i = s.saved.findIndex(
        (m) => m.targetId === id && m.kind === kind && m.userId === user,
      )
      if (i < 0) s.saved.push({ kind, targetId: id, userId: user })
      else s.saved.splice(i, 1)
    }),
  createOffer: (input: OfferInput) => {
    validatePosting(input, snapshot().isAdmin)
    return change('create_offer', input, (s) =>
      publishListing(s, 'offer', input),
    )
  },
  createGroup: (input: GroupInput) => {
    validatePosting(input, snapshot().isAdmin)
    return change('create_group', input, (s) =>
      publishListing(s, 'group', input),
    )
  },
  report: (kind: string, id: string, reason: string) =>
    change('report', { kind, id, reason }, (s, user) => {
      if (!reason.trim() || reason.trim().length > 2000)
        throw new Error('Add a report reason (up to 2,000 characters).')
      s.reports.unshift({
        id: uuid(),
        userId: user,
        kind,
        targetId: id,
        reason: reason.trim(),
        status: 'pending',
        createdAt: now(),
      })
    }),
  updateProfile: (p: Partial<Profile>) =>
    change('profile', profileFields(p), (s, user) => {
      if (p.name != null && !p.name.trim()) throw new Error('Name is required.')
      const current = s.profiles.find((profile) => profile.id === user)!
      const fields = profileFields(p)
      if (p.preferences) fields.preferences = { ...current.preferences, ...p.preferences }
      Object.assign(current, fields)
    }),
  updatePreferences: (p: Record<string, unknown>) =>
    change('preferences', p, (s, user) => {
      Object.assign(s.profiles.find((n) => n.id === user)!.preferences, p)
    }),
  markRead: (id?: string) =>
    change('notice_read', { id }, (s, user) => {
      for (const n of s.notifications)
        if (n.userId === user && (!id || n.id === id)) n.read = true
    }),
  openConversation,
  async openOfferChat(offerId: string) {
    const { user, offers } = snapshot()
    if (!user) throw new Error('Sign in to message the seller.')
    const offer = offers.find((listing) => listing.id === offerId)
    if (!offer?.ownerId) throw new Error('This offer has no seller to message.')
    if (offer.ownerId === user.id) throw new Error('You posted this offer.')
    return change('open_offer_chat', { id: offerId }, (s, actor) => {
      if (s.blocks.some((block) => (block.userId === actor && block.targetId === offer.ownerId) || (block.userId === offer.ownerId && block.targetId === actor)))
        throw new Error('Conversation unavailable.')
      const existing = s.conversations.find((c) => c.kind === 'direct' && c.offerId === offerId && s.conversationMembers.some((m) => m.conversationId === c.id && m.userId === actor))
      if (existing) return existing.id
      const id = uuid()
      s.conversations.push({ id, kind: 'direct', targetId: offer.ownerId, offerId, title: offer.title, createdAt: now() })
      s.conversationMembers.push(...[actor, offer.ownerId].map((userId) => ({ userId, conversationId: id, lastRead: now() })))
      return id
    })
  },
  async sendMessage(
    conversationId: string,
    body: string,
    attachment = '',
    offerId?: string,
  ) {
    if (!body.trim() && !attachment)
      throw new Error('Write a message or add an attachment.')
    if (offerId) {
      const market = snapshot()
      const offer = market.offers.find((listing) => listing.id === offerId)
      const thread = market.conversations.find(
        (chat) => chat.id === conversationId,
      )
      if (
        thread?.kind !== 'direct' ||
        !offer ||
        !market.conversationMembers.some(
          (member) =>
            member.conversationId === conversationId &&
            member.userId === offer.ownerId,
        )
      )
        throw new Error('This offer is unavailable in this conversation.')
    }
    const message = formatOfferMessage(body, offerId)
    if (message.length > 5000)
      throw new Error(
        `Keep the message within ${messageCharacterLimit(offerId).toLocaleString()} characters.`,
      )
    return change(
      'message',
      { id: conversationId, body: message, attachment },
      (s) => postMessage(s, conversationId, message, attachment),
    )
  },
  readConversation: (id: string) =>
    change('thread_read', { id }, (s, user) => {
      const m = s.conversationMembers.find(
        (m) => m.userId === user && m.conversationId === id,
      )
      if (m) m.lastRead = now()
    }),
  block: (id: string) =>
    change('block', { id }, (s, user) => {
      if (id === user || !s.profiles.some((p) => p.id === id))
        throw new Error('Choose another shopper.')
      if (!s.blocks.some((b) => b.targetId === id && b.userId === user))
        s.blocks.push({ userId: user, targetId: id })
    }),
  unblock: (id: string) =>
    change('unblock', { id }, (s, user) => {
      s.blocks = s.blocks.filter((b) => b.targetId !== id || b.userId !== user)
    }),
  interest: (id: string) =>
    change('interest', { id }, (s, user) => {
      const q = s.quotes.find((q) => q.id === id)
      if (
        !q ||
        quoteExpiry(q.validUntil) < Date.now() ||
        !s.groupMembers.some(
          (m) => m.groupId === q.groupId && m.userId === user,
        )
      )
        throw new Error(
          'Join the group to express interest in a current quotation.',
        )
      const i = s.interests.findIndex(
        (x) => x.userId === user && x.quoteId === id,
      )
      if (i < 0) s.interests.push({ userId: user, quoteId: id })
      else s.interests.splice(i, 1)
    }),
  requestQuotes: (id: string) =>
    change('request_quotes', { id }, (s, user) => {
      const g = s.groups.find((g) => g.id === id)
      if (
        !g ||
        (g.ownerId !== user && !demoAdmin(user)) ||
        g.status !== 'Ready for Quotations' ||
        g.joined < g.capacity
      )
        throw new Error(
          'Only the organizer of a ready group or a moderator can request quotations.',
        )
      g.status = 'Negotiating'
      for (const m of s.groupMembers.filter((m) => m.groupId === id))
        notify(
          s,
          m.userId,
          'Quotations requested',
          g.title,
          '/dashboard/groups/' + id,
        )
      activity(s, user, 'Requested seller quotations for ' + g.title)
    }),
  signOut: async () => {
    if (client) {
      const { error } = await client.auth.signOut()
      if (error) throw error
    } else setDemoSession(null)
    await refresh()
  },
  deleteAccount: async () => {
    if (client) {
      const { error } = await client.functions.invoke('delete-account')
      if (error) throw error
      await client.auth.signOut({ scope: 'local' })
    } else if (isDemo) {
      await transact((s) => {
        const id = demoActor(s)
        const offers = s.offers
            .filter((o) => o.ownerId === id)
            .map((o) => o.id),
          groups = s.groups.filter((g) => g.ownerId === id).map((g) => g.id)
        const threads = s.conversations
          .filter(
            (c) =>
              (c.kind === 'direct' &&
                s.conversationMembers.some(
                  (m) => m.conversationId === c.id && m.userId === id,
                )) ||
              offers.includes(c.targetId) ||
              groups.includes(c.targetId),
          )
          .map((c) => c.id)
        s.profiles = s.profiles.filter((p) => p.id !== id)
        s.accounts = s.accounts.filter((a) => a.id !== id)
        s.groups = s.groups.filter((g) => g.ownerId !== id)
        s.offers = s.offers.filter((o) => o.ownerId !== id)
        s.groupMembers = s.groupMembers.filter(
          (m) => m.userId !== id && !groups.includes(m.groupId),
        )
        s.carInterestContacts = s.carInterestContacts.filter(
          (m) => m.userId !== id && !groups.includes(m.groupId),
        )
        s.offerMembers = s.offerMembers.filter(
          (m) => m.userId !== id && !offers.includes(m.offerId),
        )
        s.pastOfferMembers = s.pastOfferMembers?.filter(
          (m) => m.userId !== id && !offers.includes(m.offerId),
        )
        s.ratings = s.ratings?.filter(
          (r) => r.author !== id && r.recipient !== id && !offers.includes(r.offerId),
        )
        for (const g of s.groups) {
          g.joined = s.groupMembers.filter((m) => m.groupId === g.id).length
          if (g.status === 'Ready for Quotations' && g.joined < g.capacity)
            g.status = 'Recruiting'
        }
        for (const o of s.offers) {
          o.joined = s.offerMembers.filter((m) => m.offerId === o.id).length
          if (o.status === 'Full' && o.joined < o.capacity) o.status = 'Open'
        }
        s.messages = s.messages.filter(
          (m) => m.senderId !== id && !threads.includes(m.conversationId),
        )
        s.conversations = s.conversations.filter((c) => !threads.includes(c.id))
        s.conversationMembers = s.conversationMembers.filter(
          (m) => m.userId !== id && !threads.includes(m.conversationId),
        )
        s.saved = s.saved.filter(
          (m) =>
            m.userId !== id &&
            !offers.includes(m.targetId) &&
            !groups.includes(m.targetId),
        )
        s.activities = s.activities.filter((a) => a.userId !== id)
        s.notifications = s.notifications.filter((a) => a.userId !== id)
        s.reports = s.reports.filter(
          (r) => r.userId !== id && r.targetId !== id,
        )
        s.quotes = s.quotes.filter((q) => !groups.includes(q.groupId))
        s.interests = s.interests.filter(
          (m) => m.userId !== id && s.quotes.some((q) => q.id === m.quoteId),
        )
        s.blocks = s.blocks.filter((b) => b.userId !== id && b.targetId !== id)
      })
      setDemoSession(null)
    }
    await refresh()
  },
  upload,
  attachmentUrl,
}
