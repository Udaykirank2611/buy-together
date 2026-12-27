import { useEffect, useRef, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { client } from '../data/store'
import type { Group, Offer } from '../data/types'
import { pageSize, readCards } from '../data/webCatalog'

type Card = { item: Offer | Group; km: number | undefined }

// Observe the existing last row. No extra controls or layout changes. Searching,
// sorting and the exact count still use the complete discovery projection.
export function useCardPages(cards: Card[], key: string, userId?: string) {
  const grid = useRef<HTMLDivElement>(null)
  const [window, setWindow] = useState({ key, size: pageSize })
  const size = typeof IntersectionObserver === 'undefined' ? cards.length :
    window.key === key ? window.size : pageSize
  const visible = cards.slice(0, size)
  const requests = []
  for (let i = 0; i < visible.length; i += pageSize) {
    const missing = visible.slice(i, i + pageSize).filter(row => row.item.image === undefined)
    if (!missing.length) continue
    const table = 'expiresAt' in missing[0].item ? 'offers' : 'buying_groups'
    const ids = missing.map(row => row.item.id)
    requests.push({
      queryKey: ['listing-cards', userId, table, missing.map(row => [row.item.id, row.item.updatedAt])],
      queryFn: ({ signal }: { signal: AbortSignal }) => readCards(client, table, ids, signal),
      retry: 1,
      gcTime: 0,
      staleTime: 30_000,
    })
  }
  const pages = useQueries({ queries: requests })
  const loaded = new Map<string, Offer | Group>()
  for (const page of pages) page.data?.forEach((row, id) => loaded.set(id, row))
  const rows = visible.flatMap(({ item, km }) => {
    const current = item.image === undefined ? loaded.get(item.id) : item
    return current ? [{ item: current, km }] : []
  })
  const pending = pages.some(page => page.isPending)
  const failed = pages.some(page => page.isError)
  const hasMore = cards.length > size
  useEffect(() => {
    if (!hasMore || pending || failed || typeof IntersectionObserver === 'undefined') return
    const last = grid.current?.lastElementChild
    const next = () => setWindow({ key, size: size + pageSize })
    if (!last) {
      next()
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) next()
    }, { rootMargin: '500px' })
    observer.observe(last)
    return () => observer.disconnect()
  }, [hasMore, key, size, pending, failed, rows.length])
  return { grid, rows, failed, retry: () => pages.forEach(page => { if (page.isError) void page.refetch() }) }
}
