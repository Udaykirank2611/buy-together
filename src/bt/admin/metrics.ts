import { client, snapshot } from '../data/core'
import { demoActor, demoAdmin, storedDemo } from '../data/demo'

type MatchMetrics = { today: number; delivered: number; joined: number }
export async function readMatchMetrics(): Promise<MatchMetrics> {
  if (!snapshot().isAdmin) throw new Error('Administrator access required.')
  if (client) {
    const { data, error } = await client.rpc('admin_match_metrics')
    if (error || !data) throw new Error('Match analytics are unavailable.')
    return data as MatchMetrics
  }
  const store = storedDemo()
  if (!demoAdmin(demoActor(store)))
    throw new Error('Administrator access required.')
  const matches = store.notifications.filter(
    (n) => n.title === 'New compatible offer' || n.title === 'New group match',
  )
  const joined = new Set([
    ...store.groupMembers.map(
      (m) => m.userId + '/dashboard/groups/' + m.groupId,
    ),
    ...store.offerMembers.map(
      (m) => m.userId + '/dashboard/offers/' + m.offerId,
    ),
  ])
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }),
    today = format.format(new Date())
  return {
    today: matches.filter((n) => format.format(new Date(n.createdAt)) === today)
      .length,
    delivered: matches.length,
    joined: matches.filter((n) => joined.has(n.userId + n.link)).length,
  }
}
