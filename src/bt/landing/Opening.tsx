import { useEffect, useRef, useState } from 'react'
import { Link } from '@/bt/router'
import { animate, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CarFront,
  BedDouble,
  ChevronDown,
  ChevronRight,
  CirclePlay,
  GitMerge,
  HandCoins,
  MapPin,
  Menu,
  Mountain,
  Search,
  Plus,
  ShoppingBag,
  Tag,
  UsersRound,
} from 'lucide-react'
import { calculateSavings, money, useMarket } from '../data'
import Brand from '../components/Brand'
import { Dialog } from '../components/ui/Dialog'
import { MarketplaceSearch, PostChoice } from '../components/MarketplaceDialogs'
import { Avatars, catalog, image, Progress } from './common'
const nav = [
  ['Home', '#top'],
  ['Explore Deals', '#deals'],
  ['Group Buying', '#group-buying'],
  ['Room Sharing', '/rooms'],
  ['Messages', '/dashboard/messages'],
]
export function Navigation() {
  const [open, setOpen] = useState(false),
    [scrolled, setScrolled] = useState(false),
    [active, setActive] = useState('#top')
  const { user } = useMarket()
  const [searchOpen, setSearchOpen] = useState(false),
    [postOpen, setPostOpen] = useState(false)
  useEffect(() => {
    const changed = () => {
      setScrolled(window.scrollY > 12)
      let link = '#top'
      for (const [, id] of nav) {
        if (!id.startsWith('#')) continue
        const el = document.getElementById(id.slice(1))
        if (el && el.getBoundingClientRect().top <= 160) link = id
      }
      setActive(link)
    }
    changed()
    window.addEventListener('scroll', changed, { passive: true })
    return () => window.removeEventListener('scroll', changed)
  }, [])
  return (
    <header className={'bt-header' + (scrolled ? ' scrolled' : '')}>
      <div className="bt-home-wrap bt-header-inner">
        <a href="#top" aria-label="Dealationship home">
          <Brand />
        </a>
        <nav className="bt-desktop-nav" aria-label="Main navigation">
          {nav.map(([label, url]) =>
            url.startsWith('/') ? (
              <Link key={url} to={url}>
                {label}
              </Link>
            ) : (
              <a key={url} className={active === url ? 'active' : ''} href={url}>
                {label}
              </a>
            ),
          )}
          {!user && <Link to="/dashboard">Dashboard</Link>}
        </nav>
        <div className="bt-nav-actions">
          {user && <Link className="bt-market-trigger" to="/dashboard/saved" aria-label="View saved items" title="Saved items"><Bookmark size={19} /></Link>}
          <button
            className="bt-market-trigger"
            aria-label="Search Dealationship"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={19} />
          </button>
          {user ? (
            <Link className="bt-btn" to="/dashboard">
              Dashboard <ArrowRight />
            </Link>
          ) : (
            <>
              <Link className="bt-login" to="/login">
                Log in
              </Link>
              <Link className="bt-btn" to="/signup">
                Get Started <ArrowRight />
              </Link>
            </>
          )}
          <button className="bt-menu" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <Menu />
          </button>
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen} title="Dealationship" drawer>
        <nav className="bt-home-mobile-nav" aria-label="Mobile navigation">
          {nav
            .concat([
              ['Saved', '/dashboard/saved'],
              ['How It Works', '#how-it-works'],
              ['Categories', '#categories'],
              ['FAQ', '#faq'],
            ])
            .map(([label, url]) =>
              url.startsWith('/') ? (
                <Link key={url} to={url} onClick={() => setOpen(false)}>
                  {label}
                  <ChevronRight size={16} />
                </Link>
              ) : (
                <a key={url} href={url} onClick={() => setOpen(false)}>
                  {label}
                  <ChevronRight size={16} />
                </a>
              ),
            )}
          <button
            className="bt-mobile-post"
            onClick={() => {
              setOpen(false)
              setPostOpen(true)
            }}
          >
            <Plus size={16} />
            Create a post
          </button>
          <Link to="/dashboard">
            Dashboard
            <ArrowRight size={16} />
          </Link>
        </nav>
      </Dialog>
      {searchOpen && <MarketplaceSearch close={() => setSearchOpen(false)} />}
      {postOpen && <PostChoice close={() => setPostOpen(false)} />}
    </header>
  )
}
export function Hero({ city, chooseCity }: { city: string; chooseCity: () => void }) {
  const { mode, offers, groups } = useMarket()
  const o =
      offers.find((o) => ['Open', 'Full'].includes(o.status) && o.title.includes('Nike') && o.city === city) ||
      offers.find((o) => ['Open', 'Full'].includes(o.status) && o.city === city),
    g = groups.find((g) => g.category === 'Cars' && g.city === city)
  return (
    <section className="bt-hero" aria-labelledby="hero-title">
      <div className="bt-home-wrap bt-hero-grid">
        <div className="bt-hero-copy">
          <button className="bt-location-pill" onClick={chooseCity}>
            <MapPin size={15} />
            <span>
              Discover savings near <b>{city}</b>
            </span>
            <ChevronDown size={14} />
          </button>
          <h1 id="hero-title">
            Why pay more
            <br />
            when we can
            <br />
            <em>buy together?</em>
          </h1>
          <p className="bt-hero-lead">Your wallet deserves a better relationship.</p>
          <p>
            Join nearby shoppers, split amazing offers, and unlock better deals on everything from
            everyday essentials to your dream car.
          </p>
          <div className="bt-hero-actions">
            <a className="bt-btn" href="#deals">
              Explore Offers <ArrowRight />
            </a>
            <Link className="bt-btn outline" to="/dashboard/groups/new">
              <UsersRound />
              Start a Buying Group
            </Link>
          </div>
          <a className="bt-how-link" href="#how-it-works">
            <CirclePlay size={17} />
            See how it works
          </a>
        </div>
        <div className="bt-stage">
          <div className="bt-stage-photo">
            <img
              src={image('hero')}
              srcSet="/images/hero-480.webp 480w, /images/hero-800.webp 800w, /images/hero.webp 1400w"
              sizes="(max-width: 700px) 90vw, (max-width: 1500px) 46vw, 680px"
              width="1400"
              height="933"
              fetchPriority="high"
              alt="Silver SUV, coral running shoe and a teal shopping bag on studio display stands"
            />
          </div>
          <div className="bt-stage-dots" aria-hidden="true" />
          <span className="bt-spark a" aria-hidden="true">
            ✦
          </span>
          <span className="bt-spark b" aria-hidden="true">
            ✦
          </span>
          {g && (
            <motion.div
              initial={{ y: 6 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.6 }}
              className="bt-group-float"
            >
              <Link to={'/dashboard/groups/' + g.id}>
                <span className="bt-tag blue">
                  <UsersRound size={12} />
                  Buying group
                </span>
                <strong>
                  {g.title} {g.variant}
                </strong>
                <span className="bt-mini-progress">
                  <Avatars count={3} />
                  <small>
                    {g.joined}/{g.capacity} buyers
                  </small>
                </span>
                <Progress value={g.joined} total={g.capacity} />
                <span className="bt-float-foot">
                  Target saving <b>{money(g.targetDiscount)}</b>
                  <ArrowUpRight size={13} />
                </span>
              </Link>
            </motion.div>
          )}
          {o && (
            <motion.div
              className="bt-offer-float"
              initial={{ y: 6 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.55, delay: 0.12 }}
            >
              <Link to={'/dashboard/offers/' + o.id}>
                <span className="bt-mini-photo">
                  <img
                    loading="lazy"
                    fetchPriority="low"
                    src={o.image === image('sneakers') ? image('sneakers-small') : o.image}
                    alt=""
                  />
                </span>
                <span>
                  <small className="bt-green">
                    <span className="bt-dot" />
                    Split offer
                  </small>
                  <strong>{o.title}</strong>
                  <small>
                    {o.offerType} · {o.joined}/{o.capacity} joined
                  </small>
                </span>
              </Link>
            </motion.div>
          )}
          {mode === 'demo' && g && (
            <a className="bt-stage-match" href="#matching">
              <GitMerge size={12} />
              Example buyer match
            </a>
          )}
          <span className="bt-stage-note">
            {mode === 'demo' ? 'Demo marketplace' : 'Illustrative product imagery'}
          </span>
        </div>
      </div>
    </section>
  )
}
function Count({ value, currency = false }: { value: number; currency?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null),
    reduce = useReducedMotion()
  const format = (n: number) =>
    currency
      ? '₹' +
        new Intl.NumberFormat('en-IN', {
          notation: 'compact',
          maximumFractionDigits: 1,
        }).format(n)
      : new Intl.NumberFormat('en-IN').format(n)
  useEffect(() => {
    if (!ref.current || reduce) return
    const knob = animate(0, value, {
      duration: 0.65,
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = format(Math.round(v))
      },
    })
    return () => knob.stop()
  }, [value, reduce, currency])
  return <span ref={ref}>{format(value)}</span>
}
export function Stats() {
  const { profiles, offers, groups, mode } = useMarket()
  const saved = offers
    .filter((o) => o.status === 'Open' || o.status === 'Full')
    .reduce(
      (n, o) =>
        n +
        calculateSavings(o.originalPrice, o.quantity, o.totalPrice, o.capacity)
          .savingsPerParticipant *
          o.joined,
      0,
    )
  const stats = [
    {
      Icon: UsersRound,
      num: profiles.filter((p) => p.status === 'active').length,
      label: 'Active buyers',
      tone: 'blue',
    },
    {
      Icon: GitMerge,
      num: groups.filter((g) => !['Closed', 'Cancelled'].includes(g.status)).length,
      label: 'Buying groups',
      tone: 'teal',
    },
    { Icon: Tag, num: offers.filter((o) => !['Processing', 'Rejected'].includes(o.status)).length, label: 'Offers shared', tone: 'orange' },
    {
      Icon: HandCoins,
      num: saved,
      label: 'Est. community savings',
      tone: 'purple',
    },
  ]
  return (
    <section className="bt-home-stats" aria-label="Marketplace activity">
      <div className="bt-home-wrap bt-stats-grid">
        {stats.map(({ Icon, num, label, tone }, i) => (
          <div className="bt-home-stat" key={label}>
            <span className={'bt-home-stat-icon ' + tone}>
              <Icon size={23} />
            </span>
            <div>
              <strong>
                {mode === 'live' && i === 0 && !profiles.length ? (
                  '—'
                ) : (
                  <Count value={num} currency={i === 3} />
                )}
              </strong>
              <p>{label}</p>
            </div>
          </div>
        ))}
        <span className="bt-stats-note">
          {mode === 'demo' ? 'Demo statistics' : 'Marketplace totals'}
        </span>
      </div>
    </section>
  )
}
export function TwoWays({ city }: { city: string }) {
  const [postOpen, setPostOpen] = useState(false)
  return (
    <section id="how-it-works" className="bt-home-wrap bt-section bt-ways">
      <div className="bt-centered">
        <p className="bt-home-kicker">
          <span />
          How it works
          <span />
        </p>
        <h2>Find your community.</h2>
        <p>Share an offer, team up for a purchase, or find a place to call home.</p>
      </div>
      <div className="bt-way-grid">
        {[
          {
            title: 'Split an offer',
            Icon: ShoppingBag,
            body: 'Found a Buy 1 Get 1 offer but only need one? Find someone nearby and split the savings.',
            link: 'Explore split offers',
            to: catalog('offers', city),
            img: 'split-community',
            tone: 'peach',
            alt: 'Two shoppers sharing a sneaker promotion',
          },
          {
            title: 'Buy as a group',
            Icon: CarFront,
            body: 'Planning to buy a car, bike, or appliance? Join other buyers and negotiate a better price together.',
            link: 'Explore buying groups',
            to: catalog('groups', city),
            img: 'group-community',
            tone: 'ice',
            alt: 'A group of buyers meeting beside a compact SUV',
          },
          {
            title: 'Room Sharing',
            Icon: BedDouble,
            body: 'Find compatible roommates and share living expenses.',
            link: 'Explore Rooms',
            to: '/rooms',
            img: '/images/room-sharing-interior.webp',
            tone: 'mint',
            alt: 'A sunlit shared living room',
          },
          {
            title: 'Travel & Tourism',
            Icon: Mountain,
            body: 'Discover a future of shared journeys and smarter travel.',
            link: 'Get Early Access',
            to: '/travel#waitlist',
            img: '/images/travel/zoji-la.jpg',
            tone: 'sand',
            alt: 'A winding road in the Himalayas',
          },
        ].map(({ title, Icon, body, link, to, img, tone, alt }) => (
          <article className={'bt-way ' + tone} key={title}>
            <div className="bt-way-content">
              <span className="bt-way-icon">
                <Icon size={21} />
              </span>
              {tone === 'sand' && <small className="bt-soon-pill">Coming Soon</small>}
              <h3>{title}</h3>
              <p>{body}</p>
              <Link to={to}>
                {link}
                <ArrowRight size={15} />
              </Link>
            </div>
            <img
              src={img.startsWith('/') ? img : image(img)}
              srcSet={
                img.startsWith('/')
                  ? undefined
                  : image(img + '-320') + ' 320w, ' + image(img) + ' 540w'
              }
              sizes="(max-width: 700px) 40vw, 260px"
              loading="lazy"
              alt={alt}
            />
          </article>
        ))}
      </div>
      <div className="bt-create-market-post">
        <button className="bt-btn outline" onClick={() => setPostOpen(true)}>
          <Plus size={16} />
          Create a post
        </button>
      </div>
      {postOpen && <PostChoice close={() => setPostOpen(false)} />}
    </section>
  )
}
