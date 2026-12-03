import { useEffect, useRef, useState } from 'react'
import {
  Link,
  NavLink,
  useLocation,
  Navigate,
} from '@/bt/router'
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CarFront,
  ChartNoAxesCombined,
  CheckCircle,
  Flag,
  LayoutDashboard,
  Layers3,
  LogOut,
  Menu,
  Plus,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  UsersRound,
  X,
} from 'lucide-react'
import Brand from '../components/Brand'
import { RequireAuth } from '../auth/Auth'
import { useSignOut } from '../auth/useSignOut'
import { useMarket } from '../data/core'
import { Analytics, Audit } from './Analytics'
import { Cars } from './Cars'
import { TravelAdmin } from '../travel/TravelAdmin'
import { RoomAdmin } from '../rooms/RoomAdmin'
import { dealerTask, MutationDialog, quoteTask, type Task } from './Dialogs'
import { Registry, type Section } from './Registry'
import './admin.css'

const navigation = [
  {
    slug: '',
    label: 'Overview',
    icon: LayoutDashboard,
    title: 'Operations overview',
    detail: 'Monitor buyer activity and the work that needs your attention.',
  },
  {
    slug: 'cars',
    label: 'Cars',
    icon: CarFront,
    title: 'Car management',
    detail: 'Manage car buying groups, buyer participation and dealer quotations.',
  },
  {
    slug: 'rooms', label: 'Room Sharing', icon: Building2,
    title: 'Room Sharing', detail: 'Review room listings, reports and marketplace activity.',
  },
  {
    slug: 'travel', label: 'Travel waitlist', icon: UsersRound,
    title: 'Travel & Tourism', detail: 'Manage early access registrations and notification consent.',
  },
  {
    slug: 'users',
    label: 'Buyers',
    icon: UsersRound,
    title: 'Buyer management',
    detail: 'Review buyer profiles, reports and account access.',
  },
  {
    slug: 'offers',
    label: 'Split offers',
    icon: ShoppingBag,
    title: 'Offer moderation',
    detail: 'Review marketplace offers, participation and reported listings.',
  },
  {
    slug: 'groups',
    label: 'Buying groups',
    icon: Layers3,
    title: 'Group management',
    detail: 'Inspect group participation, status and buying preferences.',
  },
  {
    slug: 'dealers',
    label: 'Dealerships',
    icon: Building2,
    title: 'Dealers and quotations',
    detail: 'Manage dealership verification and written seller quotations.',
  },
  {
    slug: 'reports',
    label: 'Reports',
    icon: Flag,
    title: 'Community reports',
    detail: 'Review reported activity and record a moderation decision.',
  },
  {
    slug: 'analytics',
    label: 'Analytics',
    icon: ChartNoAxesCombined,
    title: 'Marketplace analytics',
    detail: 'Explore growth, category demand and activity across cities.',
  },
  {
    slug: 'settings',
    label: 'Settings',
    icon: Settings2,
    title: 'Workspace settings',
    detail:
      'Inspect operating mode, access permissions and the moderation audit trail.',
  },
]
function Console() {
  const signOut = useSignOut()
  const m = useMarket(),
    loc = useLocation(),
    slug = loc.pathname.replace(/^\/admin\/?/, '').replace(/\/$/, ''),
    current = navigation.find((n) => n.slug === slug)
  const [action, setAction] = useState<Task | null>(null),
    [tab, setTab] = useState<'dealers' | 'quotes'>('dealers'),
    [notice, setNotice] = useState(''),
    [problem, setProblem] = useState('')
  const menu = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    menu.current?.close()
    setAction(null)
    setNotice('')
    setProblem('')
  }, [loc.pathname])
  if (!m.isAdmin)
    return (
      <main className="ba-access">
        <ShieldCheck size={32} />
        <h1>Administrator access required</h1>
        <p>Sign in with an authorized marketplace operations account.</p>
        <Link
          className="ba-primary"
          to={'/login?next=' + encodeURIComponent(loc.pathname + loc.search)}
        >
          Sign in with another account
        </Link>
        <Link className="ba-secondary" to="/dashboard">
          Return to dashboard
        </Link>
      </main>
    )
  if (!current)
    return /^\/admin(\/|$)/.test(loc.pathname) ? <Navigate to="/admin" replace /> : null
  const links = (
    <nav aria-label="Operations navigation">
      {navigation.map((n) => (
        <NavLink
          key={n.slug}
          end
          to={'/admin' + (n.slug ? '/' + n.slug : '')}
          onClick={() => menu.current?.close()}
          className={({ isActive }) => (isActive ? 'active' : '')}
        >
          <n.icon size={18} />
          {n.label}
        </NavLink>
      ))}
    </nav>
  )
  const adminName = m.user?.name || 'Administrator'
  const sidebar = (
    <>
      <Link to="/" className="ad-brand">
        <Brand />
      </Link>
      <div className="ad-context">
        <ShieldCheck size={16} /> Administration
      </div>
      {links}
      <div className="ad-sidebar-bottom">
        <Link to="/dashboard">
          <ArrowLeft size={16} /> Buyer dashboard
        </Link>
        <button
          onClick={async () => {
            try {
              await signOut()
            } catch (e) {
              setProblem(e instanceof Error ? e.message : 'Sign-out failed.')
            }
          }}
        >
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </>
  )
  return (
    <main className="bt-admin">
      <aside className="ad-sidebar">{sidebar}</aside>
      <dialog ref={menu} className="ad-menu">
        <button
          className="ad-icon-btn ad-menu-x"
          aria-label="Close navigation"
          onClick={() => menu.current?.close()}
        >
          <X size={18} />
        </button>
        {sidebar}
      </dialog>
      <div className="ad-body">
        <header className="ad-top">
          <button
            className="ad-icon-btn ad-mobile-toggle"
            aria-label="Open operations navigation"
            onClick={() => menu.current?.showModal()}
          >
            <Menu size={20} />
          </button>
          <span>
            <ShieldCheck size={16} /> Operations workspace
          </span>
          <div>
            <span className="ad-mode">
              <i />
              {m.mode === 'demo' ? 'Demo workspace' : 'Live workspace'}
            </span>
            <b className="ad-avatar" title={adminName}>
              {adminName
                .split(' ')
                .map((s) => s[0])
                .slice(0, 2)
                .join('')}
            </b>
          </div>
        </header>
        <section className="ad-content">
          <div className="ad-heading">
            <div>
              <h1>{current.title}</h1>
              <p>{current.detail}</p>
            </div>
            {slug === 'groups' && (
              <Link className="ad-btn ad-primary" to="/dashboard/groups/new">
                <Plus size={16} /> Create buying group
              </Link>
            )}
            {slug === 'dealers' && (
              <button
                className="ad-btn ad-primary"
                onClick={() =>
                  setAction(tab === 'quotes' ? quoteTask(m) : dealerTask())
                }
              >
                <Plus size={16} />
                {tab === 'quotes' ? 'Record quotation' : 'Add dealership'}
              </button>
            )}
          </div>
          {notice && (
            <div className="ad-notice" role="status">
              <CheckCircle size={16} />
              {notice}
              <button
                aria-label="Dismiss notification"
                onClick={() => setNotice('')}
              >
                <X size={15} />
              </button>
            </div>
          )}
          {problem && (
            <p className="ad-error" role="alert">
              {problem}
            </p>
          )}
          {slug === '' || slug === 'analytics' ? (
            <Analytics market={m} detail={slug === 'analytics'} />
          ) : slug === 'cars' ? (
            <Cars market={m} onTask={setAction} />
          ) : slug === 'rooms' ? (
            <RoomAdmin />
          ) : slug === 'travel' ? (
            <TravelAdmin />
          ) : slug === 'settings' ? (
            <>
              <section className="ad-card">
                <div className="ad-card-head">
                  <h2>Workspace access</h2>
                  <ShieldCheck size={18} />
                </div>
                <dl className="ad-fields">
                  <div>
                    <dt>Operating mode</dt>
                    <dd>
                      {m.mode === 'demo'
                        ? 'Local demo with fictional accounts and records'
                        : 'Supabase-backed marketplace'}
                    </dd>
                  </div>
                  <div>
                    <dt>Authorized role</dt>
                    <dd>Administrator</dd>
                  </div>
                  <div>
                    <dt>Signed in as</dt>
                    <dd>{adminName}</dd>
                  </div>
                  <div>
                    <dt>Moderation history</dt>
                    <dd>{m.auditLogs.length} recorded actions</dd>
                  </div>
                </dl>
                <Link className="ad-btn" to="/dashboard/settings">
                  Manage my account <ArrowUpRight size={14} />
                </Link>
              </section>
              <Audit market={m} limit={80} />
            </>
          ) : (
            <>
              {slug === 'dealers' && (
                <div className="ad-tabs">
                  <button
                    aria-pressed={tab === 'dealers'}
                    onClick={() => setTab('dealers')}
                  >
                    Dealerships ({m.dealers.length})
                  </button>
                  <button
                    aria-pressed={tab === 'quotes'}
                    onClick={() => setTab('quotes')}
                  >
                    Quotations ({m.quotes.length})
                  </button>
                </div>
              )}
              <Registry
                key={slug + tab}
                section={slug === 'dealers' ? tab : (slug as Section)}
                market={m}
                onTask={setAction}
              />
            </>
          )}
          <footer className="ad-footer">
            <Activity size={14} />
            {m.mode === 'demo'
              ? 'Fictional demo data · changes are saved in this browser.'
              : 'Access and moderation decisions are enforced by the database.'}
          </footer>
        </section>
      </div>
      {action && (
        <MutationDialog
          key={action.action + (action.id || '')}
          task={action}
          market={m}
          onClose={() => setAction(null)}
          onDone={(message) => {
            setAction(null)
            setNotice(message)
          }}
        />
      )}
    </main>
  )
}
export default function Admin() {
  return (
    <RequireAuth>
      <Console />
    </RequireAuth>
  )
}
