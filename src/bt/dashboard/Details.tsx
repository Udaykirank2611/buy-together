import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  Flag,
  MapPin,
  MessageSquare,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from '@/bt/router'
import { api, calculateSavings, money, quoteExpiry, useMarket } from '../data'
import { groupQuestions, isVehicleCategory } from '../data/groupCategories'
import type { Group, Kind, Quote } from '../data/types'
import { OfferInterestLink } from '../components/OfferInterestLink'
import { MemberRating } from '../components/MemberRating'
import { SplitAction } from './SplitRating'
import { splitStatus } from '../../../expo/market/splitDisplay'
import { DeleteSplit } from './DeleteSplit'
import { EditSplit } from './EditSplit'
import { VehicleInterestDialog } from './VehicleInterestDialog'
import { offerPiecePrice, remainingOfferPieces } from '../data/offerPieces'
import { offerReviewLabel } from '../data/offerReview'
import { Button } from '@/components/ui/button'
import { available, collection, detailLink, ProductImage } from './Marketplace'
import {
  askShare,
  Busy,
  Dialog,
  Empty,
  Field,
  Initials,
  niceDate,
  useNotice,
  useTask,
} from './ui'

export function ReportDialog({
  kind,
  id,
  close,
}: {
  kind: string
  id: string
  close: () => void
}) {
  const [reason, setReason] = useState(''),
    { busy, run } = useTask()
  return (
    <Dialog title="Report a concern" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            await run(
              () => api.report(kind, id, reason.trim()),
              'Report sent for review',
            )
          )
            close()
        }}
      >
        <p className="bt-sub">
          Describe the issue so the moderation team can review it. Keep contact
          and payment information private.
        </p>
        <Field label="Reason for reporting">
          <textarea
            autoFocus
            required
            minLength={5}
            maxLength={1000}
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <button
          disabled={busy || reason.trim().length < 5}
          className="bt-btn bt-primary"
        >
          <Busy busy={busy}>Send report</Busy>
        </button>
      </form>
    </Dialog>
  )
}
const quoteRows: [keyof Quote, string][] = [
  ['product', 'Product / variant'],
  ['location', 'Dealer location'],
  ['basePrice', 'Base price'],
  ['discount', 'Dealer discount'],
  ['charges', 'Additional charges'],
  ['taxes', 'Taxes'],
  ['insurance', 'Insurance allowance'],
  ['finalAmount', 'Final quoted amount'],
  ['minimumBuyers', 'Minimum buyers'],
  ['validUntil', 'Valid until'],
  ['terms', 'Terms'],
]
export function QuoteTable({ group }: { group: Group }) {
  const m = useMarket(),
    { run, busy } = useTask()
  const quotes = m.quotes.filter((q) => q.groupId === group.id)
  const canRequest =
    (m.isAdmin || m.user?.id === group.ownerId) &&
    group.joined >= group.capacity &&
    group.status === 'Ready for Quotations'
  return (
    <>
      <div className="bt-section-title">
        <div>
          <h2>Compare dealer quotes</h2>
          <p>
            Review the full cost, terms and expiry before contacting a seller.
          </p>
        </div>
        {canRequest && (
          <button
            className="bt-btn bt-primary"
            disabled={busy}
            onClick={() =>
              void run(
                () => api.requestQuotes(group.id),
                'Quotation request submitted',
              )
            }
          >
            Request quotations
          </button>
        )}
      </div>
      {quotes.length ? (
        <div className="bt-table-scroll">
          <table className="bt-compare">
            <caption>
              {m.mode === 'demo'
                ? 'Fictional dealer quotations in this demo'
                : 'Quotations submitted for this group'}
            </caption>
            <thead>
              <tr>
                <th>Quote details</th>
                {quotes.map((q) => (
                  <th key={q.id}>{q.dealerName}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {quoteRows.map(([key, label]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  {quotes.map((q) => (
                    <td key={q.id}>
                      {[
                        'basePrice',
                        'discount',
                        'charges',
                        'taxes',
                        'insurance',
                        'finalAmount',
                      ].includes(key)
                        ? money(Number(q[key]))
                        : key === 'validUntil'
                          ? niceDate(q.validUntil)
                          : String(q[key])}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row">Interest</th>
                {quotes.map((q) => (
                  <td key={q.id}>
                    <button
                      className="bt-btn bt-small"
                      disabled={
                        busy ||
                        m.quoteInterests.includes(q.id) ||
                        !m.joinedGroups.includes(group.id) ||
                        quoteExpiry(q.validUntil) < Date.now()
                      }
                      onClick={() =>
                        void run(
                          () => api.interest(q.id),
                          'Your interest has been recorded',
                        )
                      }
                    >
                      {m.quoteInterests.includes(q.id)
                        ? 'Interest recorded'
                        : !m.joinedGroups.includes(group.id)
                          ? 'Members only'
                          : 'Express interest'}
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No dealer quotations yet">
          The organizer can request quotes once the group reaches its target
          size. Buyers can compare individual terms here.
        </Empty>
      )}
    </>
  )
}
export function Details({ kind }: { kind: Kind }) {
  const m = useMarket(),
    { id = '' } = useParams(),
    navigate = useNavigate(),
    notify = useNotice(),
    { run, busy } = useTask()
  const [params, setParams] = useSearchParams(),
    tab = (m.user && params.get('tab')) || 'Overview'
  const [report, setReport] = useState(false),
    [removeBuyer, setRemoveBuyer] = useState(''),
    [leave, setLeave] = useState(false)
  const item = (kind === 'offer' ? m.offers : m.groups).find((x) => x.id === id)
  const split = kind === 'offer' ? m.splits.find((s) => s.id === id) : undefined
  // Former participants may only have access to their own history entry.
  if (!item && m.user && split?.left) {
    return (
      <section className="bt-panel">
        <span className="bt-former-member">Left</span>
        <h1>{split.title}</h1>
        <p className="bt-muted">{[split.store, split.city].filter(Boolean).join(' · ')}</p>
        <div className="bt-row bt-wrap">
          <SplitAction split={split} />
          <Link className="bt-text" to="/dashboard/my-offers?tab=joined">View joined history</Link>
        </div>
      </section>
    )
  }
  // Keep private management and existing conversations accessible to participants,
  // including an existing direct chat whose offer filled before the buyer joined.
  const inConversation = kind === 'offer' && m.conversations.some(c => c.offerId === id)
  if (!item || ('expiresAt' in item && !available(item) &&
    !(m.user && (item.ownerId === m.user.id || m.joinedOffers.includes(id) || split?.left || m.isAdmin || inConversation))))
    return (
      <Empty
        title="Listing unavailable"
        action={
          <Link className="bt-btn" to={'/dashboard/' + collection(kind)}>
            Return to listings
          </Link>
        }
      >
        This listing may be full, expired or no longer available.
      </Empty>
    )
  const isOffer = 'totalPrice' in item,
    signIn = '/login?next=' + encodeURIComponent(detailLink(kind, id)),
    joined = (isOffer ? m.joinedOffers : m.joinedGroups).includes(id),
    saved = (isOffer ? m.savedOffers : m.savedGroups).includes(id)
  const vehicle = !isOffer && isVehicleCategory(item.category) ? item : null
  function setInterestOpen(open: boolean) {
    setParams((current) => {
      if (open) current.set('interest', '1')
      else current.delete('interest')
      return current
    }, { replace: true })
  }
  const mine = m.user?.id === item.ownerId,
    owner = m.profiles.find((p) => p.id === item.ownerId)
  const members = isOffer
    ? m.offerMembers.filter((x) => x.offerId === id).map((x) => x.userId)
    : m.groupMembers.filter((x) => x.groupId === id).map((x) => x.userId)
  const saves = isOffer
    ? calculateSavings(
        item.originalPrice,
        item.quantity,
        item.totalPrice,
        item.capacity,
      )
    : null
  const facts: [string, string][] = isOffer
    ? [
        ...(offerReviewLabel(item) ? [['Image review', offerReviewLabel(item)] as [string, string]] : []),
        ...(item.reviewReason ? [['Rejection reason', item.reviewReason] as [string, string]] : []),
        ['Store', item.store],
        ['Offer type', item.offerType],
        ['Original unit price', money(item.originalPrice)],
        ['Price per piece after split', money(offerPiecePrice(item))],
        ['Bundle quantity', String(item.quantity)],
        ['Cost per unit', money(saves!.unitPrice)],
        ['Pieces remaining', String(remainingOfferPieces(item))],
        ['Your requested pieces', joined ? String(m.offerMembers.find((x) => x.offerId === id && x.userId === m.user?.id)?.pieces ?? item.quantity / item.capacity) : ''],
        ['Offer expiry', niceDate(item.expiresAt)],
        ['Meeting area', item.meetingArea || item.area || item.city],
      ]
    : [
        ['Brand', item.brand],
        [groupQuestions(item.category).variantLabel, item.variant],
        ['Fuel / power', isVehicleCategory(item.category) ? item.fuel : ''],
        ['Transmission', item.category === 'Cars' ? item.transmission : ''],
        [groupQuestions(item.category).specLabel, item.spec],
        ['Condition', isVehicleCategory(item.category) || item.condition !== 'New' ? item.condition : ''],
        ['Preferred colour', item.color],
        ['Budget per buyer', money(item.budget)],
        ['Target discount', money(item.targetDiscount)],
        ['Purchase window', item.windowDays + ' days'],
        ['Search radius', item.radius + ' km'],
        ['Preferences', item.flexible ? 'Flexible' : 'Strict'],
      ]
  const tabs = isOffer
    ? ['Overview', 'Members', 'Discussion', 'Updates']
    : ['Overview', 'Members', 'Discussion', 'Dealer Quotes', 'Updates']
  const chat = async (
    targetKind: 'group' | 'offer' | 'direct',
    target: string,
  ) => {
    const conversation = await api.openConversation(targetKind, target)
    navigate(
      '/dashboard/messages?conversation=' + encodeURIComponent(conversation),
    )
  }
  const quotes = m.quotes
    .filter((q) => q.groupId === id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return (
    <>
      <Link className="bt-back" to={'/dashboard/' + collection(kind)}>
        <ArrowLeft size={16} /> Back to{' '}
        {isOffer ? 'split offers' : 'buying groups'}
      </Link>
      <div className="bt-detail-head">
        <div>
          <span className="bt-kicker">
            {item.category} / {isOffer ? 'Split offer' : 'Buying group'}
          </span>
          <h1>{item.title}</h1>
          <div className="bt-row bt-wrap bt-muted">
            <span className="bt-pill">{split ? splitStatus(split) : item.status}</span>
            <MapPin size={15} />
            {[item.area, item.city].filter(Boolean).join(', ')}
            <MemberRating userId={item.ownerId} poster />
            {m.mode === 'demo' && (
              <span className="bt-demo-label">Demo marketplace</span>
            )}
          </div>
        </div>
        <div className="bt-row">
          <button
            className={'bt-btn ' + (saved ? 'bt-tint' : '')}
            onClick={() => {
              if (!m.user) return navigate(signIn)
              void run(
                () => api.toggleSave(kind, id),
                saved ? 'Removed from saved' : 'Saved to your collection',
              )
            }}
            disabled={busy}
          >
            <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
            {saved ? 'Saved' : 'Save'}
          </button>
          <button
            className="bt-btn"
            onClick={() =>
              void run(async () => {
                const text = await askShare(item.title)
                if (text) notify(text)
              })
            }
          >
            <Share2 size={16} />
            Share
          </button>
        </div>
      </div>
      <div className="bt-detail-top">
        <ProductImage listing={item} className="bt-cover" gallery />
        <aside className="bt-panel bt-join-panel">
          <span className="bt-kicker">
            {isOffer
              ? 'Price per piece after split'
              : 'Target discount per buyer'}
          </span>
          <strong className="bt-big-number">
            {money(
              isOffer ? offerPiecePrice(item) : item.targetDiscount,
            )}
          </strong>
          <p>
            {isOffer
              ? `Save ${money(item.originalPrice - offerPiecePrice(item))} on each piece.`
              : 'A negotiation target set by this group. Final terms depend on the dealer quotation.'}
          </p>
          <div className="bt-section-title">
            <strong>
              <Users size={16} /> {isOffer ? `${item.quantity - remainingOfferPieces(item)} of ${item.quantity} pieces reserved` : `${item.joined} of ${item.capacity} buyers`}
            </strong>
            <span>{Math.round((isOffer ? (item.quantity - remainingOfferPieces(item)) / item.quantity : item.joined / item.capacity) * 100)}%</span>
          </div>
          <div className="bt-meter">
            <span
              style={{
                width: Math.min(100, (isOffer ? (item.quantity - remainingOfferPieces(item)) / item.quantity : item.joined / item.capacity) * 100) + '%',
              }}
            />
          </div>
          {split && <SplitAction split={split} />}
          {isOffer && mine && <EditSplit offer={item} />}
          {mine && isOffer && !item.completedAt && (
            <DeleteSplit id={item.id} title={item.title} onDeleted={() => navigate('/dashboard/my-offers')} />
          )}
          {isOffer && (
            <OfferInterestLink
              offer={item}
              className="bt-btn bt-primary"
              fallback={
                mine && (
                  <Link to="/dashboard/messages" className="bt-btn">
                    <MessageSquare size={16} /> Open inbox
                  </Link>
                )
              }
            />
          )}
          {m.user && isOffer && !mine && <Link className="bt-btn" to={'/dashboard/offers/' + id + '/chat'}><MessageSquare size={16} /> Message owner</Link>}
          {joined ? (
            <>
              <button
                className={isOffer ? 'bt-btn' : 'bt-btn bt-primary'}
                disabled={busy}
                onClick={() => void run(() => chat(kind, id))}
              >
                <MessageSquare size={16} /> Open discussion
              </button>
              {!mine && !split?.completedAt && (
                <button className="bt-text" onClick={() => setLeave(true)}>
                  {isOffer ? 'Not interested' : 'Leave group'}
                </button>
              )}
              {mine && (
                <span className="bt-role">
                  <Check size={14} /> You organize this {kind}
                </span>
              )}
            </>
          ) : !m.user && !isOffer && available(item) ? (
            <Link className="bt-btn bt-primary" to={signIn}>Sign in to show interest</Link>
          ) : !isOffer ? (
            <button
              className={isOffer ? 'bt-btn' : 'bt-btn bt-primary'}
              disabled={busy || !available(item)}
              aria-haspopup={vehicle ? 'dialog' : undefined}
              onClick={() => {
                if (vehicle) setInterestOpen(true)
                else void run(() => api.join(kind, id), 'You joined this ' + kind)
              }}
            >
              {available(item)
                ? vehicle ? 'Interested' : 'Join ' + (isOffer ? 'offer' : 'group')
                : 'No open spots'}{' '}
              <ArrowRight size={16} />
            </button>
          ) : null}
        </aside>
      </div>
      {m.user && <nav className="bt-tabs" aria-label="Listing sections">
        {tabs.map((t) => (
          <button
            key={t}
            className={tab === t ? 'active' : ''}
            onClick={() => setParams(t === 'Overview' ? {} : { tab: t })}
          >
            {t}
          </button>
        ))}
      </nav>}
      {!tabs.includes(tab) || tab === 'Overview' ? (
        <div className="bt-detail-columns">
          <section className="bt-panel">
            <h2>{isOffer ? 'Offer details' : 'About this group'}</h2>
            <p>
              {item.description ||
                'Coordinate product preferences, availability and purchase details with the organizer.'}
            </p>
            <dl className="bt-facts">
              {facts
                .filter(([, val]) => !!val)
                .map(([label, val]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{val}</dd>
                  </div>
                ))}
            </dl>
            {!isOffer && quotes[0] && (
              <button
                className="bt-text"
                onClick={() => setParams({ tab: 'Dealer Quotes' })}
              >
                Latest quote {money(quotes[0].finalAmount)}{' '}
                <ArrowRight size={14} />
              </button>
            )}
          </section>
          <aside className="bt-panel">
            <ShieldCheck className="bt-accent" />
            <h3>Purchase directly with the seller</h3>
            <p>
              Joining expresses interest. Confirm the price, product and meeting
              place with the seller before making any payment.
            </p>
            {m.user && <button className="bt-text" onClick={() => setReport(true)}>
              <Flag size={14} /> Report this {kind}
            </button>}
          </aside>
        </div>
      ) : tab === 'Members' ? (
        <section className="bt-panel">
          <h2>Interested buyers</h2>
          <p className="bt-sub">
            Members share their display name and city. Contact details stay
            private.
          </p>
          {joined || mine ? (
            members.map((uid) => {
              const p = m.profiles.find((x) => x.id === uid)
              return (
                <div className="bt-person" key={uid}>
                  <Initials name={p?.name || 'Member'} />
                  <div>
                    <strong>
                      {p?.name || 'Community member'}
                      {uid === m.user?.id ? ' (you)' : ''}
                    </strong>
                    <small>
                      {[p?.city, uid === item.ownerId ? 'Organizer' : 'Member']
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                    {(uid === item.ownerId || mine && isOffer) && <MemberRating userId={uid} />}
                  </div>
                  {isOffer && <span className="bt-pill">{m.offerMembers.find((member) => member.offerId === id && member.userId === uid)?.pieces ?? item.quantity / item.capacity} pieces</span>}
                  {isOffer && mine && !item.completedAt && ['Open', 'Full'].includes(item.status) && uid !== item.ownerId && <Button variant="outline" className="bt-btn bt-small" disabled={busy} onClick={() => setRemoveBuyer(uid)}>Remove buyer</Button>}
                  {!isOffer && uid !== m.user?.id && !m.blockedUsers.includes(uid) && (
                    <button
                      className="bt-btn bt-small"
                      disabled={busy}
                      onClick={() => void run(() => chat('direct', uid))}
                    >
                      <MessageSquare size={15} /> Message
                    </button>
                  )}
                </div>
              )
            })
          ) : (
            <p>Join to meet the {item.joined} interested buyers.</p>
          )}
        </section>
      ) : tab === 'Discussion' ? (
        <section className="bt-panel">
          <h2>{isOffer ? 'Offer' : 'Group'} discussion</h2>
          <p>
            Discuss product preferences, public meeting places and seller
            updates with members.
          </p>
          {joined || mine ? (
            <button
              className="bt-btn bt-primary"
              disabled={busy}
              onClick={() => void run(() => chat(kind, id))}
            >
              <MessageSquare size={16} /> Open conversation
            </button>
          ) : (
            <p className="bt-info">Join to participate in this conversation.</p>
          )}
        </section>
      ) : tab === 'Dealer Quotes' && !isOffer ? (
        <section className="bt-panel">
          <QuoteTable group={item} />
        </section>
      ) : (
        <section className="bt-panel">
          <h2>Listing updates</h2>
          {split?.completedAt && (
            <div className="bt-person">
              <Check size={22} />
              <div><strong>Split completed</strong><small>{niceDate(split.completedAt)}</small></div>
            </div>
          )}
          <div className="bt-person">
            <CalendarDays size={22} />
            <div>
              <strong>Published by {owner?.name || 'the organizer'}</strong>
              <small>{niceDate(item.createdAt)}</small>
            </div>
          </div>
          {quotes.map((q) => (
            <div className="bt-person" key={q.id}>
              <CalendarDays size={22} />
              <div>
                <strong>Quotation posted by {q.dealerName}</strong>
                <small>{niceDate(q.createdAt)}</small>
              </div>
            </div>
          ))}
        </section>
      )}
      {report && (
        <ReportDialog kind={kind} id={id} close={() => setReport(false)} />
      )}
      {removeBuyer && <Dialog title="Remove this buyer?" close={() => setRemoveBuyer('')}>
        <p>Their pieces will become available and they will leave the offer’s group chat.</p>
        <div className="bt-row">
          <Button variant="outline" className="bt-btn" onClick={() => setRemoveBuyer('')}>Cancel</Button>
          <Button variant="destructive" className="bt-btn bt-danger" disabled={busy} onClick={async () => {
            if (await run(() => api.removeOfferMember(id, removeBuyer), 'Buyer removed')) setRemoveBuyer('')
          }}>Remove buyer</Button>
        </div>
      </Dialog>}
      {m.user && vehicle && !joined && available(vehicle) && params.get('interest') === '1' && (
        <VehicleInterestDialog
          key={vehicle.id}
          group={vehicle}
          savedPhone={m.user?.preferences?.contact_phone}
          close={() => setInterestOpen(false)}
        />
      )}
      {leave && (
        <Dialog
          title={'Leave this ' + kind + '?'}
          close={() => setLeave(false)}
        >
          <p>
            Your spot will become available to another buyer. You can rejoin
            while places are open.
          </p>
          <div className="bt-row">
            <button className="bt-btn" onClick={() => setLeave(false)}>
              Stay
            </button>
            <button
              disabled={busy}
              className="bt-btn bt-danger"
              onClick={async () => {
                if (
                  await run(() => api.leave(kind, id), 'You left this ' + kind)
                )
                  setLeave(false)
              }}
            >
              Leave {kind}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
