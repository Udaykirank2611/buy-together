import { makeSeed } from './seed'
import { useSyncExternalStore } from 'react'
import { createClient } from '@supabase/supabase-js'
import type { Market } from './types'
import { demoCurrent, demoAdmin, storedDemo, STORE } from './demo'
const url = import.meta.env.VITE_SUPABASE_URL
const key =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const invalidConfiguration = Boolean(url) !== Boolean(key)
export const client =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          detectSessionInUrl: true,
          autoRefreshToken: true,
        },
      })
    : null
export const isDemo = !client && !invalidConfiguration
const empty: Market = {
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
  state = next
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
let version = 0
export async function refresh() {
  const ticket = ++version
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
        notifications: s.notifications.filter((n) => n.userId === actor),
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
    const id = data.session?.user.id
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
      let builder = client!.from(table).select('*')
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
    const [offers, groups, dealers, quotes] = await Promise.all(
      ['offers', 'buying_groups', 'dealerships', 'dealer_quotes'].map((t) =>
        query(t),
      ),
    )
    const shared = { ...empty, ready: true, offers, groups, dealers, quotes }
    if (!id) {
      if (ticket === version) publish(shared)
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
    if (ticket === version)
      publish({
        ...shared,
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
        notifications,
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
    if (ticket === version)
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
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(STORE)) void refresh()
  })
  if (client) {
    let timer: ReturnType<typeof setTimeout>
    const reload = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void refresh(), 80)
    }
    let channel: ReturnType<typeof client.channel> | null = null
    client.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        if (channel) {
          void client.removeChannel(channel)
          channel = null
        }
        if (session)
          channel = client
            .channel('market-' + session.user.id)
            .on('postgres_changes', { event: '*', schema: 'public' }, reload)
            .subscribe()
        reload()
      }, 0)
    })
  }
}
