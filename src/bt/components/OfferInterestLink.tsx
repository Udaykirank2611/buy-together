import type { ReactNode } from 'react'
import { MessageCircle } from 'lucide-react'
import { Link } from '@/bt/router'
import { useMarket } from '../data'
import type { Offer } from '../data/types'

export function OfferInterestLink({
  offer,
  className,
  fallback = null,
}: {
  offer: Offer
  className: string
  fallback?: ReactNode
}) {
  const { user, blockedUsers } = useMarket()
  if (
    !offer.ownerId ||
    user?.id === offer.ownerId ||
    blockedUsers.includes(offer.ownerId)
  )
    return <>{fallback}</>

  return (
    <Link
      className={className}
      to={'/dashboard/offers/' + encodeURIComponent(offer.id) + '/chat'}
      title={'Chat privately about ' + offer.title}
    >
      Interested <MessageCircle size={16} aria-hidden="true" />
    </Link>
  )
}
