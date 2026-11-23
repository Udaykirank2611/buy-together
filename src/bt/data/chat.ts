// The existing message schema stores text and a separate attachment. Keep the
// offer reference readable by older clients and distinguish it from pasted URLs.
const referenceStart = '\u2063Offer: /dashboard/offers/'
const offerReference =
  /(?:^|\n\n)\u2063Offer: \/dashboard\/offers\/([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i
const literalSuffix = '\u2063Plain text'

export function parseOfferMessage(body: string): {
  body: string
  offerId?: string
} {
  if (body.endsWith(literalSuffix))
    return { body: body.slice(0, -literalSuffix.length) }
  const match = offerReference.exec(body)
  return match
    ? { body: body.slice(0, match.index), offerId: match[1] }
    : { body }
}

export function messageCharacterLimit(offerId?: string) {
  return offerId ? 5000 - 2 - referenceStart.length - offerId.length : 5000
}

export function formatOfferMessage(body: string, offerId?: string) {
  const text = body.trim()
  if (offerId) return (text ? text + '\n\n' : '') + referenceStart + offerId
  // Preserve even a literal copy of our marker if a shopper pastes one.
  return offerReference.test(text) || text.endsWith(literalSuffix)
    ? text + literalSuffix
    : text
}

export function messageNoticeBody(body: string) {
  // Notification previews are truncated to 120 characters by the backend.
  // Remove the reference even if only its opening delimiter fits.
  const marker = /(?:^|\n\n)\u2063/.exec(body)
  return (marker ? body.slice(0, marker.index) : body) || 'New attachment'
}
