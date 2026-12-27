import { useRef, useState } from 'react'
import { ZoomImage } from '../components/ZoomImage'
import { Link, useNavigate } from '@/bt/router'
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Store,
  Tag,
  UsersRound,
} from 'lucide-react'
import {
  api,
  availability,
  calculateSavings,
  categories,
  cityCoordinates,
  distanceKm,
  money,
  useMarket,
} from '../data'
import type { Group, Offer } from '../data'
import { isVehicleCategory } from '../data/groupCategories'
import { OfferInterestLink } from '../components/OfferInterestLink'
import { MemberRating } from '../components/MemberRating'
import { remainingOfferPieces } from '../data/offerPieces'
import {
  catalog,
  image,
  ListingMeta,
  Progress,
  SectionHead,
  TextLink,
} from './common'
function ScrollRail({
  children,
  label,
}: {
  children: React.ReactNode
  label: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => {
    const el = track.current
    if (el) {
      const card = el.firstElementChild?.getBoundingClientRect().width || 240
      el.scrollBy({
        left: dir * (card + 20),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      })
    }
  }
  return (
    <div className="bt-rail-box">
      <div className="bt-rail" ref={track} tabIndex={0} aria-label={label}>
        {children}
      </div>
      <div className="bt-rail-controls">
        <button onClick={() => scroll(-1)} aria-label={'Previous ' + label}>
          <ChevronLeft size={18} />
        </button>
        <button onClick={() => scroll(1)} aria-label={'Next ' + label}>
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  )
}
function OfferCard({ o }: { o: Offer }) {
  const { savedOffers, user } = useMarket(),
    navigate = useNavigate(),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    saved = savedOffers.includes(o.id)
  const to = '/dashboard/offers/' + o.id,
    s = calculateSavings(o.originalPrice, o.quantity, o.totalPrice, o.capacity),
    center = cityCoordinates[o.city]
  const km =
    center && o.lat != null && o.lng != null
      ? distanceKm(...center, o.lat, o.lng)
      : null
  async function save() {
    if (!user) {
      navigate('/login?next=' + encodeURIComponent(to))
      return
    }
    setBusy(true)
    try {
      await api.toggleSave('offer', o.id)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save offer.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <article className="bt-listing">
      <div className="bt-listing-image">
        <ZoomImage thumbnail loading="lazy" src={o.image} alt={o.title} />
        <span className="bt-badge">
          <Tag size={12} />
          {o.offerType}
        </span>
        <button
          className={'bt-home-save' + (saved ? ' saved' : '')}
          onClick={save}
          aria-label={saved ? 'Unsave ' + o.title : 'Save ' + o.title}
          aria-pressed={saved}
          disabled={busy}
        >
          <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="bt-listing-body">
        <p className="bt-store">
          <Store size={13} />
          {o.store}
        </p>
        <h3>
          <Link to={to}>{o.title}</Link>
        </h3>
        <MemberRating userId={o.ownerId} poster />
        <p className="bt-card-price">
          {money(s.unitPrice)} <small>/ piece</small>
        </p>
        <p className="bt-price-note">
          Regular {money(o.originalPrice)} / unit ·{' '}
          <b>Save {money(o.originalPrice - s.unitPrice)} per piece</b>
        </p>
        <ListingMeta
          city={o.area || o.city}
          joined={o.joined}
          capacity={o.capacity}
        />
        <p className="bt-price-note">{remainingOfferPieces(o)} pieces remaining</p>
        <p className="bt-expiry">
          <Clock size={12} />
          {km != null ? km.toFixed(1) + ' km from city centre · ' : ''}Ends{' '}
          {new Date(o.expiresAt).toLocaleDateString('en-IN', {
            month: 'short',
            day: 'numeric',
          })}
        </p>
        <OfferInterestLink
          offer={o}
          className="bt-card-action"
          browseAsGuest
          fallback={
            <Link className="bt-card-action" to={to}>
              View offer <ArrowRight size={15} />
            </Link>
          }
        />
        {err && <p role="alert">{err}</p>}
      </div>
    </article>
  )
}
export function Deals({ city }: { city: string }) {
  const { offers, mode, user } = useMarket()
  const selected = offers
    .filter((o) => o.ownerId !== user?.id && o.city === city && availability(o))
    .slice(0, 8)
  return (
    <section id="deals" className="bt-pale">
      <div className="bt-home-wrap bt-section">
        <SectionHead
          eyebrow={
            (mode === 'demo' ? 'Demo offers' : 'Offers') + ' near ' + city
          }
          title="Great deals. Better together."
          action={
            <TextLink to={catalog('offers')}>View all offers</TextLink>
          }
        >
          A second shopper can turn a store promotion into savings for both of
          you.
        </SectionHead>
        {selected.length ? (
          <ScrollRail label="split offers">
            {selected.map((o) => (
              <OfferCard key={o.id} o={o} />
            ))}
          </ScrollRail>
        ) : (
          <div className="bt-inline-empty">
            There are no open split offers in {city} yet.{' '}
            <TextLink to="/dashboard/offers/new">
              Share the first offer
            </TextLink>
          </div>
        )}
      </div>
    </section>
  )
}
function GroupCard({ g }: { g: Group }) {
  const to = '/dashboard/groups/' + g.id
  const { user, joinedGroups } = useMarket()
  const canJoin = !!user && availability(g) && !joinedGroups.includes(g.id)
  const vehicleInterest = canJoin && isVehicleCategory(g.category)
  return (
    <article className="bt-listing bt-group-listing">
      <div className="bt-listing-image">
        <ZoomImage thumbnail loading="lazy" src={g.image} alt={g.title} />
        <span className="bt-badge">
          <span className="bt-dot" />
          {g.status}
        </span>
      </div>
      <div className="bt-listing-body">
        <p className="bt-store">
          <MapPin size={13} />
          {g.city} · {g.area}
        </p>
        <h3>
          <Link to={to}>{g.title}</Link>
        </h3>
        <MemberRating userId={g.ownerId} poster />
        <p className="bt-variation">
          {[g.variant, g.fuel, g.transmission].filter(Boolean).join(' · ')}
        </p>
        <div className="bt-group-numbers">
          <span>Target discount</span>
          <strong>
            {money(g.targetDiscount)}
            <small> / buyer</small>
          </strong>
        </div>
        <Progress value={g.joined} total={g.capacity} />
        <div className="bt-list-meta">
          <span>
            <UsersRound size={13} />
            {g.joined}/{g.capacity} buyers
          </span>
          <span>
            <CalendarDays size={13} />
            {g.windowDays} days
          </span>
        </div>
        <Link className="bt-card-action" to={vehicleInterest ? to + '?interest=1' : to}>
          {vehicleInterest ? 'Interested' : canJoin ? 'Join group' : 'View group'}
          <ArrowRight size={15} />
        </Link>
      </div>
    </article>
  )
}
export function Vehicles({
  city,
  bikes = false,
}: {
  city: string
  bikes?: boolean
}) {
  const [filter, setFilter] = useState('All'),
    { groups, mode, isAdmin } = useMarket(),
    category = bikes ? 'Bikes and Scooters' : 'Cars'
  const groupsHere = groups.filter(
    (g) =>
      g.city === city &&
      g.category === category &&
      !['Closed', 'Cancelled'].includes(g.status),
  )
  const selected = groupsHere.filter(
    (g) => filter === 'All' || g.fuel === filter || g.variant === filter,
  )
  return (
    <section
      id={bikes ? 'two-wheels' : 'group-buying'}
      className={'bt-home-wrap bt-section ' + (bikes ? 'bt-bikes' : 'bt-cars')}
    >
      <SectionHead
        eyebrow={
          (mode === 'demo' ? 'Demo buying groups' : 'Buying groups') +
          ' / ' +
          city
        }
        title={
          bikes
            ? 'Two wheels. More buying power.'
            : 'Your dream car. A smarter price.'
        }
        action={
          <TextLink to={catalog('groups', city, category)}>
            Browse {bikes ? 'bikes' : 'cars'}
          </TextLink>
        }
      >
        {bikes
          ? 'Find local riders with a similar budget and purchase window.'
          : 'Meet buyers planning the same purchase and compare written quotations from local dealers.'}
      </SectionHead>
      {bikes && (
        <div className="bt-home-tabs" aria-label="Motorcycle filters">
          {['All', 'Petrol', 'Electric', 'Commuter', 'Sports', 'Cruiser'].map(
            (f) => (
              <button
                className={f === filter ? 'selected' : ''}
                aria-pressed={f === filter}
                onClick={() => setFilter(f)}
                key={f}
              >
                {f}
              </button>
            ),
          )}
        </div>
      )}
      {selected.length ? (
        <ScrollRail label={bikes ? 'motorcycle groups' : 'car groups'}>
          {selected.map((g) => (
            <GroupCard key={g.id} g={g} />
          ))}
        </ScrollRail>
      ) : (
        <p className="bt-inline-empty">
          No {filter === 'All' ? '' : filter.toLowerCase() + ' '}groups in{' '}
          {city} yet.
        </p>
      )}
      {!bikes && (
        <div className="bt-group-after">
          <span>
            Target discounts are buyer goals. Dealers set their written
            quotations.
          </span>
          {isAdmin && (
            <TextLink to="/dashboard/groups/new?category=Cars">
              Create a car buying group
            </TextLink>
          )}
        </div>
      )}
    </section>
  )
}
const categoryImages = [
  'car',
  'bike',
  'electronics',
  'sneakers',
  'grocery',
  'home',
  'furniture',
  'perfume',
  'protein',
  'cleaning',
  'materials',
  'coffee',
]
export function Categories({ city }: { city: string }) {
  return (
    <section className="bt-home-wrap bt-section" id="categories">
      <SectionHead
        eyebrow="Discover by category"
        title="What are you shopping for?"
      />
      <div className="bt-category-grid">
        {categories.map((c, i) => (
          <Link key={c} to={catalog(i < 2 ? 'groups' : 'offers', city, c)}>
            <img src={image(categoryImages[i])} alt="" loading="lazy" />
            <span>{c}</span>
            <ArrowUpRight size={14} />
          </Link>
        ))}
      </div>
    </section>
  )
}
