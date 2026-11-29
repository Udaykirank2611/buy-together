import { useState, type ReactNode } from 'react'
import { Link } from '@/bt/router'
import {
  Activity,
  ArrowRight,
  BadgeIndianRupee,
  ChevronRight,
  CircleCheck,
  Compass,
  Layers,
  MapPin,
  MessagesSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Users,
  Wallet,
} from 'lucide-react'
import {
  calculateSavings,
  categories,
  cities,
  matchListings,
  money,
  useMarket,
} from '../data'
import type { Group, MatchPreference, Offer } from '../data/types'
import { detailLink, ListingCard } from './Marketplace'
import { Empty, Field, Heading, niceDate } from './ui'
import { offerPiecePrice, remainingOfferPieces } from '../data/offerPieces'
const groupOf = (item: Offer | Group) => ('variant' in item ? 'group' : 'offer')
function Section({
  title,
  link,
  children,
}: {
  title: string
  link?: string
  children: ReactNode
}) {
  return (
    <section className="bt-over-section">
      <div className="bt-section-title">
        <h2>{title}</h2>
        {link && (
          <Link className="bt-text" to={link}>
            View all <ArrowRight size={15} />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
function MiniListing({ item }: { item: Group | Offer }) {
  return (
    <Link to={detailLink(groupOf(item), item.id)} className="bt-mini-listing">
      <span className="bt-mini-icon">
        {'variant' in item ? <Users size={17} /> : <Tag size={17} />}
      </span>
      <span>
        <strong>{item.title}</strong>
        <small>
          {item.city} · {item.joined} of {item.capacity} buyers
        </small>
      </span>
      <ChevronRight size={16} />
    </Link>
  )
}
export function Overview() {
  const m = useMarket(),
    user = m.user!,
    hour = new Date().getHours(),
    time = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  const offers = m.offers.filter(
      (o) =>
        m.joinedOffers.includes(o.id) &&
        !['Closed', 'Cancelled', 'Processing', 'Rejected'].includes(o.status),
    ),
    groups = m.groups.filter(
      (g) =>
        m.joinedGroups.includes(g.id) &&
        !['Closed', 'Cancelled'].includes(g.status),
    )
  const savings = offers.reduce(
    (total, o) =>
      total +
      (o.originalPrice - offerPiecePrice(o)) * (m.offerMembers.find((member) => member.offerId === o.id && member.userId === user.id)?.pieces ?? o.quantity / o.capacity),
    0,
  )
  const pref = { city: user.city, interests: user.interests },
    offerMatches = matchListings(m.offers, pref),
    groupMatches = matchListings(m.groups, pref)
  const nearby = m.offers.filter(
    (o) =>
      o.city === user.city &&
      o.status === 'Open' &&
      Date.parse(o.expiresAt) > Date.now(),
  )

  const mentioned = m.conversationMembers
    .filter((x) => x.userId === user.id)
    .map((x) => x.conversationId)
  const messages = m.messages
    .filter(
      (x) =>
        mentioned.includes(x.conversationId) &&
        !m.blockedUsers.includes(x.senderId),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 3)
  const activities = m.activities
    .filter((a) => a.userId === user.id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 4)
  const matchedOffers = m.offers.filter(
    (o) =>
      m.joinedOffers.includes(o.id) &&
      o.status !== 'Cancelled' &&
      remainingOfferPieces(o) === 0 &&
      m.offerMembers.some(
        (member) => member.offerId === o.id && member.userId !== user.id,
      ),
  )
  const stats = [
    {
      title: 'Estimated savings',
      value: money(savings),
      icon: Wallet,
      color: 'mint',
    },
    {
      title: 'Offers joined',
      value: m.joinedOffers.length,
      icon: Tag,
      color: 'blue',
    },
    {
      title: 'Active buying groups',
      value: groups.length,
      icon: Users,
      color: 'violet',
    },
    {
      title: 'Successful matches',
      value: matchedOffers.length,
      icon: CircleCheck,
      color: 'amber',
    },
  ]
  return (
    <>
      <Heading
        kicker="Your marketplace"
        title={'Good ' + time + ', ' + user.name.split(' ')[0]}
        sub="Your shared deals, buying groups and community activity in one place."
      />
      <div className="bt-stats">
        {stats.map((s) => (
          <div className="bt-stat" key={s.title}>
            <span className={'bt-stat-icon ' + s.color}>
              <s.icon size={19} />
            </span>
            <strong>{s.value}</strong>
            <small>{s.title}</small>
          </div>
        ))}
      </div>
      <p className="bt-stat-note">
        A successful match is a split offer you joined that filled all buyer
        spots.
      </p>
      <div className="bt-quick">
        <Link to="/dashboard/offers">
          <Compass size={18} />
          Browse offers
        </Link>
        <Link to="/dashboard/offers/new">
          <Plus size={18} />
          Create split offer
        </Link>
        <Link to="/dashboard/groups/new">
          <Users size={18} />
          Start buying group
        </Link>
        <Link to="/dashboard/matches">
          <Sparkles size={18} />
          Find matching buyers
        </Link>
      </div>
      <Section title="Recommended for you" link="/dashboard/offers">
        {offerMatches.length ? (
          <div className="bt-grid">
            {offerMatches.slice(0, 3).map((x) => (
              <ListingCard kind="offer" item={x.listing} key={x.listing.id} />
            ))}
          </div>
        ) : (
          <Empty
            title="Discover your first offer"
            action={
              <Link className="bt-btn" to="/dashboard/offers">
                Browse split offers
              </Link>
            }
          >
            Set your interests in Profile to personalize these recommendations.
          </Empty>
        )}
      </Section>
      <Section title="Buying groups to explore" link="/dashboard/groups">
        {groupMatches.length ? (
          <div className="bt-grid">
            {groupMatches.slice(0, 3).map((x) => (
              <ListingCard kind="group" item={x.listing} key={x.listing.id} />
            ))}
          </div>
        ) : (
          <Empty
            title="No recommended groups yet"
            action={
              <Link className="bt-btn" to="/dashboard/groups/new">
                Start a buying group
              </Link>
            }
          />
        )}
      </Section>
      <div className="bt-over-columns">
        <section className="bt-panel">
          <h2>
            <MapPin size={18} />
            Offers in {user.city}
          </h2>
          {nearby.slice(0, 3).map((o) => (
            <MiniListing item={o} key={o.id} />
          ))}
          {!nearby.length && <p>No open split offers in this city yet.</p>}
        </section>
        <section className="bt-panel">
          <h2>
            <Layers size={18} />
            My active groups
          </h2>
          {groups.slice(0, 3).map((g) => (
            <MiniListing item={g} key={g.id} />
          ))}
          {!groups.length && (
            <p>Join a buying group to follow its progress here.</p>
          )}
          <Link className="bt-text" to="/dashboard/my-groups">
            My groups <ArrowRight size={14} />
          </Link>
        </section>
        <section className="bt-panel">
          <h2>
            <Sparkles size={18} />
            Recent matches
          </h2>
          {matchedOffers
            .slice()
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
            .slice(0, 3)
            .map((o) => (
              <MiniListing key={o.id} item={o} />
            ))}
          {!matchedOffers.length && (
            <p>
              When an offer you joined fills all its spots, your match appears
              here.
            </p>
          )}
        </section>
        <section className="bt-panel">
          <h2>
            <MessagesSquare size={18} />
            Recent messages
          </h2>
          {messages.map((x) => (
            <Link
              className="bt-mini-listing"
              key={x.id}
              to={'/dashboard/messages?conversation=' + x.conversationId}
            >
              <span>
                <strong>
                  {m.profiles.find((p) => p.id === x.senderId)?.name ||
                    'Community member'}
                </strong>
                <small>{x.body || 'Attachment'}</small>
              </span>
              <ChevronRight size={15} />
            </Link>
          ))}
          {!messages.length && (
            <p>
              Your conversations will appear here after you start messaging.
            </p>
          )}
        </section>
      </div>
      <section className="bt-panel">
        <h2>
          <Activity size={18} />
          Activity timeline
        </h2>
        {activities.length ? (
          activities.map((a) => (
            <div className="bt-person" key={a.id}>
              <CheckActivity />
              <div>
                <strong>{a.body}</strong>
                <small>{niceDate(a.createdAt)}</small>
              </div>
            </div>
          ))
        ) : (
          <p>No activity yet. Discover a deal to get started.</p>
        )}
      </section>
    </>
  )
}
function CheckActivity() {
  return (
    <span className="bt-mini-icon">
      <CircleCheck size={17} />
    </span>
  )
}
export function Matches() {
  const m = useMarket(),
    p = m.user!,
    [prefs, setPrefs] = useState<MatchPreference>({
      city: p.city,
      interests: p.interests,
    }),
    [tab, setTab] = useState<'offer' | 'group'>('group'),
    [show, setShow] = useState(false)
  const lst: (Offer | Group)[] = tab === 'group' ? m.groups : m.offers
  const matches = matchListings(
    lst.filter((i) => i.ownerId !== p.id),
    prefs,
  )
  const update = (
    name: keyof MatchPreference,
    value: string | number | undefined,
  ) => setPrefs((prev) => ({ ...prev, [name]: value || undefined }))
  return (
    <>
      <Heading
        kicker="Discovery"
        title="My matches"
        sub="See available listings that fit your product, location, budget and purchase preferences."
        action={
          <button
            className="bt-btn"
            aria-expanded={show}
            onClick={() => setShow(!show)}
          >
            <SlidersHorizontal size={16} />
            Matching preferences
          </button>
        }
      />
      {show && (
        <section className="bt-filterbox">
          <div className="bt-formgrid">
            <Field label="Category">
              <select
                value={prefs.category || ''}
                onChange={(e) => update('category', e.target.value)}
              >
                <option value="">Any category</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="City">
              <select
                value={prefs.city || ''}
                onChange={(e) => update('city', e.target.value)}
              >
                <option value="">Any city</option>
                {cities.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            {(
              [
                'product',
                'brand',
                ...(tab === 'group' ? ['variant', 'fuel', 'transmission'] : []),
              ] as const
            ).map((k) => (
              <Field label={k[0].toUpperCase() + k.slice(1)} key={k}>
                <input
                  value={String(prefs[k as keyof MatchPreference] || '')}
                  onChange={(e) =>
                    update(k as keyof MatchPreference, e.target.value)
                  }
                />
              </Field>
            ))}
            <Field label="Budget (₹)">
              <input
                type="number"
                min={1}
                value={prefs.budget || ''}
                onChange={(e) => update('budget', Number(e.target.value))}
              />
            </Field>
            <Field label="Purchase within (days)">
              <input
                type="number"
                min={1}
                value={prefs.windowDays || ''}
                onChange={(e) => update('windowDays', Number(e.target.value))}
              />
            </Field>
            {tab === 'offer' && (
              <Field label="Units needed">
                <input
                  type="number"
                  min={1}
                  value={prefs.quantity || ''}
                  onChange={(e) => update('quantity', Number(e.target.value))}
                />
              </Field>
            )}
          </div>
        </section>
      )}
      <div className="bt-tabs">
        <button
          className={tab === 'group' ? 'active' : ''}
          onClick={() => {
            setTab('group')
            setPrefs((x) => ({ ...x, quantity: undefined }))
          }}
        >
          Buying groups
        </button>
        <button
          className={tab === 'offer' ? 'active' : ''}
          onClick={() => {
            setTab('offer')
            setPrefs((x) => ({
              ...x,
              variant: undefined,
              fuel: undefined,
              transmission: undefined,
            }))
          }}
        >
          Split offers
        </button>
      </div>
      <p className="bt-sub">
        Recommendations use weighted rules. Each score reflects the preferences
        available for this search.
      </p>
      {matches.length ? (
        <div className="bt-grid">
          {matches.map(({ listing, score, reasons }) => (
            <div className="bt-match" key={listing.id}>
              <ListingCard item={listing} kind={tab} />
              <div className="bt-match-reasons">
                <strong>
                  <BadgeIndianRupee size={14} />
                  {score}% match
                </strong>
                <p>{reasons.join(' · ')}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="No compatible listings"
          action={
            <button className="bt-btn" onClick={() => setShow(true)}>
              <Search size={15} />
              Change preferences
            </button>
          }
        >
          Try a broader product name or a different category.
        </Empty>
      )}
    </>
  )
}
