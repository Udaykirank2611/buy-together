import { useState, type ReactNode } from 'react'
import { MessageCircle } from 'lucide-react'
import { Link } from '@/bt/router'
import { useMarket } from '../data'
import type { Offer } from '../data/types'
import { Button } from '@/components/ui/button'
import { OfferQuantityDialog } from '../dashboard/OfferQuantityDialog'
import { remainingOfferPieces } from '../data/offerPieces'

export function OfferInterestLink({
  offer,
  className,
  fallback = null,
}: {
  offer: Offer
  className: string
  fallback?: ReactNode
}) {
  const { user, blockedUsers, joinedOffers } = useMarket()
  const [open, setOpen] = useState(false)
  if (
    !offer.ownerId ||
    user?.id === offer.ownerId ||
    blockedUsers.includes(offer.ownerId) || joinedOffers.includes(offer.id)
  )
    return <>{fallback}</>

  return (
    <>
      {user ? <Button className={className} disabled={remainingOfferPieces(offer) < 1 || offer.status !== 'Open' || Date.parse(offer.expiresAt) <= Date.now()} onClick={() => setOpen(true)} aria-haspopup="dialog">
        Interested <MessageCircle size={16} aria-hidden="true" />
      </Button> : <Link className={className} to="/login">Sign in to show interest</Link>}
      {open && <OfferQuantityDialog offer={offer} close={() => setOpen(false)} />}
    </>
  )
}
