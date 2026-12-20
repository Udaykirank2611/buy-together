import { useState, type ReactNode } from 'react'
import { MessageCircle } from 'lucide-react'
import { Link } from '@/bt/router'
import { availability, useMarket } from '../data'
import type { Offer } from '../data/types'
import { Button } from '@/components/ui/button'
import { OfferQuantityDialog } from '../dashboard/OfferQuantityDialog'

export function OfferInterestLink({
  offer,
  className,
  browseAsGuest = false,
  fallback = null,
}: {
  offer: Offer
  className: string
  browseAsGuest?: boolean
  fallback?: ReactNode
}) {
  const { user, blockedUsers, joinedOffers } = useMarket()
  const [open, setOpen] = useState(false)
  if (
    (browseAsGuest && !user) ||
    !offer.ownerId ||
    user?.id === offer.ownerId ||
    blockedUsers.includes(offer.ownerId) || joinedOffers.includes(offer.id)
  )
    return <>{fallback}</>

  return (
    <>
      {user ? <Button className={className} disabled={!availability(offer)} onClick={() => setOpen(true)} aria-haspopup="dialog">
        Interested <MessageCircle size={16} aria-hidden="true" />
      </Button> : <Link className={className} to={'/login?next=' + encodeURIComponent('/dashboard/offers/' + offer.id)}>Sign in to show interest</Link>}
      {open && <OfferQuantityDialog offer={offer} close={() => setOpen(false)} />}
    </>
  )
}
