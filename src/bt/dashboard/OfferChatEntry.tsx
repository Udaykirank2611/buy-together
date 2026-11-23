import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useParams } from '@/bt/router'
import { api, useMarket } from '../data'
import { Busy, Empty } from './ui'

export function OfferChatEntry() {
  const { id = '' } = useParams()
  const { offers, user, blockedUsers } = useMarket()
  const offer = offers.find((item) => item.id === id)
  const canOpen =
    !!user &&
    !!offer?.ownerId &&
    offer.ownerId !== user.id &&
    !blockedUsers.includes(offer.ownerId)
  const chat = useQuery({
    queryKey: ['offer-chat', user?.id, id],
    queryFn: () => api.openOfferChat(id),
    enabled: canOpen,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  if (canOpen && chat.data) {
    const search = new URLSearchParams({ conversation: chat.data, offer: id })
    return <Navigate replace to={'/dashboard/messages?' + search} />
  }
  if (canOpen && !chat.isError)
    return (
      <p className="bt-panel" role="status">
        <Busy busy>Opening your conversation…</Busy>
      </p>
    )

  return (
    <Empty
      title="Chat unavailable"
      action={
        <div className="bt-row bt-wrap">
          {canOpen && (
            <button className="bt-btn" onClick={() => void chat.refetch()}>
              Try again
            </button>
          )}
          <Link
            className="bt-btn"
            to={
              offer
                ? '/dashboard/offers/' + encodeURIComponent(id)
                : '/dashboard/offers'
            }
          >
            {offer ? 'Back to offer' : 'Browse offers'}
          </Link>
        </div>
      }
    >
      {offer && offer.ownerId === user?.id
        ? 'This is your offer. You can reply to interested shoppers in Messages.'
        : chat.error?.message ||
          'You can’t start a conversation about this offer.'}
    </Empty>
  )
}
