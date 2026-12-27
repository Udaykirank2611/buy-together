import type { SupabaseClient } from '@supabase/supabase-js'
import type { Conversation, Market, Message } from './types'

type Member = Market['conversationMembers'][number]
type Preview = Conversation & { messages: Message[] }
const columns = 'id,conversationId,senderId,body,attachment,createdAt'
export const historySize = 40
const previewSize = 3 // The overview displays the last three messages across all threads.

// Both cursor components are from persisted rows, never a search field. Preserve
// Postgres timestamp precision. Two messages can share the same microsecond.
export function beforeMessage(row: Pick<Message, 'id' | 'createdAt'>) {
  return 'createdAt.lt.' + row.createdAt + ',and(createdAt.eq.' + row.createdAt + ',id.lt.' + row.id + ')'
}

export async function historyPage(client: SupabaseClient, thread: string, blocked: string[], before?: Message) {
  let q = client.from('messages').select(columns).eq('conversationId', thread)
    .order('createdAt', { ascending: false }).order('id', { ascending: false })
  if (before) q = q.or(beforeMessage(before))
  if (blocked.length) q = q.not('senderId', 'in', '(' + blocked.join(',') + ')')
  const { data, error } = await q.limit(historySize + 1)
  if (error) throw error
  return { rows: data.slice(0, historySize), more: data.length > historySize }
}

// PostgREST applies a referenced-table limit per parent. This keeps inbox
// payloads bounded even when a conversation has years of messages.
export async function inboxPreviews(client: SupabaseClient, user: string, members: Member[], blocked: string[], threads?: string[]) {
  const conversations: Conversation[] = []
  const messages: Message[] = []
  const unreadByThread: Record<string, number> = {}
  const lastRead = new Map(members.filter(m => m.userId === user).map(m => [m.conversationId, m.lastRead]))
  const pending: { thread: string; readAt: string }[] = []
  const embedded = { referencedTable: 'messages', ascending: false }
  const size = 100
  for (;;) {
    let q = client.from('conversations')
      .select('id,kind,targetId,title,createdAt,offerId,messages(' + columns + ')')
      .order('id').order('createdAt', embedded).order('id', embedded)
      .limit(previewSize, embedded).limit(size)
    if (conversations.length) q = q.gt('id', conversations[conversations.length - 1].id)
    if (threads) q = q.in('id', threads)
    if (blocked.length) q = q.not('messages.senderId', 'in', '(' + blocked.join(',') + ')')
    const { data, error } = await q
    if (error) throw error
    for (const { messages: recent, ...thread } of data as unknown as Preview[]) {
      conversations.push(thread)
      if (!lastRead.has(thread.id) || thread.kind === 'room') continue
      messages.push(...recent)
      const readAt = lastRead.get(thread.id) || '1970-01-01T00:00:00Z'
      const cutoff = Date.parse(readAt) || 0
      if (recent.length === previewSize && Date.parse(recent[previewSize - 1].createdAt) > cutoff) {
        pending.push({ thread: thread.id, readAt })
      } else {
        unreadByThread[thread.id] = recent.filter(m => m.senderId !== user && Date.parse(m.createdAt) > cutoff).length
      }
    }
    if (data.length < size) break
  }
  // Only threads with older, potentially unread messages need a count.
  // Use HEAD, and never fan out to every conversation concurrently.
  for (let i = 0; i < pending.length; i += 4) {
    await Promise.all(pending.slice(i, i + 4).map(async ({ thread, readAt }) => {
      let q = client.from('messages').select('id', { count: 'exact', head: true })
        .eq('conversationId', thread).neq('senderId', user).gt('createdAt', readAt)
      if (blocked.length) q = q.not('senderId', 'in', '(' + blocked.join(',') + ')')
      const { count, error } = await q
      if (error) throw error
      unreadByThread[thread] = count ?? 0
    }))
  }
  return { conversations, messages, unreadByThread }
}

// Replace the entire affected slice. If access was revoked, the server returns
// zero rows and old messages, memberships and unread counts must disappear.
export function replacePreviews(state: Market, ids: string[], members: Member[], latest: Awaited<ReturnType<typeof inboxPreviews>>) {
  const affected = new Set(ids)
  const unreadByThread = { ...state.unreadByThread }
  for (const id of ids) delete unreadByThread[id]
  return {
    conversations: [...state.conversations.filter(c => !affected.has(c.id)), ...latest.conversations],
    messages: [...state.messages.filter(m => !affected.has(m.conversationId)), ...latest.messages],
    conversationMembers: [...state.conversationMembers.filter(m => !affected.has(m.conversationId)), ...members],
    unreadByThread: { ...unreadByThread, ...latest.unreadByThread },
  }
}
