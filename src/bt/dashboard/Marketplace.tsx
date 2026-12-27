import { useState } from 'react'
import { useCardPages } from './useCardPages'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from '@/bt/router'
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Grid2X2,
  List,
  LocateFixed,
  MapPin,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react'
import {
  api,
  availability,
  calculateSavings,
  categories,
  cities,
  client,
  distanceKm,
  money,
  useMarket,
} from '../data'
import type { Group, Kind, Listing, Offer } from '../data/types'
import { canPostCategory, groupQuestions, isVehicleCategory } from '../data/groupCategories'
import { OfferInterestLink } from '../components/OfferInterestLink'
import { MemberRating } from '../components/MemberRating'
import { VehicleInterestDialog } from './VehicleInterestDialog'
import { remainingOfferPieces } from '../data/offerPieces'
import { isOfferUnderReview, offerReviewLabel } from '../data/offerReview'
import { ReviewImage } from '../components/ReviewImage'
import { ZoomImage } from '../components/ZoomImage'
import { listingPhotos } from '../data/gallery'
import '../components/ad-photos.css'
import { Empty, Field, Heading, niceDate, useNotice, useTask } from './ui'

export const collection = (kind: Kind) =>
  kind === 'offer' ? 'offers' : 'groups'
export const detailLink = (kind: Kind, id: string) =>
  '/dashboard/' + collection(kind) + '/' + encodeURIComponent(id)
export const expired = (s: string) =>
  !Number.isFinite(Date.parse(s)) || Date.parse(s) <= Date.now()
export const available = availability
export function ProductImage({
  listing,
  gallery = false,
  className = '',
  fallbackTo,
}: {
  listing: Listing
  gallery?: boolean
  className?: string
  fallbackTo?: string
}) {
  const [failedImage, setFailedImage] = useState('')
  const [index, setIndex] = useState(0)
  // Legacy split offers used category stock photos when an upload failed.
  // Never present those placeholders as the poster's actual product photo.
  const cover = 'expiresAt' in listing && listing.image.startsWith('/images/') ? '' : listing.image
  const images = gallery ? (listing.photos ?? listingPhotos(cover)) : [cover]
  const i = images[index] ? index : 0
  const image = images[i] ?? ''
  const alt = listing.title
  const fallback = (
    <div className="bt-image-fallback">
      <Package size={46} />
      <span>{listing.category}</span>
    </div>
  )
  return (
    <div className={'bt-product-image ' + className + (images.length > 1 ? ' bt-gallery' : '')}>
      {'imageReview' in listing && ['processing', 'rejected'].includes(String(listing.imageReview)) ? (
        <ReviewImage image={image} alt={alt} />
      ) : image && failedImage !== image ? (
        <ZoomImage
          thumbnail={!gallery}
          loading="lazy"
          src={image}
          alt={alt}
          onError={() => setFailedImage(image)}
        />
      ) : fallbackTo ? (
        <Link to={fallbackTo} aria-label={'View ' + listing.title}>{fallback}</Link>
      ) : fallback}
      {images.length > 1 && <div className="bt-gallery-controls">
        <button type="button" aria-label="Previous photo" onClick={() => setIndex((i + images.length - 1) % images.length)}>
          <ChevronLeft size={20} />
        </button>
        <span aria-live="polite">{i + 1} / {images.length}</span>
        <button type="button" aria-label="Next photo" onClick={() => setIndex((i + 1) % images.length)}>
          <ChevronRight size={20} />
        </button>
      </div>}
    </div>
  )
}
export function ListingCard({
  item,
  kind,
  distance,
  cityOnly = false,
}: {
  item: Offer | Group
  kind: Kind
  distance?: number
  cityOnly?: boolean
}) {
  const m = useMarket(),
    navigate = useNavigate(),
    { busy, run } = useTask()
  const [showInterest, setShowInterest] = useState(false)
  const saved = (kind === 'offer' ? m.savedOffers : m.savedGroups).includes(
    item.id,
  )
  const joined = (kind === 'offer' ? m.joinedOffers : m.joinedGroups).includes(
    item.id,
  )
  const isOffer = 'expiresAt' in item,
    savings = isOffer
      ? calculateSavings(
          item.originalPrice,
          item.quantity,
          item.totalPrice,
          item.capacity,
        )
      : null
  const canJoin = available(item) && !joined
  const vehicle = !isOffer && isVehicleCategory(item.category) ? item : null
  const details = (
    <Link to={detailLink(kind, item.id)}>
      View details <ArrowRight size={14} />
    </Link>
  )
  return (
    <article className="bt-listing-card">
      <div className="bt-picture">
        <ProductImage listing={item} fallbackTo={detailLink(kind, item.id)} />
        <span className={'bt-photo-tag ' + (isOffer ? 'mint' : 'blue')}>
          {isOffer ? item.offerType : item.status}
        </span>
        <button
          className={'bt-save ' + (saved ? 'selected' : '')}
          aria-label={(saved ? 'Unsave ' : 'Save ') + item.title}
          aria-pressed={saved}
          disabled={busy}
          onClick={() => {
            if (!m.user) return navigate('/login?next=' + encodeURIComponent(detailLink(kind, item.id)))
            void run(
              () => api.toggleSave(kind, item.id),
              saved ? 'Removed from saved' : 'Saved to your collection',
            )
          }}
        >
          <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="bt-card-content">
        <div className="bt-meta">
          {isOffer ? item.store : item.category} <span>·</span> {item.city}
        </div>
        <h3>
          <Link to={detailLink(kind, item.id)}>{item.title}</Link>
        </h3>
        <MemberRating userId={item.ownerId} poster />
        {isOffer && offerReviewLabel(item) && <p className="bt-info" role="status">{offerReviewLabel(item)}{item.status === 'Rejected' && item.reviewReason ? ` — ${item.reviewReason}` : ''}</p>}
        {isOffer && savings ? (
          <>
            <div className="bt-price">
              <strong>{money(savings.unitPrice)}</strong>
              <s>{money(item.originalPrice)}</s>
              <small>/ unit</small>
            </div>
            <div className="bt-savings">
              Save {money(item.originalPrice - savings.unitPrice)} per piece
            </div>
          </>
        ) : (
          !isOffer && (
            <>
              <div className="bt-price">
                <strong>{money(item.targetDiscount)}</strong>
                <small>target discount / buyer</small>
              </div>
              <div className="bt-variant">
                {[item.variant, item.fuel, item.transmission || item.spec]
                  .filter(Boolean)
                  .join(' · ') || item.brand}
              </div>
            </>
          )
        )}
        <div className="bt-card-loc">
          <MapPin size={14} />
          {distance !== undefined ? '≈ ' + distance.toFixed(1) + ' km · ' : ''}
          {item.area || item.city}
          {cityOnly ? ' · City match, distance unknown' : ''}
        </div>
        <div
          className="bt-meter"
          role="meter"
          aria-label={isOffer ? 'Reserved pieces' : 'Interested buyers'}
          aria-valuenow={isOffer ? item.quantity - remainingOfferPieces(item) : item.joined}
          aria-valuemin={0}
          aria-valuemax={isOffer ? item.quantity : item.capacity}
        >
          <span
            style={{
              width: Math.min(100, isOffer ? ((item.quantity - remainingOfferPieces(item)) / item.quantity) * 100 : (item.joined / item.capacity) * 100) + '%',
            }}
          />
        </div>
        <div className="bt-card-numbers">
          <span>
            <Users size={13} /> {isOffer ? `${item.quantity - remainingOfferPieces(item)}/${item.quantity} pieces reserved` : `${item.joined}/${item.capacity} buyers`}
          </span>
          <span>
            <Clock3 size={13} />
            {isOffer ? niceDate(item.expiresAt) : item.windowDays + ' days'}
          </span>
        </div>
        <div className="bt-card-foot">
          {isOffer && m.user && (
            <OfferInterestLink
              offer={item}
              className="bt-btn bt-small bt-primary"
            />
          )}
          {details}
          {!isOffer && m.user && <button
            disabled={busy || !canJoin}
            className="bt-btn bt-small"
            aria-haspopup={vehicle ? 'dialog' : undefined}
            onClick={() => {
              if (vehicle) {
                setShowInterest(true)
                return
              }
              void run(
                () => api.join(kind, item.id),
                'You joined this group',
              )
            }}
          >
            {joined ? (
              <>
                <Check size={14} /> Joined
              </>
            ) : canJoin ? (
              vehicle ? 'Interested' : 'Join group'
            ) : (
              'Unavailable'
            )}
          </button>}
        </div>
      </div>
      {vehicle && showInterest && (
        <VehicleInterestDialog
          group={vehicle}
          savedPhone={m.user?.preferences?.contact_phone}
          close={() => setShowInterest(false)}
        />
      )}
    </article>
  )
}
function SelectField({
  label,
  value,
  set,
  options,
}: {
  label: string
  value: string
  set: (v: string) => void
  options: string[]
}) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">Any {label.toLowerCase()}</option>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </Field>
  )
}
type View = 'browse' | 'mine' | 'saved'
export function Marketplace({
  kind,
  view = 'browse',
}: {
  kind: Kind
  view?: View
}) {
  const m = useMarket(),
    notify = useNotice(),
    [params, setParams] = useSearchParams(
      view === 'browse' && m.user?.city ? { city: m.user.city } : {},
    ),
    [filters, setFilters] = useState(false)
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null),
    [locating, setLocating] = useState(false)
  const isOffer = kind === 'offer',
    savedTab = params.get('tab') === 'groups' ? 'group' : 'offer'
  const activeKind = view === 'saved' ? savedTab : kind,
    offers = activeKind === 'offer'
  const visibleOffers = m.offers.filter((item) =>
    (available(item) && (view !== 'browse' || item.ownerId !== m.user?.id)) ||
    (view === 'mine' && item.ownerId === m.user?.id && isOfferUnderReview(item)))
  const allItems: (Offer | Group)[] = offers ? visibleOffers : m.groups
  const originIds = offers ? m.joinedOffers : m.joinedGroups,
    savedIds = offers ? m.savedOffers : m.savedGroups
  const isList = params.get('view') === 'list',
    v = (key: string) => params.get(key) || ''
  const radiusValue = Number(v('radius')),
    radius = [2, 5, 10, 25, 50].includes(radiusValue) ? radiusValue : null
  const searchCity = v('city') || m.user?.city || 'Hyderabad'
  const remote = !!client && !!pos && radius !== null
  const nearby = useQuery({
    queryKey: ['dashboard-nearby', searchCity, pos?.lat, pos?.lng, radius],
    enabled: remote,
    staleTime: 30_000,
    retry: 1,
    queryFn: async () => {
      if (!client || !pos || !radius)
        throw new Error('Choose a search radius and location.')
      const { data, error } = await client.rpc('nearby_listings', {
        search_city: searchCity,
        origin_lat: pos.lat,
        origin_lng: pos.lng,
        radius_km: radius,
      })
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as {
        kind: Kind
        id: string
        km: number | null
      }[]
      return new Map(rows.map((row) => [row.kind + '/' + row.id, row.km]))
    },
  })
  function set(key: string, value: string) {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace: true },
    )
  }
  function locate() {
    if (!navigator.geolocation) {
      notify('Location is unavailable in this browser.', true)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPos({
          lat: Math.round(p.coords.latitude * 100) / 100,
          lng: Math.round(p.coords.longitude * 100) / 100,
        })
        setLocating(false)
        notify('Distances now use your approximate location.')
      },
      () => {
        setLocating(false)
        notify(
          'Location was unavailable. Choose a city to keep exploring.',
          true,
        )
      },
      { timeout: 10000, maximumAge: 300000 },
    )
  }
  const normalized = (s: string) => s.trim().toLowerCase(),
    equal = (s: string, x: string) => !x || normalized(x) === normalized(s),
    contains = (s: string, x: string) => normalized(s).includes(normalized(x))
  const filtered = allItems
    .map((item) => ({
      item,
      km: remote
        ? (nearby.data?.get(activeKind + '/' + item.id) ?? undefined)
        : pos && item.lat != null && item.lng != null
          ? distanceKm(pos.lat, pos.lng, item.lat, item.lng)
          : undefined,
    }))
    .filter(({ item, km }) => {
      if (
        view === 'mine' &&
        !(item.ownerId === m.user?.id || originIds.includes(item.id))
      )
        return false
      if (view === 'saved' && !savedIds.includes(item.id)) return false
      if (
        !equal(item.category, v('category')) ||
        !equal(item.city, v('city')) ||
        !contains(item.area, v('area')) ||
        !contains(
          [
            item.title,
            item.brand,
            item.description,
            item.area,
            'store' in item ? item.store : item.variant,
          ].join(' '),
          v('q'),
        )
      )
        return false
      if (v('available') === 'yes' && !available(item)) return false
      if (v('size') && item.capacity !== Number(v('size'))) return false
      if (!equal(item.status, v('status')) || !contains(item.brand, v('brand')))
        return false
      if (
        radius &&
        (!pos ||
          (remote
            ? !nearby.data?.has(activeKind + '/' + item.id)
            : km === undefined
              ? item.city !== searchCity
              : km > radius))
      )
        return false
      if ('expiresAt' in item) {
        if (
          !contains(item.store, v('store')) ||
          !equal(item.offerType, v('type'))
        )
          return false
        if (
          v('days') &&
          (expired(item.expiresAt) ||
            Date.parse(item.expiresAt) >
              Date.now() + Number(v('days')) * 86400000)
        )
          return false
        if (
          v('save') &&
          calculateSavings(
            item.originalPrice,
            item.quantity,
            item.totalPrice,
            item.capacity,
          ).savingsPerParticipant < Number(v('save'))
        )
          return false
      } else if (
        !contains(item.title, v('model')) ||
        !contains(item.variant, v('variant')) ||
        (v('budget') && item.budget > Number(v('budget'))) ||
        (v('days') && item.windowDays > Number(v('days')))
      )
        return false
      return true
    })
  filtered.sort((a, b) => {
    switch (v('sort')) {
      case 'nearest':
        return (a.km ?? Infinity) - (b.km ?? Infinity)
      case 'popular':
        return b.item.joined - a.item.joined
      case 'expiring':
        return (
          ('expiresAt' in a.item
            ? Date.parse(a.item.expiresAt)
            : a.item.windowDays) -
          ('expiresAt' in b.item
            ? Date.parse(b.item.expiresAt)
            : b.item.windowDays)
        )
      case 'savings': {
        const saving = (x: Offer | Group) =>
          'totalPrice' in x
            ? calculateSavings(
                x.originalPrice,
                x.quantity,
                x.totalPrice,
                x.capacity,
              ).savingsPerParticipant
            : x.targetDiscount
        return saving(b.item) - saving(a.item)
      }
      default:
        return Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt)
    }
  })
  const cards = useCardPages(filtered, [view, activeKind, params.toString()].join('/'), m.user?.id)
  const keys = Array.from(params.keys()).filter(
    (x) => !['q', 'view', 'sort', 'tab'].includes(x),
  )
  const opts = (key: string) =>
    Array.from(
      new Set(
        allItems.flatMap((x) => {
          const val = x[key as keyof Listing]
          return typeof val === 'string' && val ? [val] : []
        }),
      ),
    ).sort()
  const title =
    view === 'saved'
      ? 'Saved for later'
      : view === 'mine'
        ? isOffer
          ? 'My offers'
          : 'My buying groups'
        : isOffer
          ? 'Discover split offers'
          : 'Explore buying groups'
  return (
    <>
      {view === 'mine' && isOffer && (
        <Link className="bt-back" to="/dashboard/my-offers">Back to split history</Link>
      )}
      <Heading
        kicker="Your marketplace"
        title={title}
        sub={
          view === 'saved'
            ? 'A private collection of deals and groups you want to revisit.'
            : view === 'mine'
              ? 'The listings you organize and the ones you have joined.'
              : offers
                ? 'Find a nearby buyer, share the cost and make the most of multi-buy deals.'
                : 'Find people planning the same purchase and compare seller quotations together.'
        }
        action={
          view !== 'saved' && canPostCategory(v('category'), m.isAdmin) && (
            <Link
              className="bt-btn bt-primary"
              to={'/dashboard/' + collection(kind) + '/new' + (
                v('category') ? '?category=' + encodeURIComponent(v('category')) : ''
              )}
            >
              <Plus size={17} />
              {isOffer ? 'Create split offer' : 'Start buying group'}
            </Link>
          )
        }
      />
      {view === 'saved' && (
        <div className="bt-tabs">
          <button
            className={offers ? 'active' : ''}
            onClick={() => set('tab', 'offers')}
          >
            Split offers ({visibleOffers.filter((item) => m.savedOffers.includes(item.id)).length})
          </button>
          <button
            className={!offers ? 'active' : ''}
            onClick={() => set('tab', 'groups')}
          >
            Buying groups ({m.savedGroups.length})
          </button>
        </div>
      )}
      <div className="bt-tools">
        <label className="bt-search">
          <Search size={19} />
          <input
            aria-label="Search marketplace"
            value={v('q')}
            placeholder={
              offers
                ? 'Search products, stores or localities'
                : 'Search cars, bikes, laptops, appliances…'
            }
            onChange={(e) => set('q', e.target.value)}
          />
        </label>
        <button
          className={'bt-btn ' + (filters ? 'bt-tint' : '')}
          aria-expanded={filters}
          onClick={() => setFilters(!filters)}
        >
          <SlidersHorizontal size={16} />
          Filters {keys.length > 0 && '(' + keys.length + ')'}
          <ChevronDown size={14} />
        </button>
      </div>
      {filters && (
        <section aria-label="Marketplace filters" className="bt-filterbox">
          <div className="bt-formgrid">
            <SelectField
              label="Category"
              value={v('category')}
              set={(x) => set('category', x)}
              options={categories}
            />
            <SelectField
              label="City"
              value={v('city')}
              set={(x) => set('city', x)}
              options={cities}
            />
            <Field label="Locality">
              <input
                value={v('area')}
                onChange={(e) => set('area', e.target.value)}
                placeholder="e.g. Madhapur"
              />
            </Field>
            <Field label="Brand">
              <input
                value={v('brand')}
                onChange={(e) => set('brand', e.target.value)}
              />
            </Field>
            {offers ? (
              <>
                <Field label="Store">
                  <input
                    value={v('store')}
                    onChange={(e) => set('store', e.target.value)}
                  />
                </Field>
                <SelectField
                  label="Offer type"
                  options={opts('offerType')}
                  value={v('type')}
                  set={(x) => set('type', x)}
                />
                <Field label="Minimum savings per buyer (₹)">
                  <input
                    type="number"
                    min={0}
                    value={v('save')}
                    onChange={(e) => set('save', e.target.value)}
                  />
                </Field>
              </>
            ) : (
              <>
                <Field label="Product or model">
                  <input
                    value={v('model')}
                    onChange={(e) => set('model', e.target.value)}
                  />
                </Field>
                <Field label={v('category') ? groupQuestions(v('category')).variantLabel : 'Type or variant'}>
                  <input
                    value={v('variant')}
                    onChange={(e) => set('variant', e.target.value)}
                  />
                </Field>
                <Field label="Maximum budget (₹)">
                  <input
                    type="number"
                    min={0}
                    value={v('budget')}
                    onChange={(e) => set('budget', e.target.value)}
                  />
                </Field>
              </>
            )}
            <Field
              label={
                offers ? 'Expires within (days)' : 'Purchase within (days)'
              }
            >
              <input
                type="number"
                min={1}
                value={v('days')}
                onChange={(e) => set('days', e.target.value)}
              />
            </Field>
            <Field label="Number of buyers">
              <input
                type="number"
                min={2}
                value={v('size')}
                onChange={(e) => set('size', e.target.value)}
              />
            </Field>
            <SelectField
              label="Status"
              options={opts('status')}
              value={v('status')}
              set={(x) => set('status', x)}
            />
            <Field
              label="Distance"
              hint="Your browser rounds your location to the nearest 0.01° for nearby searches."
            >
              <select
                value={v('radius')}
                disabled={!pos}
                onChange={(e) => set('radius', e.target.value)}
              >
                <option value="">City-wide</option>
                {[2, 5, 10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n} km
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="bt-row bt-wrap">
            <label className="bt-checkbox">
              <input
                type="checkbox"
                checked={v('available') === 'yes'}
                onChange={(e) =>
                  set('available', e.target.checked ? 'yes' : '')
                }
              />
              Open spots only
            </label>
            <button className="bt-text" onClick={locate} disabled={locating}>
              <LocateFixed size={16} />
              {locating
                ? 'Locating…'
                : pos
                  ? 'Refresh location'
                  : 'Use my location for distances'}
            </button>
            {keys.length > 0 && (
              <button
                className="bt-text"
                onClick={() =>
                  setParams((p) => {
                    const n = new URLSearchParams(p)
                    keys.forEach((k) => n.delete(k))
                    return n
                  })
                }
              >
                Clear filters
              </button>
            )}
          </div>
        </section>
      )}
      {keys.length > 0 && (
        <div className="bt-chips">
          {keys.map((k) => (
            <button key={k} onClick={() => set(k, '')}>
              {k} · {v(k)}
              <X size={13} />
            </button>
          ))}
        </div>
      )}
      <div className="bt-sort">
        <strong>
          {filtered.length} {offers ? 'offer' : 'group'}
          {filtered.length !== 1 ? 's' : ''}
        </strong>
        <div className="bt-row">
          <select
            aria-label="Sort listings"
            value={v('sort')}
            onChange={(e) => set('sort', e.target.value)}
          >
            <option value="">Newest first</option>
            <option value="savings">
              {offers ? 'Highest savings' : 'Highest target discount'}
            </option>
            <option value="popular">Most popular</option>
            <option value="expiring">
              {offers ? 'Expiring soon' : 'Shortest timeline'}
            </option>
            <option disabled={!pos} value="nearest">
              Nearest first
            </option>
          </select>
          <div className="bt-switch">
            <button
              aria-label="Grid view"
              aria-pressed={!isList}
              onClick={() => set('view', '')}
            >
              <Grid2X2 size={16} />
            </button>
            <button
              aria-label="List view"
              aria-pressed={isList}
              onClick={() => set('view', 'list')}
            >
              <List size={17} />
            </button>
          </div>
        </div>
      </div>
      {radius && !pos ? (
        <Empty
          title="Choose a starting location"
          action={
            <button className="bt-btn" disabled={locating} onClick={locate}>
              <LocateFixed size={15} />
              Use my approximate location
            </button>
          }
        >
          To apply the selected radius, allow location access or clear the
          distance filter.
        </Empty>
      ) : remote && nearby.isPending ? (
        <p className="bt-info" role="status">
          Finding listings near your approximate location…
        </p>
      ) : remote && nearby.isError ? (
        <Empty
          title="Nearby search unavailable"
          action={
            <button className="bt-btn" onClick={() => void nearby.refetch()}>
              Try nearby search again
            </button>
          }
        >
          The marketplace could not retrieve distance estimates. You can still
          browse by clearing the radius.
        </Empty>
      ) : filtered.length ? (
        <div className={'bt-grid ' + (isList ? 'bt-list' : '')} ref={cards.grid}>
          {cards.rows.map(({ item, km }) => (
            <ListingCard
              key={item.id}
              item={item}
              kind={activeKind}
              distance={km}
              cityOnly={!!radius && km === undefined}
            />
          ))}
          {cards.failed && <button className="bt-btn" onClick={cards.retry}>Try again</button>}
        </div>
      ) : (
        <Empty
          title={
            view === 'saved' ? 'No saved listings here' : 'No listings found'
          }
          action={
            <Link
              className="bt-btn"
              to={'/dashboard/' + collection(activeKind)}
            >
              Browse all {collection(activeKind)} <ArrowRight size={15} />
            </Link>
          }
        >
          {view === 'saved'
            ? 'Select the bookmark on a listing to keep it here.'
            : 'Try another city or category, or start a listing of your own.'}
        </Empty>
      )}
    </>
  )
}
