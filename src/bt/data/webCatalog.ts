import type { SupabaseClient } from '@supabase/supabase-js'
import type { Offer, Group } from './types'

type Tables = { offers: Offer; buying_groups: Group }
type Cursor = { id: string; createdAt: string }
export const pageSize = 40
const filters = 'id,ownerId,title,brand,category,city,area,description,lat,lng,capacity,joined,status,createdAt,updatedAt'
const fields = {
  offers: filters + ',store,offerType,originalPrice,totalPrice,quantity,claimedPieces,expiresAt',
  buying_groups: filters + ',variant,budget,targetDiscount,windowDays',
}

export function browsing() {
  return typeof window !== 'undefined' && /^\/dashboard\/(offers|groups)\/?$/.test(window.location.pathname)
}

export function afterListing({ id, createdAt }: Cursor) {
  return 'createdAt.lt.' + createdAt + ',and(createdAt.eq.' + createdAt + ',id.gt.' + id + ')'
}

export async function catalogPage<T extends keyof Tables>(
  client: SupabaseClient, table: T, guest: boolean, size: number, after?: Cursor, compact = false,
) {
  let query = client.from(table).select(compact ? fields[table] : '*')
    .order('createdAt', { ascending: false }).order('id', { ascending: true })
  if (guest && table === 'offers') query = query.eq('status', 'Open')
  if (after) query = query.or(afterListing(after))
  const { data, error } = await query.limit(size + 1)
  if (error) throw error
  const rows = data.slice(0, size) as unknown as Tables[T][]
  const next = data.length > size ? rows[rows.length - 1] : undefined
  if (next && next.id === after?.id) throw new Error('Listing page did not advance')
  return { rows, next }
}

// Analytics, location maps and global matching must consider all eligible rows.
export async function catalogRows<T extends keyof Tables>(client: SupabaseClient, table: T, guest: boolean, browse = false) {
  const result: Tables[T][] = []
  let cursor: Cursor | undefined
  do {
    // First page includes the full cards. Further pages on discovery only
    // carry fields used by filters, totals and sort, never photo galleries.
    const compact = browse && !!cursor
    const page = await catalogPage(client, table, guest, browse && !cursor ? pageSize : 200, cursor, compact)
    result.push(...page.rows)
    cursor = page.next
  } while (cursor)
  return result
}

export async function readCards(client: SupabaseClient, table: keyof Tables, ids: string[], signal: AbortSignal) {
  if (ids.length > pageSize) throw new Error('Listing page exceeds the permitted size')
  const { data, error } = await client.from(table).select('*').in('id', ids).abortSignal(signal)
  if (error) throw error
  return new Map((data as (Offer | Group)[]).map(row => [row.id, row]))
}
