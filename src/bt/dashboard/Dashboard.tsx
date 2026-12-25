import { useEffect, useRef, useState } from 'react'
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from '@/bt/router'
import {
  Bell,
  Bookmark,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Compass,
  Grid2X2,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings as SettingsIcon,
  Shield,
  Sparkles,
  Tag,
  UserRound,
  Users,
} from 'lucide-react'
import Brand from '../components/Brand'
import { RequireAuth } from '../auth/Auth'
import { useSignOut } from '../auth/useSignOut'
import { MarketplaceSearch, PostChoice } from '../components/MarketplaceDialogs'
import { travelQuery } from '../rooms/search'
import { api, cities, useMarket } from '../data'
import { Marketplace } from './Marketplace'
import { Details } from './Details'
import { OfferChatEntry } from './OfferChatEntry'
import { Wizard } from './Wizard'
import { Overview, Matches } from './Overview'
import { MyOffers } from './MyOffers'
import { Messages, unreadMessages } from './Messages'
import { Notifications, Profile, Settings } from './Account'
import { Dialog, Empty, Feedback, Field, Initials, useTask } from './ui'
import './dashboard.css'

const menuSections = [
  {
    label: 'Marketplace',
    items: [
      ['', 'Overview', LayoutDashboard],
      ['offers', 'Discover offers', Compass],
      ['groups', 'Group buying', Users],
    ],
  },
  {
    label: 'My activity',
    items: [
      ['my-offers', 'My offers', Tag],
      ['my-groups', 'My groups', Layers],
      ['matches', 'My matches', Sparkles],
      ['messages', 'Messages', MessageSquare],
      ['saved', 'Saved', Bookmark],
      ['notifications', 'Notifications', Bell],
    ],
  },
  {
    label: 'Account',
    items: [
      ['profile', 'Profile', UserRound],
      ['settings', 'Settings', SettingsIcon],
    ],
  },
] as const
function catalogRoutes(pathname: string) {
  return [
    <Route key="offers" path="offers" element={<Marketplace kind="offer" key="offers" />} />,
    <Route key="groups" path="groups" element={<Marketplace kind="group" key="groups" />} />,
    <Route key="offer" path="offers/:id" element={<Details kind="offer" key={pathname} />} />,
    <Route key="group" path="groups/:id" element={<Details kind="group" key={pathname} />} />,
  ]
}

function GuestCatalog() {
  const { pathname, search } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  // "new" is a private form, even though it also matches the :id pattern.
  const login = <RequireAuth>{null}</RequireAuth>
  return (
    <>
      <header className="bt-guest-header">
        <div>
          <Link to="/" aria-label="Dealationship home"><Brand /></Link>
          <nav aria-label="Browse marketplace">
            <NavLink to="/dashboard/offers">Split offers</NavLink>
            <NavLink to="/dashboard/groups">Group buys</NavLink>
          </nav>
          <Link className="bt-btn bt-primary" to={'/login?next=' + encodeURIComponent(pathname + search)}>Sign in</Link>
        </div>
      </header>
      <main className="bt-main">
        <Routes>
          <Route path="offers/new" element={login} />
          <Route path="groups/new" element={login} />
          {catalogRoutes(pathname)}
          <Route path="*" element={login} />
        </Routes>
      </main>
    </>
  )
}

function Workspace() {
  const signOut = useSignOut()
  const m = useMarket(),
    u = m.user,
    nav = useNavigate(),
    loc = useLocation(),
    { run, busy } = useTask()
  const [drawer, setDrawer] = useState(false),
    [picker, setPicker] = useState(false),
    [city, setCity] = useState(u?.city || 'Hyderabad')
  const [query, setQuery] = useState(''),
    main = useRef<HTMLElement>(null)
  const [globalSearch,setGlobalSearch]=useState<string|null>(null),[postOpen,setPostOpen]=useState(false)
  const unread = m.notifications.filter(
      (n) => n.userId === u?.id && !n.read,
    ).length,
    unreadChat = m.conversations.reduce(
      (sum, c) => sum + unreadMessages(m, c.id),
      0,
    )
  useEffect(() => {
    setDrawer(false)
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [loc.pathname])
  if (!u) return null
  const badge = (path: string) =>
    path === 'messages' ? unreadChat : path === 'notifications' ? unread : 0
  const menu = (
    <>
      {menuSections.map((s) => (
        <div className="bt-nav-section" key={s.label}>
          <span>{s.label}</span>
          {s.items.map(([path, label, Icon]) => (
            <NavLink
              end={path === ''}
              key={label}
              className={({ isActive }) =>
                'bt-nav-item' + (isActive ? ' active' : '')
              }
              to={'/dashboard' + (path ? '/' + path : '')}
            >
              <Icon size={18} />
              {label}
              {badge(path) > 0 && (
                <b>{badge(path) > 99 ? '99+' : badge(path)}</b>
              )}
            </NavLink>
          ))}
        </div>
      ))}
      {m.isAdmin && (
        <Link className="bt-nav-item" to="/admin">
          <Shield size={17} />
          Administration
        </Link>
      )}
      <button
        type="button"
        disabled={busy}
        className="bt-nav-item"
        onClick={() =>
          void run(async () => {
            await signOut()
          })
        }
      >
        <LogOut size={17} />
        Log out
      </button>
    </>
  )
  const trail = loc.pathname.split('/').filter(Boolean).slice(1),
    label =
      menuSections
        .flatMap((s) => [...s.items])
        .find(([key]) => key === trail[0])?.[1] || 'Overview'
  const navCity = () => {
    setCity(u.city)
    setPicker(true)
  }
  return (
    <>
      <a className="bt-skip" href="#bt-main">
        Skip to dashboard content
      </a>
      <aside className="bt-sidebar">
        <Link aria-label="Dealationship home" className="bt-brand-link" to="/">
          <Brand />
        </Link>
        <nav aria-label="Dashboard navigation">{menu}</nav>
        <Link className="bt-side-account" to="/dashboard/profile">
          <Initials small name={u.name} />
          <span>
            <strong>{u.name}</strong>
            <small>{u.city}</small>
          </span>
          <ChevronRight size={15} />
        </Link>
      </aside>
      <div className="bt-workarea">
        <header className="bt-workbar">
          <button
            type="button"
            className="bt-icon bt-menu-toggle"
            aria-label="Open dashboard menu"
            onClick={() => setDrawer(true)}
          >
            <Menu size={21} />
          </button>
          <Link className="bt-mobile-brand" to="/">
            <Brand />
          </Link>
          <div className="bt-breadcrumb">
            <Home size={16} />
            <ChevronRight size={13} />
            {label}
            {trail[1] && (
              <>
                <ChevronRight size={13} />
                {trail[1] === 'new' ? 'Create' : trail[1] === 'listings' ? 'Active listings' : 'Details'}
              </>
            )}
          </div>
          <form
            className="bt-top-search"
            onSubmit={(e) => {
              e.preventDefault()
              if (travelQuery(query)) nav('/travel')
              else if (query.trim()) setGlobalSearch(query.trim())
            }}
          >
            <Search size={15} />
            <input
              aria-label="Search Dealationship"
              placeholder="Search marketplace"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          <button className="bt-small-global-search" aria-label="Search Dealationship" onClick={()=>setGlobalSearch('')}><Search size={18}/></button>
          <button className="bt-global-post" aria-label="Create a post" onClick={()=>setPostOpen(true)}><Plus size={17}/><span>Create post</span></button>
          <Link className="bt-bell" to="/dashboard/saved" aria-label="View saved items" title="Saved items"><Bookmark size={19} /></Link>
          <button className="bt-city" onClick={navCity} aria-label={'Change city, currently ' + u.city}>
            <MapPin size={15} />
            <span>{u.city}</span>
            <ChevronDown size={13} />
          </button>
          <Link
            className="bt-bell"
            to="/dashboard/notifications"
            aria-label={unread + ' unread notifications'}
          >
            <Bell size={19} />
            {unread > 0 && <i />}
          </Link>
          <Link aria-label="My profile" to="/dashboard/profile">
            <Initials small name={u.name} />
          </Link>
        </header>
        <main id="bt-main" className="bt-main" ref={main} tabIndex={-1}>
          {m.mode === 'demo' && (
            <div className="bt-mode">
              <span />
              Demo workspace <i>·</i> Fictional marketplace data
            </div>
          )}
          <Routes>
            <Route index element={<Overview />} />
            <Route
              path="offers/new"
              element={<Wizard key="offer-wizard" kind="offer" />}
            />
            <Route
              path="groups/new"
              element={<Wizard key="group-wizard" kind="group" />}
            />
            {catalogRoutes(loc.pathname)}
            <Route path="offers/:id/chat" element={<OfferChatEntry />} />
            <Route path="my-offers" element={<MyOffers />} />
            <Route
              path="my-offers/listings"
              element={<Marketplace kind="offer" view="mine" key="my-offers" />}
            />
            <Route
              path="my-groups"
              element={<Marketplace kind="group" view="mine" key="my-groups" />}
            />
            <Route
              path="saved"
              element={<Marketplace kind="offer" view="saved" key="saved" />}
            />
            <Route path="matches" element={<Matches />} />
            <Route path="messages" element={<Messages />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="profile" element={<Profile />} />
            <Route path="settings" element={<Settings />} />
            <Route
              path="*"
              element={
                <Empty
                  title="Page not found"
                  action={
                    <Link className="bt-btn" to="/dashboard">
                      Return to overview
                    </Link>
                  }
                />
              }
            />
          </Routes>
        </main>
        <footer className="bt-work-footer">
          <span>Dealationship</span>
          <Link to="/#faq">
            <CircleHelp size={14} /> Help &amp; FAQ
          </Link>
        </footer>
      </div>
      <nav className="bt-bottomnav" aria-label="Mobile dashboard navigation">
        {[
          ['/dashboard', 'Home', Grid2X2],
          ['/dashboard/offers', 'Offers', Compass],
          ['/dashboard/groups', 'Groups', Users],
          ['/dashboard/saved', 'Saved', Bookmark],
          ['/dashboard/messages', 'Inbox', MessageSquare],
        ].map(([href, title, Icon]) => {
          const NavIcon = Icon as typeof Plus
          return (
            <NavLink
              key={String(href)}
              end={href === '/dashboard'}
              to={String(href)}
            >
              <NavIcon size={18} />
              {String(title)}
              {href === '/dashboard/messages' && unreadChat > 0 && (
                <b className="bt-inbox-count" aria-label={unreadChat + ' unread messages'}>
                  {unreadChat > 99 ? '99+' : unreadChat}
                </b>
              )}
            </NavLink>
          )
        })}
      </nav>
      {drawer && (
        <Dialog title="Dashboard menu" close={() => setDrawer(false)}>
          <nav
            className="bt-mobile-nav"
            aria-label="All dashboard links"
            onClick={() => setDrawer(false)}
          >
            {menu}
          </nav>
        </Dialog>
      )}
      {globalSearch!==null&&<MarketplaceSearch initial={globalSearch} close={()=>setGlobalSearch(null)}/>}
      {postOpen&&<PostChoice close={()=>setPostOpen(false)}/>}
      {picker && (
        <Dialog title="Change city" close={() => setPicker(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (
                await run(
                  () => api.updateProfile({ city }),
                  'Discovery city updated',
                )
              ) {
                setPicker(false)
                if (
                  ['/dashboard/offers', '/dashboard/groups'].includes(
                    loc.pathname,
                  )
                ) {
                  const filters = new URLSearchParams(loc.search)
                  filters.set('city', city)
                  nav(loc.pathname + '?' + filters.toString(), {
                    replace: true,
                  })
                }
              }
            }}
          >
            <Field label="Discovery city">
              <select value={city} onChange={(e) => setCity(e.target.value)}>
                {Array.from(new Set([...cities, u.city])).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <button disabled={busy} className="bt-btn bt-primary">
              Update city
            </button>
          </form>
        </Dialog>
      )}
    </>
  )
}
export default function Dashboard() {
  const { ready, error, user } = useMarket()
  return (
    <div className="bt-dashboard">
      <Feedback>
        {ready && !error && !user
          ? <GuestCatalog />
          : <RequireAuth><Workspace /></RequireAuth>}
      </Feedback>
    </div>
  )
}
