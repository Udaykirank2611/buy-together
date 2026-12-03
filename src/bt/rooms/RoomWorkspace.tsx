import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, ChevronDown, ChevronRight, Clock, Ellipsis, Home, MessageSquare, Plus, Settings, Users } from 'lucide-react'
import { Link, useSearchParams } from '../router'
import { Empty, Field, Heading, Initials, niceDate, useNotice } from '../dashboard/ui'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ReportDialog } from '../dashboard/Details'
import { Dialog } from '../components/ui/Dialog'
import { api, refresh, useMarket } from '../data'
import { roomAction, roomDashboard, roomSearch, type RoomListing, type RoomRequest } from './api'
import { areaName, roomPrice } from './RoomPresentation'
import { formatPaise, isRoomSeeker, lifestyleLabels, typeLabels } from './model'
import WorkspacePreferences from './WorkspacePreferences'
import './form.css'
import './workspace.css'

const tabs = {
  listings: ['My Room Listings', Home],
  requirements: ['My Room Requirements', Home],
  interested: ['Interested Listings', Bookmark],
  received: ['Received Interest Requests', Users],
  connections: ['Accepted Connections', Users],
  saved: ['Saved Rooms', Bookmark],
  messages: ['Room Sharing Messages', MessageSquare],
  recent: ['Recently Viewed Rooms', Clock],
  recommended: ['Recommended Rooms', Home],
  preferences: ['Roommate Preferences', Settings],
} as const
type Tab = keyof typeof tabs
type Confirmation = { title: string; body: string; label: string; run: () => Promise<boolean> }
const pretty = (status: string) => status.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())
const needTitle = (l: RoomListing) => l.data.basic.title || 'Untitled room draft'
function CompactListing({ room, children }: { room: RoomListing; children?: React.ReactNode }) {
  return (
    <article className="rw-row">
      <div className="rw-line">
        {room.data.photos[0] ? (
          <img className="rw-thumb" alt="" src={room.data.photos[0]} />
        ) : (
          <span className="rw-thumb">
            <Home size={22} />
          </span>
        )}
        <div>
          <small>{typeLabels[room.data.basic.type]}</small>
          <h3>
            <Link to={'/rooms/' + room.id}>{needTitle(room)}</Link>
          </h3>
          <p>{areaName(room.data) || 'Locality not entered'}</p>
        </div>
        <span className="rw-status">{pretty(room.status)}</span>
      </div>
      {room.review_note && <p>Moderation note · {room.review_note}</p>}
      {children}
    </article>
  )
}
function SharedPreferences({ values }: { values?: Record<string, unknown> }) {
  if (!values) return null
  const labels: Record<string, string> = {
    city: 'Preferred city',
    localities: 'Preferred localities',
    moveIn: 'Move-in date',
    duration: 'Preferred stay (months)',
    roomType: 'Room type',
    occupation: 'Occupation',
    roommate: 'Roommate preference',
    budgetPaise: 'Monthly budget',
    ...lifestyleLabels,
  }
  const shown = Object.entries(labels).flatMap(([key, label]) => {
    const v = values[key]
    return (typeof v === 'string' && !!v) || (typeof v === 'number' && Number.isFinite(v) && v > 0)
      ? [[label, key === 'budgetPaise' ? formatPaise(Number(v)) : String(v)]]
      : []
  })
  return shown.length ? (
    <details>
      <summary>Shared accommodation preferences</summary>
      <dl>
        {shown.map(([label, v]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  ) : null
}
interface RequestCardProps {
  item: RoomRequest
  received: boolean
  busy: boolean
  respond: (id: string, decision: string) => Promise<boolean>
  confirm: (c: Confirmation) => void
  block: (id: string) => Promise<boolean>
  report: (id: string) => void
}

function ConnectionCard({
  item, received, busy, respond, confirm, block, report, avatar,
}: RequestCardProps & { avatar?: string }) {
  const name = item.name || 'Marketplace member'
  const counterpart = received ? item.requester_id : item.owner_id
  return (
    <article className="rw-connection" aria-labelledby={'connection-' + item.id}>
      <header className="rw-connection-head">
        <span className="rw-connection-avatar">
          <Initials name={name} />
          {avatar && <img key={avatar} src={avatar} alt="" loading="lazy" onError={(e) => { e.currentTarget.hidden = true }} />}
        </span>
        <div>
          <h3 id={'connection-' + item.id}>{name}</h3>
          <p>{received ? 'Interested in your listing' : 'Posted this listing'}</p>
        </div>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button type="button" className="rw-connection-more" aria-label={'Manage connection with ' + name}>
              <Ellipsis size={20} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => report(counterpart)}>Report user</DropdownMenuItem>
            <DropdownMenuItem disabled={busy} onSelect={() => confirm({
              title: 'Block this user?', body: 'This prevents further contact with this account.',
              label: 'Block user', run: () => block(counterpart),
            })}>Block user</DropdownMenuItem>
            <DropdownMenuItem disabled={busy} onSelect={() => confirm({
              title: 'Close connection?', body: 'You and ' + name + ' will no longer be able to send messages in this room chat.',
              label: 'Close connection', run: () => respond(item.id, 'withdrawn'),
            })}>Close connection</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <Link className="rw-connection-listing" to={'/rooms/' + item.listing_id}>
        <Home size={17} aria-hidden="true" />
        <span>{item.title || 'Room listing'}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
      <dl className="rw-connection-terms">
        <div><dt>Requested move-in</dt><dd>{niceDate(item.move_in + 'T12:00:00')}</dd></div>
        <div><dt>Length of stay</dt><dd>{item.duration} {item.duration === '1' ? 'month' : 'months'}</dd></div>
      </dl>
      <footer className="rw-connection-foot">
        <details className="rw-connection-request">
          <summary>Request details <ChevronDown size={15} aria-hidden="true" /></summary>
          <div>
            <p>Sent {niceDate(item.created_at)}</p>
            {item.occupation && item.occupation !== 'Prefer not to say' && <p>Occupation · {item.occupation}</p>}
            {item.introduction && <p>{item.introduction}</p>}
            {item.message && <blockquote>{item.message}</blockquote>}
            {received && <SharedPreferences values={item.shared_preferences} />}
          </div>
        </details>
        {item.conversation_id && (
          <Link className="bt-btn bt-primary rw-connection-chat"
            aria-label={'Open private chat with ' + name}
            to={'/dashboard/messages?conversation=' + encodeURIComponent(item.conversation_id)}>
            <MessageSquare size={16} aria-hidden="true" /> Message
          </Link>
        )}
      </footer>
    </article>
  )
}

function RequestCard({ item, received, busy, respond, confirm, block, report }: RequestCardProps) {
  const counterpart = received ? item.requester_id : item.owner_id
  return (
    <article className="rw-row">
      <div className="rw-line">
        <div>
          <small>
            {received ? 'Received' : 'Sent'} · {niceDate(item.created_at)}
          </small>
          <h3>
            <Link to={'/rooms/' + item.listing_id}>{item.title}</Link>
          </h3>
          <p>{item.name || 'Marketplace member'}</p>
        </div>
        <span className="rw-status">{pretty(item.status)}</span>
      </div>
      <div className="rw-meta">
        <span>Move-in · {niceDate(item.move_in)}</span>
        <span>Stay · {item.duration} months</span>
        {item.occupation && <span>{item.occupation}</span>}
      </div>
      {item.introduction && <p>{item.introduction}</p>}
      {item.message && <blockquote>{item.message}</blockquote>}
      {received && <SharedPreferences values={item.shared_preferences} />}
      <div className="rw-actions">
        {received && item.status === 'pending' && (
          <>
            <button
              disabled={busy}
              className="bt-btn bt-primary"
              onClick={() => void respond(item.id, 'accepted')}
            >
              Accept request
            </button>
            <button
              disabled={busy}
              className="bt-btn"
              onClick={() => void respond(item.id, 'declined')}
            >
              Decline
            </button>
          </>
        )}
        {!received && item.status === 'pending' && (
          <button
            disabled={busy}
            className="bt-btn"
            onClick={() =>
              confirm({
                title: 'Withdraw interest?',
                body: 'The other person will see the updated request status.',
                label: 'Withdraw',
                run: () => respond(item.id, 'withdrawn'),
              })
            }
          >
            Withdraw
          </button>
        )}
        <button type="button" className="rw-link" onClick={() => report(counterpart)}>
          Report user
        </button>
        <button
          type="button"
          className="rw-link"
          disabled={busy}
          onClick={() =>
            confirm({
              title: 'Block this user?',
              body: 'This prevents further contact with this account.',
              label: 'Block user',
              run: () => block(counterpart),
            })
          }
        >
          Block user
        </button>
      </div>
    </article>
  )
}
export default function RoomWorkspace() {
  const { user, profiles } = useMarket(),
    cache = useQueryClient(),
    notify = useNotice(),
    [params, setParams] = useSearchParams()
  const selected = params.get('tab'),
    tab: Tab = selected && Object.hasOwn(tabs, selected) ? (selected as Tab) : 'listings'
  const [busy, setBusy] = useState(false),
    lock = useRef(false),
    [confirm, setConfirm] = useState<Confirmation | null>(null),
    [report, setReport] = useState<string | null>(null)
  const [editVacancies, setEditVacancies] = useState<RoomListing | null>(null),
    [places, setPlaces] = useState('1')
  const workspace = useQuery({
    queryKey: ['rooms', 'dashboard', user?.id],
    queryFn: roomDashboard,
    enabled: !!user,
    retry: 1,
  })
  const recommendations = useQuery({
    queryKey: ['rooms', 'dashboard-recommendations', user?.id],
    queryFn: () => roomSearch({ sort: 'match' }, 0, 24),
    enabled: !!user && tab === 'recommended',
    retry: 1,
  })
  async function mutate(fn: () => Promise<unknown>, message: string) {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      await fn()
      await Promise.all([cache.invalidateQueries({ queryKey: ['rooms'] }), refresh()])
      notify(message)
      return true
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save this change.', true)
      return false
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const change = (action: string, payload: Record<string, unknown>, message: string) =>
    mutate(() => roomAction(action, payload), message)
  const respond = (id: string, decision: string) =>
    change(
      'respond',
      { id, decision },
      decision === 'accepted' ? 'Request accepted. Private chat is available.' : 'Request updated.',
    )
  const status = (r: RoomListing, s: string) =>
    change(
      'status',
      { id: r.id, status: s },
      s === 'published' ? 'Listing submitted for review.' : 'Listing updated.',
    )
  const a = workspace.data
  const received = a?.received || [],
    sent = a?.sent || [],
    connections = [...sent, ...received].filter((v) => v.status === 'accepted')
  function request(item: RoomRequest) {
    const fromApplicant = item.owner_id === user?.id
    const props = {
      item, received: fromApplicant, busy, respond, confirm: setConfirm,
      block: (id: string) => mutate(() => api.block(id), 'User blocked.'), report: setReport,
    }
    if (item.status !== 'accepted') return <RequestCard key={item.id} {...props} />
    const peerId = fromApplicant ? item.requester_id : item.owner_id
    return (
      <ConnectionCard key={item.id} {...props} avatar={profiles?.find((p) => p.id === peerId)?.avatar} />
    )
  }
  function own(r: RoomListing) {
    return (
      <CompactListing key={r.id} room={r}>
        <div className="rw-meta">
          <span>{r.views ?? 0} views</span>
          <span>
            {r.requests ?? received.filter((x) => x.listing_id === r.id).length} interest requests
          </span>
          <span>{r.data.basic.vacancies} places</span>
        </div>
        <div className="rw-actions">
          <Link className="bt-btn" to={'/rooms/' + r.id + '/edit'}>
            Edit listing
          </Link>
          <Link className="bt-btn" to={'/dashboard/rooms?tab=received&listing=' + r.id}>
            View interest
          </Link>
          {r.status === 'published' && (
            <button className="bt-btn" disabled={busy} onClick={() => void status(r, 'paused')}>
              Pause
            </button>
          )}
          {['paused', 'expired', 'filled', 'archived'].includes(r.status) && (
            <button
              className="bt-btn"
              disabled={busy}
              onClick={() => {
                if (r.status === 'filled' || !r.data.basic.vacancies) {
                  setPlaces('1')
                  setEditVacancies(r)
                } else void status(r, 'published')
              }}
            >
              Republish
            </button>
          )}
          {['published', 'paused'].includes(r.status) && (
            <>
              <button
                className="bt-btn"
                disabled={busy}
                onClick={() => {
                  setPlaces(String(r.data.basic.vacancies))
                  setEditVacancies(r)
                }}
              >
                Update vacancies
              </button>
              <button
                className="bt-btn"
                disabled={busy}
                onClick={() =>
                  setConfirm({
                    title: 'Mark this listing as filled?',
                    body: 'It will disappear from active room searches.',
                    label: 'Mark as filled',
                    run: () => status(r, 'filled'),
                  })
                }
              >
                Mark as filled
              </button>
            </>
          )}
          {!['archived', 'draft'].includes(r.status) && (
            <button
              className="rw-link"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: 'Close this listing?',
                  body: 'The listing will be archived and removed from discovery.',
                  label: 'Close listing',
                  run: () => status(r, 'archived'),
                })
              }
            >
              Close listing
            </button>
          )}
          <button
            className="rw-link"
            disabled={busy}
            onClick={() =>
              setConfirm({
                title: 'Delete this listing?',
                body: 'This permanently deletes ' + needTitle(r) + ' and its linked requests.',
                label: 'Delete listing',
                run: () => change('delete', { id: r.id }, 'Listing deleted.'),
              })
            }
          >
            Delete
          </button>
        </div>
      </CompactListing>
    )
  }
  function collection(list: RoomListing[], saved = false) {
    return list.map((r) => (
      <CompactListing key={r.id} room={r}>
        <div className="rw-meta">
          {r.status === 'published' && (
            <span>
              {roomPrice(r.data)} / month{' '}
              {isRoomSeeker(r.data.basic.type) ? 'budget' : 'per person'}
            </span>
          )}
          {r.match_reasons?.length > 0 && r.match_label && (
            <span>
              {r.match_label} · {r.match_reasons.join(' · ')}
            </span>
          )}
        </div>
        {saved && (
          <button
            className="rw-link"
            disabled={busy}
            onClick={() =>
              void change(
                'save',
                { id: r.id, saved: false },
                'Room removed from your saved listings.',
              )
            }
          >
            Remove from saved rooms
          </button>
        )}
      </CompactListing>
    ))
  }
  const selectedListing = params.get('listing')
  const content =
    a &&
    {
      listings: () => a.listings.filter((r) => !isRoomSeeker(r.data.basic.type)).map(own),
      requirements: () => a.listings.filter((r) => isRoomSeeker(r.data.basic.type)).map(own),
      interested: () => sent.map(request),
      received: () =>
        received.filter((r) => !selectedListing || r.listing_id === selectedListing).map(request),
      connections: () => connections.map(request),
      messages: () => connections.filter((x) => x.conversation_id).map(request),
      saved: () => collection(a.saved, true),
      recent: () => collection(a.recent),
      recommended: () =>
        collection(
          (recommendations.data || []).filter(
            (r) => r.owner_id !== user?.id && r.match_reasons?.length > 0,
          ),
        ),
      preferences: () => [
        <WorkspacePreferences
          key={user?.id}
          initial={a.preferences || {}}
          busy={busy}
          save={(p) => change('preferences', { preferences: p }, 'Roommate preferences saved.')}
        />,
      ],
    }[tab]()
  const active = tab === 'recommended' ? recommendations : workspace
  return (
    <div className="rw-workspace">
      <Heading
        title="Room Sharing"
        action={
          <Link className="bt-btn bt-primary" to="/rooms/new">
            <Plus size={16} />
            Post a requirement
          </Link>
        }
      />
      {a && (
        <dl className="rw-analytics">
          {Object.entries({
            'Listing views': a.listings.reduce((n, r) => n + (r.views ?? 0), 0),
            'Interest requests': received.length,
            'Pending requests': received.filter((r) => r.status === 'pending').length,
            'Accepted connections': connections.length,
            'Available vacancies': a.listings
              .filter((r) => r.status === 'published' && !isRoomSeeker(r.data.basic.type))
              .reduce((n, r) => n + r.data.basic.vacancies, 0),
          }).map(([label, v]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <nav className="rw-tabs" aria-label="Room Sharing dashboard">
        {Object.entries(tabs).map(([key, [label, Icon]]) => (
          <button
            type="button"
            key={key}
            aria-current={tab === key ? 'page' : undefined}
            onClick={() => setParams({ tab: key })}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </nav>
      <section className="rw-panel">
        <div className="rw-panel-head">
          <h2>{tabs[tab][0]}</h2>
          {tab === 'received' && selectedListing && (
            <button className="rw-link" onClick={() => setParams({ tab: 'received' })}>
              Show all requests
            </button>
          )}
        </div>
        {tab === 'received' && (
          <p>
            Accepting a request opens private chat. Mark the vacancy as filled separately once you
            have confirmed occupancy.
          </p>
        )}
        {workspace.isPending || active.isPending ? (
          <p role="status">Loading your room activity…</p>
        ) : workspace.isError || active.isError ? (
          <div role="alert">
            <p>Could not load this section.</p>
            <button
              className="bt-btn"
              onClick={() => void (workspace.isError ? workspace : active).refetch()}
            >
              Try again
            </button>
          </div>
        ) : tab === 'connections' && content?.length ? (
          <div className="rw-connections-grid">{content}</div>
        ) : content?.length ? (
          content
        ) : (
          <Empty
            title={
              tab === 'recommended'
                ? 'No matching recommendations yet'
                : 'No ' + tabs[tab][0].replace(/^My /, '').toLowerCase() + ' yet'
            }
            action={
              tab === 'recommended' ? (
                <button className="bt-btn" onClick={() => setParams({ tab: 'preferences' })}>
                  Set roommate preferences
                </button>
              ) : (
                <Link className="bt-btn" to="/rooms">
                  Explore rooms
                </Link>
              )
            }
          >
            {tab === 'connections' && 'When a room request is accepted, you can open a private chat here.'}
          </Empty>
        )}
      </section>
      <Dialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirm(null)
        }}
        title={confirm?.title || 'Confirm change'}
      >
        {confirm && (
          <>
            <p>{confirm.body}</p>
            <div className="rw-actions">
              <button
                type="button"
                className="bt-btn"
                disabled={busy}
                onClick={() => setConfirm(null)}
              >
                Cancel
              </button>
              <button
                className="bt-btn bt-primary"
                disabled={busy}
                onClick={async () => {
                  if (await confirm.run()) setConfirm(null)
                }}
              >
                {confirm.label}
              </button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog
        open={!!editVacancies}
        onOpenChange={(open) => {
          if (!open && !busy) setEditVacancies(null)
        }}
        title={
          editVacancies?.status === 'filled' || editVacancies?.data.basic.vacancies === 0
            ? 'Reopen listing'
            : 'Update available vacancies'
        }
      >
        {editVacancies &&
          (() => {
            const reopening =
              editVacancies.status === 'filled' || editVacancies.data.basic.vacancies === 0
            return (
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (
                    await change(
                      'status',
                      {
                        id: editVacancies.id,
                        status: reopening
                          ? 'published'
                          : Number(places) === 0
                            ? 'filled'
                            : editVacancies.status,
                        vacancies: Number(places),
                      },
                      reopening ? 'Listing submitted for review.' : 'Vacancies updated.',
                    )
                  )
                    setEditVacancies(null)
                }}
              >
                <Field
                  label="Available places"
                  hint={
                    reopening
                      ? 'Enter at least one available place to submit this listing for review.'
                      : 'Zero marks the listing as filled.'
                  }
                >
                  <input
                    type="number"
                    min={reopening ? 1 : 0}
                    max="100"
                    required
                    value={places}
                    onChange={(e) => setPlaces(e.target.value)}
                  />
                </Field>
                <button disabled={busy} className="bt-btn bt-primary">
                  {reopening ? 'Submit for review' : 'Save vacancies'}
                </button>
              </form>
            )
          })()}
      </Dialog>
      {report && <ReportDialog kind="user" id={report} close={() => setReport(null)} />}
    </div>
  )
}
export { RoomWorkspace }
