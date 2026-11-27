import { useState } from 'react'
import { useNavigate } from '@/bt/router'
import { Button } from '@/components/ui/button'
import { api, money } from '../data'
import { offerPiecePrice, remainingOfferPieces } from '../data/offerPieces'
import type { Offer } from '../data/types'
import { Busy, Dialog, Field, useTask } from './ui'

export function OfferQuantityDialog({ offer, close }: { offer: Offer; close: () => void }) {
  const [pieces, setPieces] = useState(1)
  const { busy, run } = useTask()
  const navigate = useNavigate()
  const remaining = remainingOfferPieces(offer)
  return (
    <Dialog title={offer.title} close={close}>
      <form onSubmit={async (event) => {
        event.preventDefault()
        if (await run(async () => {
          await api.joinOffer(offer.id, pieces)
          const conversation = await api.openConversation('offer', offer.id)
          navigate('/dashboard/messages?conversation=' + encodeURIComponent(conversation))
        }, 'Your interest has been recorded')) close()
      }}>
        <p>{money(offerPiecePrice(offer))} per piece · {remaining} pieces remaining</p>
        <Field label="How many pieces do you need?">
          <input autoFocus type="number" min={1} max={remaining} step={1} required value={pieces} onChange={(event) => setPieces(Number(event.target.value))} />
        </Field>
        <p><strong>Your share: {money(offerPiecePrice(offer) * pieces)}</strong></p>
        <Button className="bt-btn bt-primary" type="submit" disabled={busy || pieces < 1 || pieces > remaining || !Number.isInteger(pieces)}>
          <Busy busy={busy}>Confirm interest</Busy>
        </Button>
      </form>
    </Dialog>
  )
}