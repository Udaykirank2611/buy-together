import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Link } from '@/bt/router'
import type { Market } from '../data/types'
import { groupQuestions, isVehicleCategory } from '../data/groupCategories'
import { VehicleInterests } from './CarManagementDialogs'
import { dateLabel } from './Analytics'
import { Dialog, type Task } from './Dialogs'
import { ProductImage } from '../dashboard/Marketplace'

export type Section =
  | 'users'
  | 'offers'
  | 'groups'
  | 'dealers'
  | 'reports'
  | 'quotes'
type Row = {
  id: string
  title: string
  sub: string
  status: string
  date: string
  fields: [string, string][]
  href?: string
  actions: Task[]
}
const openReport = (s: string) =>
  ['open', 'pending', 'submitted', 'in review'].includes(s.toLowerCase())
const quoteExpiry = (value: string) =>
  Date.parse(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T23:59:59.999+05:30' : value,
  )
function makeRows(page: Section, m: Market): Row[] {
  const task = (
    action: string,
    id: string,
    title: string,
    description: string,
    danger = false,
  ): Task => ({ action, id, title, description, danger })
  if (page === 'users')
    return m.profiles.map((p) => ({
      id: p.id,
      title: p.name,
      sub: p.city,
      status: p.status,
      date: p.createdAt,
      fields: [
        ['City', p.city],
        ['Member since', dateLabel(p.createdAt)],
        ['Verified profile', p.verified ? 'Verified' : 'Unverified'],
        ['Completed collaborations', String(p.completed)],
        [
          'Reports concerning this buyer',
          String(m.reports.filter((r) => r.targetId === p.id).length),
        ],
      ],
      actions:
        p.id === m.user?.id
          ? []
          : [
              p.status === 'active'
                ? task(
                    'suspendUser',
                    p.id,
                    'Suspend buyer',
                    'Suspend access for ' +
                      p.name +
                      ' until an administrator restores this account.',
                    true,
                  )
                : task(
                    'restoreUser',
                    p.id,
                    'Restore buyer',
                    'Restore marketplace access for ' + p.name + '.',
                  ),
            ],
    }))
  if (page === 'offers')
    return m.offers.map((o) => ({
      id: o.id,
      title: o.title,
      sub: o.store + ' · ' + o.city,
      status: o.status,
      date: o.createdAt,
      href: '/dashboard/offers/' + o.id,
      fields: [
        ['Store', o.store],
        ['Location', o.city + ' · ' + o.area],
        ['Offer', o.offerType],
        ['Buyer participation', o.joined + ' / ' + o.capacity],
        ['Expires', dateLabel(o.expiresAt)],
        ['Offer description', o.description],
        ['Image review', o.imageReview || 'Previously published'],
        ['Rejection reason', o.reviewReason || ''],
      ],
      actions: [
        ...(o.status === 'Processing' ? [
          task('approveOffer', o.id, 'Approve image', 'Approve the product image and publish ' + o.title + '.'),
          { ...task('rejectOffer', o.id, 'Reject image', 'Reject the image and send the poster your reason.', true), fields: [{ name: 'reason', label: 'Rejection reason', type: 'long' as const, max: 2000 }] },
        ] : []),
        ...(!['Closed', 'Cancelled'].includes(o.status)
          ? [
              task(
                'closeOffer',
                o.id,
                'Close offer',
                'Close ' + o.title + ' to further participation.',
                true,
              ),
            ]
          : []),
        ...(m.reports.some(
          (r) => r.targetId === o.id && openReport(r.status),
        ) && !['Processing', 'Rejected'].includes(o.status) && new Date(o.expiresAt) > new Date()
          ? [
              task(
                'approveOffer',
                o.id,
                'Approve reviewed offer',
                'Confirm that you reviewed the reported offer and approve it for discovery.',
              ),
            ]
          : []),
      ],
    }))
  if (page === 'groups')
    return m.groups.map((g) => ({
      id: g.id,
      title: g.title,
      sub: g.city + ' · ' + g.category,
      status: g.status,
      date: g.createdAt,
      href: '/dashboard/groups/' + g.id,
      fields: [
        [groupQuestions(g.category).variantLabel, g.variant || 'Any'],
        ['City', g.city],
        [
          'Organizer',
          m.profiles.find((p) => p.id === g.ownerId)?.name || 'Buyer',
        ],
        ['Participation', g.joined + ' / ' + g.capacity],
        [
          'Members',
          m.groupMembers
            .filter((x) => x.groupId === g.id)
            .map(
              (x) => m.profiles.find((p) => p.id === x.userId)?.name || 'Buyer',
            )
            .join(', ') || 'No members',
        ],
        ['Purchase window', g.windowDays + ' days'],
        ['Group description', g.description],
      ],
      actions: ['Closed', 'Cancelled'].includes(g.status)
        ? []
        : [
            task(
              'closeGroup',
              g.id,
              'Close group',
              'Close ' + g.title + ' to new buyers and quotations.',
              true,
            ),
          ],
    }))
  if (page === 'dealers')
    return m.dealers.map((d) => ({
      id: d.id,
      title: d.name,
      sub: d.location,
      status: d.status,
      date: d.createdAt,
      fields: [
        ['Location', d.location],
        ['Verification status', d.status],
        [
          'Quotations on file',
          String(m.quotes.filter((q) => q.dealerId === d.id).length),
        ],
      ],
      actions: [
        ...(d.status !== 'verified'
          ? [
              {
                ...task(
                  'verifyDealer',
                  d.id,
                  'Verify dealership',
                  'Record the evidence you checked. Approval permits this dealership to participate in quotations.',
                ),
                fields: [
                  {
                    name: 'evidence',
                    label: 'Verification evidence or reference',
                    type: 'long' as const,
                  },
                ],
              },
            ]
          : []),
        ...(d.status !== 'suspended'
          ? [
              task(
                'suspendDealer',
                d.id,
                'Suspend dealership',
                'Suspend ' +
                  d.name +
                  ' and remove its eligibility for new quotations.',
                true,
              ),
            ]
          : []),
      ],
    }))
  if (page === 'quotes')
    return m.quotes.map((q) => ({
      id: q.id,
      title: q.product,
      sub: q.dealerName,
      status: quoteExpiry(q.validUntil) < Date.now() ? 'Expired' : 'Published',
      date: q.createdAt,
      href: '/dashboard/groups/' + q.groupId,
      fields: [
        ['Dealer', q.dealerName],
        ['Location', q.location],
        ['Base price', '₹' + q.basePrice.toLocaleString('en-IN')],
        ['Discount', '₹' + q.discount.toLocaleString('en-IN')],
        ['Additional charges', '₹' + q.charges.toLocaleString('en-IN')],
        ['Taxes', '₹' + q.taxes.toLocaleString('en-IN')],
        ['Insurance', '₹' + q.insurance.toLocaleString('en-IN')],
        ['Final price', '₹' + q.finalAmount.toLocaleString('en-IN')],
        ['Valid until', dateLabel(q.validUntil)],
        ['Minimum buyers', String(q.minimumBuyers)],
        ['Terms', q.terms],
      ],
      actions: [],
    }))
  return m.reports.map((r) => ({
    id: r.id,
    title: r.reason,
    sub: r.kind + ' report',
    status: r.status,
    date: r.createdAt,
    fields: [
      ['Type', r.kind],
      ['Reason', r.reason],
      [
        'Reported by',
        m.profiles.find((p) => p.id === r.userId)?.name || 'Buyer',
      ],
      ['Subject', r.targetId],
      ['Status', r.status],
    ],
    href:
      r.kind === 'offer'
        ? '/dashboard/offers/' + r.targetId
        : r.kind === 'group'
          ? '/dashboard/groups/' + r.targetId
          : undefined,
    actions: openReport(r.status)
      ? [
          task(
            'resolveReport',
            r.id,
            'Resolve report',
            'Mark this report as resolved after reviewing the issue.',
          ),
          task(
            'dismissReport',
            r.id,
            'Dismiss report',
            'Dismiss this report after reviewing its evidence.',
            true,
          ),
        ]
      : [],
  }))
}
export function Registry({
  section,
  market,
  onTask,
}: {
  section: Section
  market: Market
  onTask: (t: Task) => void
}) {
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(0),
    [view, setView] = useState<string | null>(null),
    [buyerView, setBuyerView] = useState<string | null>(null)
  const rows = useMemo(() => makeRows(section, market), [section, market]),
    selected = rows.find((r) => r.id === view)
  const vehicle = section === 'groups' && selected
    ? market.groups.find((group) => group.id === selected.id && isVehicleCategory(group.category))
    : undefined
  const filtered = rows
    .filter(
      (r) =>
        (!status || r.status === status) &&
        [r.title, r.sub, r.id].some((s) =>
          s.toLowerCase().includes(search.trim().toLowerCase()),
        ),
    )
    .sort((a, b) => (section === 'offers' ? Number(b.status === 'Processing') - Number(a.status === 'Processing') : 0) || b.date.localeCompare(a.date))
  const pages = Math.max(1, Math.ceil(filtered.length / 12)),
    current = Math.min(page, pages - 1)
  return (
    <>
      <section className="ad-card ad-registry">
        <div className="ad-tools">
          <label>
            <Search size={17} />
            <input
              aria-label={'Search ' + section}
              value={search}
              placeholder={'Search ' + section + '…'}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
            />
          </label>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All statuses</option>
            {[...new Set(rows.map((r) => r.status))].sort().map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="ad-table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  {section === 'users'
                    ? 'Buyer'
                    : section === 'reports'
                      ? 'Report'
                      : section === 'dealers'
                        ? 'Dealership'
                        : section === 'quotes'
                          ? 'Quotation'
                          : 'Listing'}
                </th>
                <th>Status</th>
                <th>Created</th>
                <th>
                  <span className="ad-visually-hidden">Review record</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(current * 12, (current + 1) * 12).map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.title}</strong>
                    <small>{r.sub}</small>
                  </td>
                  <td>
                    <span
                      className={
                        'ad-status ad-status-' +
                        r.status.toLowerCase().replace(/\s/g, '-')
                      }
                    >
                      {r.status}
                    </span>
                  </td>
                  <td>{dateLabel(r.date)}</td>
                  <td>
                    <button
                      className="ad-review"
                      aria-label={'Review ' + r.title}
                      onClick={() => setView(r.id)}
                    >
                      Review <ArrowUpRight size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <p className="ad-empty">No {section} match this view.</p>
        )}
        <div className="ad-pagination">
          <span>
            {filtered.length
              ? current * 12 +
                1 +
                '–' +
                Math.min((current + 1) * 12, filtered.length) +
                ' of ' +
                filtered.length
              : '0 records'}
          </span>
          <div>
            <button
              className="ad-icon-btn"
              aria-label="Previous page"
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              className="ad-icon-btn"
              aria-label="Next page"
              disabled={current + 1 >= pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
      {vehicle && buyerView === vehicle.id ? (
        <VehicleInterests group={vehicle} onBack={() => setBuyerView(null)} />
      ) : selected && (
        <Dialog title={selected.title} close={() => setView(null)}>
          <p>
            {selected.sub} · {selected.status}
          </p>
          {vehicle && (
            <button type="button" className="ad-btn" onClick={() => setBuyerView(vehicle.id)}>
              Interested buyers
            </button>
          )}
          {section === 'offers' && market.offers.filter((o) => o.id === selected.id).map((o) => <ProductImage key={o.id} listing={o} gallery className="aspect-[4/3] w-full overflow-hidden bg-muted [&_img]:h-full [&_img]:w-full [&_img]:object-contain" />)}
          <dl className="ad-fields">
            {selected.fields.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v || '—'}</dd>
              </div>
            ))}
          </dl>
          {market.auditLogs.some((a) => a.targetId === selected.id) && (
            <>
              <h3>Record history</h3>
              <ul className="ad-record-history">
                {market.auditLogs
                  .filter((a) => a.targetId === selected.id)
                  .map((a) => (
                    <li key={a.id}>
                      {a.action} · {dateLabel(a.createdAt)}
                    </li>
                  ))}
              </ul>
            </>
          )}
          <div className="ad-dialog-actions">
            {selected.href && (
              <Link className="ad-btn" to={selected.href}>
                Open listing <ArrowUpRight size={14} />
              </Link>
            )}
            {selected.actions.map((a) => (
              <button
                key={a.action}
                className={
                  'ad-btn ' + (a.danger ? 'ad-danger-soft' : 'ad-primary')
                }
                onClick={() => {
                  setView(null)
                  onTask(a)
                }}
              >
                {a.title}
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}
