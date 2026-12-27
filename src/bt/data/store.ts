import { makeSeed } from './seed'
import { emptySplits, loadHistory, loadRatings } from '../../../expo/market/splitData'
import { demoSplitData } from './splitDemo'
import { useEffect, useSyncExternalStore } from 'react'
import type { Market, Notice } from './types'
import { messageNoticeBody } from './chat'
import { inboxPreviews, replacePreviews } from './webInbox'
import { browsing, catalogRows, pageSize } from './webCatalog'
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
let roomThreads: Market['conversations'] = []
const listeners = new Set<() => void>()
const publish = (next: Market) => {
  roomThreads = next.conversations.filter(row => row.kind === 'room')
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
export function useMarket() {
  const current = useSyncExternalStore(subscribe, snapshot, getServerMarket)
  const expand = current.compactCatalog && !browsing()
  useEffect(() => {
    if (expand) void refresh()
  }, [expand])
  // A direct detail, edit, analytics or chat screen requires complete rows.
  return expand ? { ...current, ready: false } : current
}
let sessionVersion = 0
let lastRefresh = Promise.resolve()
let pendingRefresh: Promise<void> | undefined
type Scope = 'all' | 'inbox' | string[]
function combineScope(first: Scope, next: Scope): Scope {
  if (first === 'all' || next === 'all') return 'all'
  if (first === 'inbox' || next === 'inbox') return 'inbox'
  const ids = [...new Set([...first, ...next])]
  return ids.length > 40 ? 'inbox' : ids
}
let needed: Scope = []
export function refresh(scope: Scope = 'all') {
  needed = combineScope(needed, scope)
  // Coalesce overlapping requests. A mutation waits for a read that starts
  // after it commits, even when a realtime event is refreshing the inbox.
  if (!pendingRefresh) {
    pendingRefresh = lastRefresh.then(() => {
      pendingRefresh = undefined
      const scope = needed
      needed = []
      return loadMarket(scope)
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

async function loadMarket(scope: Scope) {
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
    const query = async (table: string, field?: string, value?: string | string[]) => {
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
      if (field && value) builder = Array.isArray(value) ? builder.in(field, value) : builder.eq(field, value)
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
    const viewer = data.session?.user.id
    if (scope !== 'all' && viewer && state.user?.id === viewer) {
      if (Array.isArray(scope) && !scope.length) {
        const notices = await query('notifications', 'userId', viewer)
        if (ticket === sessionVersion && state.user?.id === viewer)
          publish({ ...state, conversations: [...state.conversations, ...roomThreads],
            notifications: (notices as Notice[]).map(formatNotice) })
        return
      }
      const threads = Array.isArray(scope) && scope.length && scope.every(id => state.conversations.some(c => c.id === id))
        ? scope : undefined
      const [members, notices] = await Promise.all([
        query('conversation_members', 'conversationId', threads),
        query('notifications', 'userId', viewer),
      ])
      const inbox = await inboxPreviews(client, viewer, members, state.blockedUsers, threads)
      if (ticket !== sessionVersion || state.user?.id !== viewer) return
      const known = new Set(state.profiles.map(p => p.id))
      // A newly connected member may also have a new listing or profile.
      // Fall through once for those joins instead of losing their name.
      if (members.every(row => known.has(row.userId))) {
        const updates = threads ? replacePreviews(state, threads, members, inbox) : { ...inbox, conversationMembers: members }
        publish({ ...state, ...updates,
          conversations: threads ? [...updates.conversations, ...roomThreads] : updates.conversations,
          notifications: (notices as Notice[]).map(formatNotice) })
        return
      }
    }
    const verified = data.session ? await client.auth.getUser() : null
    if (verified?.error) throw verified.error
    const id = verified?.data.user?.id
    const browse = browsing()
    const [offers, groups, dealers, quotes, history] = await Promise.all([
      catalogRows(client, 'offers', !id, browse),
      catalogRows(client, 'buying_groups', !id, browse),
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
    const compactCatalog = browse && (offers.length > pageSize || groups.length > pageSize)
    const shared = { ...empty, ...history, ready: true, offers, groups, dealers, quotes, compactCatalog }
    if (!id) {
      const publicRatings = await ratings
      if (ticket === sessionVersion) publish({ ...shared, ...publicRatings })
      return
    }
    const [
      roles,
      prefs,
      groupMembers,
      offerMembers,
      notifications,
      reports,
      acts,
      savedO,
      savedG,
      interests,
      blocks,
      cm,
    ] = await Promise.all([
      query('user_roles', 'userId', id),
      query('user_preferences', 'userId', id),
      query('buying_group_members'),
      query('offer_participants'),
      query('notifications', 'userId', id),
      query('reports'),
      query('activity_logs', 'userId', id),
      query('saved_offers', 'userId', id),
      query('saved_groups', 'userId', id),
      query('quote_interests', 'userId', id),
      query('user_blocks', 'userId', id),
      query('conversation_members'),
    ])
    const adminRole = roles.some((r) => r.role === 'admin')
    const visibleProfiles = async () => {
      if (adminRole) return query('profiles')
      // Keep directory data in the admin workspace. A shopper only needs
      // profiles referenced by their offers, groups, conversations or blocks.
      const ids = [...new Set([
        id, ...offers.map(row => row.ownerId), ...groups.map(row => row.ownerId),
        ...cm.map(row => row.userId), ...blocks.map(row => row.targetId),
        ...groupMembers.map(row => row.userId), ...offerMembers.map(row => row.userId),
        ...history.splits.flatMap(row => row.partners.map(p => p.id)),
      ].filter(Boolean))]
      const result: Awaited<ReturnType<typeof query>> = []
      for (let i = 0; i < ids.length; i += 80)
        result.push(...await query('profiles', 'id', ids.slice(i, i + 80)))
      return result
    }
    const [profiles, active] = await Promise.all([
      visibleProfiles(),
      adminRole ? null : client.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    ])
    const isAdmin = adminRole && profiles.some((p) => p.id === id && p.status === 'active')
    const [auditLogs, inbox] = await Promise.all([
      isAdmin ? query('admin_audit_logs') : [],
      inboxPreviews(client, id, cm, blocks.map(b => b.targetId)),
    ])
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
        activeProfileCount: active?.count ?? undefined,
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
        ...inbox,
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
    // Transient network loss in the chat channel should not unmount an
    // active editor. The reconnect or foreground catch-up will retry.
    if (scope !== 'all' && state.user && ticket === sessionVersion) return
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
    let pendingScope: Scope = []
    const reload = (scope: Scope = 'all') => {
      pendingScope = combineScope(pendingScope, scope)
      if (timer) return
      timer = setTimeout(() => {
        timer = undefined
        void refresh(pendingScope)
        pendingScope = []
      }, 180)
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
            for (const table of ['offers', 'buying_groups', 'dealer_quotes']) {
              nextChannel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
                if (channel === nextChannel) reload()
              })
            }
            for (const table of ['messages', 'conversation_members', 'notifications']) {
              nextChannel.on('postgres_changes', {
                event: '*', schema: 'public', table,
                ...(table === 'notifications' ? { filter: 'userId=eq.' + nextUser } : {}),
              }, (event) => {
                if (channel !== nextChannel) return
                const row = event.eventType === 'DELETE' ? event.old : event.new
                const id = row.conversationId
                if (typeof id === 'string') reload([id])
                else reload(table === 'notifications' ? [] : 'inbox')
              })
            }
            nextChannel.subscribe((status) => {
              if (channel !== nextChannel) return
              connected = status === 'SUBSCRIBED'
              if (connected) reload()
            })
          }
        }
        if (changed || (event !== 'TOKEN_REFRESHED' && event !== 'INITIAL_SESSION')) reload()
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
