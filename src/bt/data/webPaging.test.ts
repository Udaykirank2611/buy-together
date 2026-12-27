import { describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { catalogRows, readCards } from './webCatalog'
import { historyPage, inboxPreviews, replacePreviews } from './webInbox'
import type { Market, Message } from './types'

const stamp = '2026-12-01T03:14:30.000123+00:00'
const row = (index: number) => ({ id: String(index).padStart(5, '0'), createdAt: stamp })
const testClient = (read: (url: URL, method?: string) => unknown) => createClient(
  'https://test.invalid', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, options) => {
      const rows = read(new URL(String(input)), options?.method)
      return options?.method === 'HEAD'
        ? new Response(null, { headers: { 'Content-Range': '*/' + rows } })
        : Response.json(rows)
    } },
  },
)

describe('server pagination under the active Supabase session', () => {
  it('keeps a 453-row catalog discoverable across tied timestamps and projects later rows', async () => {
    const pages: URLSearchParams[] = []
    const dataset = Array.from({ length: 453 }, (_, i) => row(i))
    const client = testClient(({ searchParams: p }) => {
      pages.push(p)
      const after = p.get('or')?.match(/id\.gt\.(\d+)/)?.[1]
      const start = after ? Number(after) + 1 : 0
      return dataset.slice(start, start + Number(p.get('limit')))
    })
    expect(await catalogRows(client, 'offers', true, true)).toEqual(dataset)
    expect(pages).toHaveLength(4)
    expect(pages[0].get('limit')).toBe('41')
    expect(pages[1].get('or')).toContain('createdAt.eq.' + stamp + ',id.gt.00039')
    for (const page of pages) {
      expect(page.get('order')).toBe('createdAt.desc,id.asc')
      expect(page.get('status')).toBe('eq.Open')
      expect(page.has('offset')).toBe(false)
    }
    expect(pages[1].get('select')).not.toContain('image')
    expect(pages[1].get('select')).toContain('claimedPieces')
  })
  it('hydrates specific cards under RLS and refuses an oversized page', async () => {
    const client = testClient(({ searchParams }) => {
      expect(searchParams.get('id')).toBe('in.(a,b)')
      return [{ id: 'b', image: 'cover' }]
    })
    const request = new AbortController()
    const cards = await readCards(client, 'buying_groups', ['a','b'], request.signal)
    expect(cards.has('a')).toBe(false)
    expect(cards.get('b')?.image).toBe('cover')
    await expect(readCards(client, 'offers', Array(41).fill('x'), request.signal)).rejects.toThrow()
  })
  it('counts unread messages beyond a bounded preview without downloading message history', async () => {
    const calls: [URL, string | undefined][] = []
    const client = testClient((url, method) => {
      calls.push([url, method])
      return method === 'HEAD' ? 71 : [{ id: 'thread', kind: 'offer', messages: [row(3), row(2), row(1)] }]
    })
    const inbox = await inboxPreviews(client, 'me', [
      { conversationId: 'thread', userId: 'me', lastRead: '2026-10-01T00:00:00Z' },
    ], ['blocked'], ['thread'])
    expect(inbox.messages).toHaveLength(3)
    expect(inbox.unreadByThread.thread).toBe(71)
    expect(calls).toHaveLength(2)
    expect(calls[0][0].searchParams.get('messages.limit')).toBe('3')
    expect(calls[0][0].searchParams.get('id')).toBe('in.(thread)')
    expect(calls[0][0].searchParams.get('messages.senderId')).toBe('not.in.(blocked)')
    expect(calls[1][1]).toBe('HEAD')
    expect(calls[1][0].searchParams.get('senderId')).toBe('neq.me')
    expect(calls[1][0].searchParams.getAll('senderId')).toContain('not.in.(blocked)')
  })
  it('reads only older messages and preserves microseconds and the tie breaker', async () => {
    let requested: URLSearchParams | undefined
    const client = testClient(({ searchParams }) => {
      requested = searchParams
      return Array.from({ length: 41 }, (_, i) => row(41 - i))
    })
    const page = await historyPage(client, 'thread', ['blocked'], row(42) as Message)
    expect(requested!.get('or')).toContain('createdAt.eq.' + stamp + ',id.lt.00042')
    expect(requested!.get('conversationId')).toBe('eq.thread')
    expect(requested!.get('senderId')).toBe('not.in.(blocked)')
    expect(page.more).toBe(true)
    expect(page.rows).toHaveLength(40)
  })
  it('purges all cached rows and badges for a revoked thread', () => {
    const state = {
      conversations: [{ id: 'a' }, { id: 'b' }], unreadByThread: { a: 10, b: 2 },
      messages: [{ conversationId: 'a' }], conversationMembers: [{ conversationId: 'a' }],
    } as unknown as Market
    expect(replacePreviews(state, ['a'], [], { conversations: [], messages: [], unreadByThread: {} }))
      .toEqual({ conversations: [{ id: 'b' }], messages: [], conversationMembers: [], unreadByThread: { b: 2 } })
  })
})
