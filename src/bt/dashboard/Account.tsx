import { useState } from 'react'
import { Link, useNavigate } from '@/bt/router'
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  Flag,
  MapPin,
  SlidersHorizontal,
  UserRound,
  X,
} from 'lucide-react'
import { api, categories, cities, useMarket } from '../data'
import { MemberRating } from '../components/MemberRating'
import { interestsRequirePhone, profileContactSchema } from '../auth/validation'
import {
  Busy,
  Dialog,
  Empty,
  Field,
  Heading,
  Initials,
  niceDate,
  useTask,
} from './ui'

export function Notifications() {
  const m = useMarket(),
    { run, busy } = useTask(),
    [onlyUnread, setOnlyUnread] = useState(false),
    nav = useNavigate()
  const notes = m.notifications
      .filter((n) => n.userId === m.user?.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    unread = notes.filter((n) => !n.read)
  return (
    <>
      <Heading
        kicker="Community activity"
        title="Notifications"
        sub="Updates about your offers, groups, messages and reports."
        action={
          <button
            disabled={busy || !unread.length}
            className="bt-btn"
            onClick={() =>
              void run(() => api.markRead(), 'All notifications marked as read')
            }
          >
            <CheckCheck size={16} />
            Mark all as read
          </button>
        }
      />
      <div className="bt-tabs">
        <button
          className={!onlyUnread ? 'active' : ''}
          onClick={() => setOnlyUnread(false)}
        >
          All activity
        </button>
        <button
          className={onlyUnread ? 'active' : ''}
          onClick={() => setOnlyUnread(true)}
        >
          Unread ({unread.length})
        </button>
      </div>
      <section className="bt-panel">
        {(onlyUnread ? unread : notes).map((n) => (
          <article
            key={n.id}
            className={'bt-notice ' + (n.read ? '' : 'unread')}
          >
            <span className="bt-notice-icon">
              {n.read ? <Bell size={18} /> : <BellRing size={18} />}
            </span>
            <div>
              <h3>{n.title}</h3>
              <p>{n.body}</p>
              <small>{niceDate(n.createdAt)}</small>
              <div className="bt-row">
                {n.link.startsWith('/dashboard') && (
                  <button
                    className="bt-text"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (!n.read) await api.markRead(n.id)
                        nav(n.link)
                      })
                    }
                  >
                    View update
                  </button>
                )}
                {!n.read && (
                  <button
                    className="bt-text"
                    disabled={busy}
                    onClick={() => void run(() => api.markRead(n.id))}
                  >
                    <Check size={14} />
                    Mark as read
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
        {!(onlyUnread ? unread : notes).length && (
          <Empty
            title={onlyUnread ? 'You’re all caught up' : 'No notifications yet'}
          >
            New activity will appear here.
          </Empty>
        )}
      </section>
    </>
  )
}
export function Profile() {
  const m = useMarket(),
    { run, busy } = useTask(),
    p = m.user!
  const [name, setName] = useState(p.name),
    [city, setCity] = useState(p.city),
    [state, setState] = useState(p.state),
    [interests, setInterests] = useState(p.interests),
    [phone, setPhone] = useState(typeof p.preferences.contact_phone === 'string' ? p.preferences.contact_phone : ''),
    [avatar, setAvatar] = useState(p.avatar),
    [error, setError] = useState('')
  const requiresPhone = interestsRequirePhone(interests)
  return (
    <>
      <Heading
        kicker="Your account"
        title="Profile"
        sub="Update your community profile and the interests used to recommend deals."
      />
      <div className="bt-profile-layout">
        <aside className="bt-panel bt-profile-summary">
          {p.avatar ? (
            <img className="bt-profile-photo" src={p.avatar} alt="Profile" />
          ) : (
            <Initials name={p.name} />
          )}
          <h2>{p.name}</h2>
          <MemberRating userId={p.id} />
          <span className="bt-row">
            <MapPin size={15} />
            {p.city}
          </span>
          {p.verified && (
            <span className="bt-pill">
              <CheckCircle2 size={14} />
              Verified profile
            </span>
          )}
          <dl className="bt-facts">
            <div>
              <dt>Member since</dt>
              <dd>{niceDate(p.createdAt)}</dd>
            </div>
            {!m.splitsError && (
              <>
                <div>
                  <dt>Split offers posted</dt>
                  <dd>{m.splits.filter((s) => s.role === 'posted').length}</dd>
                </div>
                <div>
                  <dt>Split offers joined</dt>
                  <dd>{m.splits.filter((s) => s.role === 'joined').length}</dd>
                </div>
                <div>
                  <dt>Completed splits</dt>
                  <dd>{m.splits.filter((s) => s.completedAt && !s.left).length}</dd>
                </div>
              </>
            )}
          </dl>
          <Link className="bt-btn" to="/dashboard/my-offers">View split history</Link>
        </aside>
        <form
          className="bt-panel bt-account-form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (name.trim().length < 2) {
              setError('Enter at least two characters for your display name.')
              return
            }
            const contact = profileContactSchema.safeParse({ interests, phone })
            if (!contact.success) {
              setError(contact.error.issues[0].message)
              return
            }
            setError('')
            await run(
              () =>
                api.updateProfile({
                  name: name.trim(),
                  state: state.trim(),
                  city,
                  interests,
                  avatar,
                  preferences: { contact_phone: contact.data.phone },
                }),
              'Profile updated',
            )
          }}
        >
          <h2>Personal details</h2>
          <Field label="Display name">
            <input
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <div className="bt-formgrid">
            <Field label="City">
              <select value={city} onChange={(e) => setCity(e.target.value)}>
                {Array.from(new Set([...cities, city])).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="State">
              <input
                maxLength={100}
                value={state}
                onChange={(e) => setState(e.target.value)}
              />
            </Field>
          </div>
          <Field
            label="Avatar image"
            hint="JPEG, PNG or WebP, up to 5 MB. Save your changes after selecting a photo."
          >
            {avatar && (
              <img
                className="bt-upload-thumb"
                src={avatar}
                alt="Selected avatar"
              />
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (!f) return
                if (
                  f.size > 5 * 1024 * 1024 ||
                  !['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
                ) {
                  setError('Choose a JPEG, PNG or WebP under 5 MB.')
                  return
                }
                void run(async () => {
                  setAvatar(await api.upload(f, 'avatars'))
                  setError('')
                })
              }}
            />
          </Field>
          <fieldset className="bt-interest">
            <legend>Shopping interests</legend>
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                aria-pressed={interests.includes(c)}
                onClick={() =>
                  setInterests(
                    interests.includes(c)
                      ? interests.filter((x) => x !== c)
                      : [...interests, c],
                  )
                }
              >
                {interests.includes(c) && <Check size={13} />} {c}
              </button>
            ))}
          </fieldset>
          <Field
            label={requiresPhone ? 'Mobile number (required)' : 'Mobile number (optional)'}
            hint="Your number stays private. It’s required for car, bike and scooter interests."
          >
            <input
              type="tel"
              autoComplete="tel"
              placeholder="e.g. 98765 43210"
              required={requiresPhone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          {error && (
            <p role="alert" className="bt-error">
              {error}
            </p>
          )}
          <button className="bt-btn bt-primary" disabled={busy}>
            <Busy busy={busy}>Save profile</Busy>
          </button>
        </form>
      </div>
    </>
  )
}
export function Settings() {
  const m = useMarket(),
    p = m.user!,
    { busy, run } = useTask(),
    nav = useNavigate()
  const [enabled, setEnabled] = useState(p.preferences.notifications !== false),
    [danger, setDanger] = useState(false),
    [confirm, setConfirm] = useState('')
  const reports = m.reports.filter((r) => r.userId === p.id)
  return (
    <>
      <Heading
        kicker="Your account"
        title="Settings"
        sub="Manage notifications, blocked members and your account."
      />
      <div className="bt-settings">
        <section className="bt-panel">
          <div className="bt-section-title">
            <h2>
              <SlidersHorizontal size={19} />
              Notification preferences
            </h2>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await run(
                () => api.updatePreferences({ notifications: enabled }),
                'Notification preferences saved',
              )
            }}
          >
            <label className="bt-checkbox">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              Receive in-app marketplace notifications
            </label>
            <button
              className="bt-btn"
              disabled={
                busy || enabled === (p.preferences.notifications !== false)
              }
            >
              Save preferences
            </button>
          </form>
        </section>
        <section className="bt-panel">
          <h2>
            <UserRound size={19} />
            Privacy and blocked members
          </h2>
          <p>
            Your email, phone number and precise location are private. Your
            display name and city help other members coordinate.
          </p>
          {m.blockedUsers.length ? (
            m.blockedUsers.map((id) => (
              <div className="bt-person" key={id}>
                <Initials
                  small
                  name={m.profiles.find((r) => r.id === id)?.name || 'Member'}
                />
                <div>
                  {m.profiles.find((r) => r.id === id)?.name ||
                    'Blocked member'}
                </div>
                <button
                  className="bt-btn bt-small"
                  disabled={busy}
                  onClick={() =>
                    void run(() => api.unblock(id), 'Member unblocked')
                  }
                >
                  Unblock
                </button>
              </div>
            ))
          ) : (
            <p className="bt-muted">You have no blocked members.</p>
          )}
          <Link className="bt-text" to="/dashboard/profile">
            Edit public profile
          </Link>
        </section>
        <section className="bt-panel">
          <h2>
            <Flag size={19} />
            My reports
          </h2>
          {reports.length ? (
            reports.map((r) => (
              <div className="bt-person" key={r.id}>
                <div>
                  <strong>{r.reason}</strong>
                  <small>
                    {r.kind} · {niceDate(r.createdAt)}
                  </small>
                </div>
                <span className="bt-pill">{r.status}</span>
              </div>
            ))
          ) : (
            <p>
              No reports submitted. Use the report action on a listing or in a
              conversation to flag a concern.
            </p>
          )}
        </section>
        <section className="bt-panel">
          <h2>Delete account</h2>
          <p>
            Permanently remove your account and access to your saved listings
            and conversations.
          </p>
          <button
            className="bt-btn bt-danger-outline"
            onClick={() => setDanger(true)}
          >
            Delete my account
          </button>
        </section>
      </div>
      {danger && (
        <Dialog
          title="Permanently delete your account?"
          close={() => setDanger(false)}
        >
          <p>This action is permanent. Type DELETE to confirm.</p>
          <Field label="Confirmation">
            <input
              autoComplete="off"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          <div className="bt-row">
            <button
              className="bt-btn"
              onClick={() => {
                setDanger(false)
                setConfirm('')
              }}
            >
              <X size={14} />
              Cancel
            </button>
            <button
              className="bt-btn bt-danger"
              disabled={busy || confirm !== 'DELETE'}
              onClick={() =>
                void run(async () => {
                  await api.deleteAccount()
                  nav('/', { replace: true })
                })
              }
            >
              Permanently delete
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
