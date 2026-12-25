import { makeSeed } from './seed'
import { emptySplits, loadHistory, loadRatings } from '../../../expo/market/splitData'
import { demoSplitData } from './splitDemo'
import { useSyncExternalStore } from 'react'
import type { Market, Notice } from './types'
import { messageNoticeBody } from './chat'
import { withoutRoomActivity } from '../rooms/lock'
import { demoCurrent, demoAdmin, storedDemo, STORE } from './demo'
import { supabase } from '@/integrations/supabase/client'
import type { SupabaseClient } from '@supabase/supabase-js'
const invalidConfiguration = false
// The app uses the project's shared Supabase client (untyped: the schema uses camelCase columns).
export const client = supabase as unknown as SupabaseClient
export const isDemo = !client && !invalidConfiguration
const empty: Market = {
  ...emptySplits,
  ready: false,
  error: '',
  mode: isDemo ? 'demo' : 'live',
  user: null,
  isAdmin: false,
  profiles: [],
  offers: [],
  groups: [],
  dealers: [],
  quotes: [],
  reports: [],
  notifications: [],
  conversations: [],
  messages: [],
  activities: [],
  savedOffers: [],
  savedGroups: [],
  joinedGroups: [],
  joinedOffers: [],
  quoteInterests: [],
  blockedUsers: [],
  groupMembers: [],
  offerMembers: [],
  conversationMembers: [],
  auditLogs: [],
}
let state: Market = empty
const listeners = new Set<() => void>()
const publish = (next: Market) => {
  state = withoutRoomActivity(next)
  listeners.forEach((fn) => fn())
}
export const snapshot = () => state
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
let initialPublicMarket: Market | undefined
function getServerMarket(): Market {
  if (!isDemo) return empty
  if (!initialPublicMarket) {
    const { offers, groups, profiles } = makeSeed()
    initialPublicMarket = { ...empty, ready: true, offers, groups, profiles }
  }
  return initialPublicMarket
}
export const useMarket = () =>
  useSyncExternalStore(subscribe, snapshot, getServerMarket)
let sessionVersion = 0
let lastRefresh = Promise.resolve()
let pendingRefresh: Promise<void> | undefined
export function refresh() {
  // Coalesce overlapping requests. A mutation waits for a read that starts
  // after it commits, even when a realtime event is refreshing the inbox.
  if (!pendingRefresh) {
    pendingRefresh = lastRefresh.then(() => {
      pendingRefresh = undefined
      return loadMarket()
    })
    lastRefresh = pendingRefresh
  }
  return pendingRefresh
}

function formatNotice(notice: Notice) {
  return notice.title === 'New message'
    ? { ...notice, body: messageNoticeBody(notice.body) }
    : notice
}

async function loadMarket() {
  const ticket = sessionVersion
  try {
    if (invalidConfiguration)
      throw new Error('Complete the Supabase URL and public key configuration.')
    if (!client) {
      const s = storedDemo(),
        id = demoCurrent(),
        user =
          s.profiles.find((p) => p.id === id && p.status === 'active') || null,
        actor = user?.id || '',
        isAdmin = demoAdmin(actor)
      const conversationIds = new Set(
        s.conversationMembers
          .filter((m) => m.userId === actor)
          .map((m) => m.conversationId),
      )
      const groups = s.groups,
        offers = s.offers
      publish({
        ...empty,
        ...demoSplitData(s, actor),
        ready: true,
        user,
        isAdmin,
        profiles: s.profiles.map((p) =>
          p.id === actor || isAdmin
            ? p
            : { ...p, preferences: {}, interests: [], state: '' },
        ),
        offers,
        groups,
        groupMembers: s.groupMembers.filter(
          (m) =>
            isAdmin ||
            s.groupMembers.some(
              (n) => n.groupId === m.groupId && n.userId === actor,
            ),
        ),
        offerMembers: s.offerMembers.filter(
          (m) =>
            isAdmin ||
            s.offerMembers.some(
              (n) => n.offerId === m.offerId && n.userId === actor,
            ),
        ),
        dealers: s.dealers.filter((d) => isAdmin || d.status === 'verified'),
        quotes: s.quotes.filter((q) =>
          s.dealers.some((d) => d.id === q.dealerId && d.status === 'verified'),
        ),
        notifications: s.notifications
          .filter((n) => n.userId === actor)
          .map(formatNotice),
        reports: s.reports.filter((n) => isAdmin || n.userId === actor),
        activities: s.activities.filter((n) => isAdmin || n.userId === actor),
        conversationMembers: s.conversationMembers.filter((c) =>
          conversationIds.has(c.conversationId),
        ),
        messages: s.messages.filter((m) =>
          conversationIds.has(m.conversationId),
        ),
        conversations: s.conversations.filter((c) => conversationIds.has(c.id)),
        savedOffers: s.saved
          .filter((m) => m.kind === 'offer' && m.userId === actor)
          .map((m) => m.targetId),
        savedGroups: s.saved
          .filter((m) => m.kind === 'group' && m.userId === actor)
          .map((m) => m.targetId),
        joinedGroups: s.groupMembers
          .filter((m) => m.userId === actor)
          .map((m) => m.groupId),
        joinedOffers: s.offerMembers
          .filter((m) => m.userId === actor)
          .map((m) => m.offerId),
        quoteInterests: s.interests
          .filter((m) => m.userId === actor)
          .map((m) => m.quoteId),
        blockedUsers: s.blocks
          .filter((m) => m.userId === actor)
          .map((m) => m.targetId),
        auditLogs: isAdmin ? s.auditLogs : [],
      })
      return
    }
    const { data, error: sessionError } = await client.auth.getSession()
    if (sessionError) throw sessionError
    const verified = data.session ? await client.auth.getUser() : null
    if (verified?.error) throw verified.error
    const id = verified?.data.user?.id
    const query = async (table: string, field?: string, value?: string) => {
      const compound: Record<string, string[]> = {
        user_roles: ['userId'],
        user_preferences: ['userId'],
        buying_group_members: ['groupId', 'userId'],
        offer_participants: ['offerId', 'userId'],
        saved_offers: ['userId', 'offerId'],
        saved_groups: ['userId', 'groupId'],
        quote_interests: ['userId', 'quoteId'],
        user_blocks: ['userId', 'targetId'],
        conversation_members: ['conversationId', 'userId'],
      }
      let builder = client.from(table).select('*')
      if (field && value) builder = builder.eq(field, value)
      for (const key of compound[table] || ['id']) builder = builder.order(key)
      const result: NonNullable<Awaited<typeof builder>['data']> = []
      const pageSize = 250
      while (true) {
        const { data: rows, error } = await builder.range(
          result.length,
          result.length + pageSize - 1,
        )
        if (error) throw error
        if (!rows?.length) return result
        result.push(...rows)
        if (rows.length < pageSize) return result
      }
    }
    const [offers, groups, dealers, quotes, history] = await Promise.all([
      id ? query('offers') : query('offers', 'status', 'Open'),
      query('buying_groups'),
      query('dealerships'),
      id ? query('dealer_quotes') : [],
      loadHistory(client, id),
    ])
    const ratings = loadRatings(client, [
      id,
      ...offers.map(o => o.ownerId),
      ...groups.map(g => g.ownerId),
      ...history.splits.flatMap(row => row.partners.map(partner => partner.id)),
    ])
    const shared = { ...empty, ...history, ready: true, offers, groups, dealers, quotes }
    if (!id) {
      const publicRatings = await ratings
      if (ticket === sessionVersion) publish({ ...shared, ...publicRatings })
      return
    }
    const [
      profiles,
      roles,
      prefs,
      groupMembers,
      offerMembers,
      notifications,
      reports,
      conversations,
      messages,
      acts,
      savedO,
      savedG,
      interests,
      blocks,
      cm,
    ] = await Promise.all([
      query('profiles'),
      query('user_roles', 'userId', id),
      query('user_preferences', 'userId', id),
      query('buying_group_members'),
      query('offer_participants'),
      query('notifications', 'userId', id),
      query('reports'),
      query('conversations'),
      query('messages'),
      query('activity_logs'),
      query('saved_offers'),
      query('saved_groups'),
      query('quote_interests'),
      query('user_blocks'),
      query('conversation_members'),
    ])
    const isAdmin =
      roles.some((r) => r.role === 'admin') &&
      profiles.some((p) => p.id === id && p.status === 'active')
    const auditLogs = isAdmin ? await query('admin_audit_logs') : []
    const summaries = await ratings
    const profile = profiles.find((p) => p.id === id)
    const pref = prefs[0] || {}
    const user =
      profile?.status === 'active'
        ? {
            ...profile,
            interests: pref.interests || [],
            preferences: pref.preferences || {},
            state: pref.state || '',
          }
        : null
    if (ticket === sessionVersion)
      publish({
        ...shared,
        ...summaries,
        user,
        profiles: profiles.map((p) => ({
          ...p,
          interests: p.id === id ? pref.interests || [] : [],
          preferences: {},
          state: '',
        })),
        isAdmin,
        groupMembers,
        offerMembers,
        notifications: (notifications as Notice[]).map(formatNotice),
        reports,
        conversations,
        messages,
        activities: acts,
        conversationMembers: cm,
        savedOffers: savedO.map((r) => r.offerId),
        savedGroups: savedG.map((r) => r.groupId),
        joinedGroups: groupMembers
          .filter((r) => r.userId === id)
          .map((r) => r.groupId),
        joinedOffers: offerMembers
          .filter((r) => r.userId === id)
          .map((r) => r.offerId),
        quoteInterests: interests.map((r) => r.quoteId),
        blockedUsers: blocks.map((r) => r.targetId),
        auditLogs,
      })
  } catch (e) {
    if (ticket === sessionVersion)
      publish({
        ...empty,
        ready: true,
        error:
          e instanceof Error
            ? e.message
            : 'Could not load the marketplace. Check your connection and database migrations.',
      })
  }
}
if (typeof window !== 'undefined') {
  void refresh()
  const storageChanged = (event: StorageEvent) => {
    if (event.key?.startsWith(STORE)) void refresh()
  }
  window.addEventListener('storage', storageChanged)
  import.meta.hot?.dispose(() =>
    window.removeEventListener('storage', storageChanged),
  )
  if (client) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const reload = () => {
      if (timer) return
      timer = setTimeout(() => {
        timer = undefined
        void refresh()
      }, 80)
    }
    let userId: string | undefined
    let connected = false
    let channel: ReturnType<typeof client.channel> | null = null
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user.id
      const changed = userId !== nextUser
      if (changed) {
        userId = nextUser
        sessionVersion++
        connected = false
        if (state.user && state.user.id !== nextUser) publish(empty)
      }
      // Supabase's auth callback holds its session lock.
      setTimeout(() => {
        if (nextUser !== userId) return
        if (changed) {
          if (channel) void client.removeChannel(channel)
          channel = null
          if (nextUser) {
            const nextChannel = client.channel('market-' + nextUser)
            channel = nextChannel
            nextChannel
              .on('postgres_changes', { event: '*', schema: 'public' }, reload)
              .subscribe((status) => {
                if (channel !== nextChannel) return
                connected = status === 'SUBSCRIBED'
                if (connected) reload()
              })
          }
        }
        if (event !== 'TOKEN_REFRESHED') reload()
      }, 0)
    })
    const catchUp = () => {
      if (document.visibilityState === 'visible' && navigator.onLine)
        reload()
    }
    document.addEventListener('visibilitychange', catchUp)
    window.addEventListener('online', catchUp)
    const fallback = window.setInterval(() => {
      if (userId && !connected) catchUp()
    }, 15000)
    import.meta.hot?.dispose(() => {
      userId = undefined
      subscription.unsubscribe()
      if (channel) void client.removeChannel(channel)
      clearTimeout(timer)
      clearInterval(fallback)
      window.removeEventListener('online', catchUp)
      document.removeEventListener('visibilitychange', catchUp)
    })
  }
}
