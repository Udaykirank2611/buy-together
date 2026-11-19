import { useQuery } from '@tanstack/react-query'
import { readMatchMetrics } from './metrics'
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from 'recharts'
import {
  ArrowUpRight,
  BadgeIndianRupee,
  Flag,
  Layers3,
  ShoppingBag,
  UsersRound,
} from 'lucide-react'
import { Link } from '@/bt/router'
import type { Market } from '../data/types'

const rupees = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n)
export const dateLabel = (raw: string) =>
  new Date(raw).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
const openReport = (status: string) =>
  ['open', 'pending', 'submitted', 'in review'].includes(status.toLowerCase())
export function Audit({
  market,
  limit = 8,
}: {
  market: Market
  limit?: number
}) {
  const logs = [...market.auditLogs]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
  return (
    <section className="ad-card">
      <div className="ad-card-head">
        <h2>Moderation history</h2>
        <span>{market.auditLogs.length} events</span>
      </div>
      {logs.length ? (
        <ul className="ad-activity">
          {logs.map((l) => (
            <li key={l.id}>
              <span className="ad-dot" />
              <div>
                <strong>{l.action.replace(/([a-z])([A-Z])/g, '$1 $2')}</strong>
                <small>
                  {market.profiles.find((p) => p.id === l.actorId)?.name ||
                    'Administrator'}{' '}
                  · {dateLabel(l.createdAt)}
                </small>
              </div>
              <code title={l.targetId}>{l.targetId?.slice(0, 8)}</code>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ad-empty">
          Moderation actions will appear here with the administrator and date.
        </p>
      )}
    </section>
  )
}
export function Analytics({
  market: m,
  detail = false,
}: {
  market: Market
  detail?: boolean
}) {
  const today = new Date(),
    monthKey = (date: Date) => date.getFullYear() + '-' + date.getMonth()
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - 5 + i, 1),
      k = monthKey(d)
    const count = (rows: { createdAt: string }[]) =>
      rows.filter((r) => monthKey(new Date(r.createdAt)) === k).length
    return {
      month: d.toLocaleString('en-IN', { month: 'short' }),
      Buyers: count(m.profiles),
      Offers: count(m.offers),
      Groups: count(m.groups),
    }
  })
  const estimate = m.offers
    .filter((o) => o.status !== 'Cancelled')
    .reduce(
      (acc, o) =>
        acc +
        (Math.max(0, o.originalPrice * o.quantity - o.totalPrice) * o.joined) /
          o.capacity,
      0,
    )
  const open = m.reports.filter((r) => openReport(r.status)),
    activeOffers = m.offers.filter(
      (o) =>
        ['Open', 'Full'].includes(o.status) && new Date(o.expiresAt) > today,
    )
  const groups = m.groups.filter(
    (g) => !['Closed', 'Cancelled'].includes(g.status),
  )
  const completed = m.profiles.reduce((n, p) => n + p.completed, 0)
  const cityData = Object.entries(
    [...m.offers, ...m.groups].reduce<Record<string, number>>((a, r) => {
      a[r.city] = (a[r.city] || 0) + 1
      return a
    }, {}),
  ).sort((a, b) => b[1] - a[1])
  const categoryData = Object.entries(
    [...m.offers, ...m.groups].reduce<Record<string, number>>((a, r) => {
      a[r.category] = (a[r.category] || 0) + 1
      return a
    }, {}),
  ).sort((a, b) => b[1] - a[1])
  const { data: matches, error: matchError } = useQuery({
    queryKey: [
      'admin-match-metrics',
      m.mode,
      m.user?.id,
      m.groups.length,
      m.offers.length,
      m.groupMembers.length,
      m.offerMembers.length,
    ],
    queryFn: readMatchMetrics,
    staleTime: 15000,
  })
  const stats = [
    {
      label: 'Registered buyers',
      value: m.profiles.length,
      Icon: UsersRound,
      path: 'users',
    },
    {
      label: 'Active offers',
      value: activeOffers.length,
      Icon: ShoppingBag,
      path: 'offers',
    },
    {
      label: 'Active groups',
      value: groups.length,
      Icon: Layers3,
      path: 'groups',
    },
    { label: 'Open reports', value: open.length, Icon: Flag, path: 'reports' },
  ]
  const ranks = (entries: [string, number][]) =>
    entries.length ? (
      <ul className="ad-ranking">
        {entries.slice(0, 8).map(([label, value]) => (
          <li key={label}>
            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
            <i>
              <b style={{ width: (100 * value) / entries[0][1] + '%' }} />
            </i>
          </li>
        ))}
      </ul>
    ) : (
      <p className="ad-empty">No listings recorded yet.</p>
    )
  return (
    <>
      <div className="ad-stats">
        {stats.map(({ label, value, Icon, path }) => (
          <Link to={'/admin/' + path} className="ad-stat" key={path}>
            <span className="ad-stat-icon">
              <Icon size={19} />
            </span>
            <strong>{value.toLocaleString('en-IN')}</strong>
            <span>
              {label}
              <ArrowUpRight size={14} />
            </span>
          </Link>
        ))}
      </div>
      <div className="ad-charts">
        <section className="ad-card">
          <div className="ad-card-head">
            <h2>Marketplace activity</h2>
            <span>Last 6 months</span>
          </div>
          <div className="ad-chart">
            <ResponsiveContainer width="100%" height={220} minWidth={0}>
              <AreaChart
                data={months}
                margin={{ top: 8, left: -20, right: 8, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#e3ebec"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="Offers"
                  stroke="#2864dc"
                  fill="#dce9ff"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="Groups"
                  stroke="#138778"
                  fill="#d5f0e8"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="ad-card ad-savings">
          <div className="ad-stat-icon">
            <BadgeIndianRupee size={20} />
          </div>
          <span>Estimated participant savings</span>
          <strong>{rupees(estimate)}</strong>
          <p>
            Based on joined buyers’ shares of listed offers. Dealer discount
            targets are excluded.
          </p>
          <dl>
            <div>
              <dt>Recommendations sent today</dt>
              <dd>{matches?.today ?? '—'}</dd>
            </div>
            <div>
              <dt>Completed buyer collaborations</dt>
              <dd>{completed}</dd>
            </div>
          </dl>
        </section>
      </div>
      {detail ? (
        <>
          <div className="ad-charts">
            <section className="ad-card">
              <div className="ad-card-head">
                <h2>Monthly buyer growth</h2>
              </div>
              <ResponsiveContainer width="100%" height={205} minWidth={0}>
                <BarChart
                  data={months}
                  margin={{ top: 10, left: -20, right: 8, bottom: 0 }}
                >
                  <CartesianGrid stroke="#e3ebec" vertical={false} />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                    axisLine={false}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="Buyers"
                    fill="#375e74"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </section>
            <section className="ad-card">
              <h2>Match success rate</h2>
              <p className="ad-large">
                {matches?.delivered
                  ? Math.round((matches.joined / matches.delivered) * 100) + '%'
                  : '—'}
              </p>
              <p className="ad-sub">
                {matchError
                  ? 'Match analytics are unavailable.'
                  : matches
                    ? matches.joined +
                      ' of ' +
                      matches.delivered +
                      ' delivered recommendations currently have a joined buyer.'
                    : 'Loading recommendation activity…'}
              </p>
            </section>
          </div>
          <div className="ad-twins">
            <section className="ad-card">
              <h2>Top product categories</h2>
              {ranks(categoryData)}
            </section>
            <section className="ad-card">
              <h2>Listings by city</h2>
              {ranks(cityData)}
            </section>
          </div>
        </>
      ) : (
        <div className="ad-twins">
          <section className="ad-card">
            <div className="ad-card-head">
              <h2>Reports to review</h2>
              <Link to="/admin/reports">
                Open reports <ArrowUpRight size={14} />
              </Link>
            </div>
            {open.length ? (
              <ul className="ad-activity">
                {open.slice(0, 4).map((r) => (
                  <li key={r.id}>
                    <Flag size={16} />
                    <div>
                      <strong>{r.kind} report</strong>
                      <small>{r.reason}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ad-empty">The report queue is clear.</p>
            )}
          </section>
          <Audit market={m} />
        </div>
      )}
    </>
  )
}
