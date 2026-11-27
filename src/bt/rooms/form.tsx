import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Eye, Save } from 'lucide-react'
import { RequireAuth } from '../auth/Auth'
import { useMarket } from '../data/store'
import { Link } from '../router'
import { roomAction, roomCatalog, roomGet, type RoomListing } from './api'
import {
  emptyRoomData,
  furnishingOptions,
  isRoomSeeker,
  restoreRoomDraft,
  validateRoomStep,
  type RoomData,
  type RoomType,
} from './model'
import { RoomPreview } from './RoomPresentation'
import FormBasic from './formBasic'
import { FormCosts } from './formCosts'
import FormLocation from './formLocation'
import FormPhotos from './formPhotos'
import FormPreferences from './formPreferences'
import './form.css'

const steps = [
  'Basic information',
  'Location',
  'Roommate Preferences',
  'Cost breakdown',
  'Amenities',
  'Photos and preview',
]
type Catalog = Awaited<ReturnType<typeof roomCatalog>>
function Editor({ listing, catalog }: { listing: RoomListing | null; catalog: Catalog }) {
  const [data, setData] = useState<RoomData>(() =>
    listing ? restoreRoomDraft(listing.data) : emptyRoomData(),
  )
  const [step, setStep] = useState(0),
    [furthest, setFurthest] = useState(0),
    [chosen, setChosen] = useState(!!listing)
  const [preview, setPreview] = useState(false),
    [uploading, setUploading] = useState(false),
    [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<{ id: string; draft: boolean } | null>(null),
    [error, setError] = useState('')
  const lock = useRef(false),
    heading = useRef<HTMLHeadingElement>(null)
  function update<K extends keyof RoomData>(key: K, value: RoomData[K]) {
    setData((prev) => ({ ...prev, [key]: value, confirmed: false }))
    setError('')
  }
  function basic(value: RoomData['basic']) {
    setData((prev) => {
      const changed =
        prev.basic.currentOccupants !== value.currentOccupants ||
        prev.basic.vacancies !== value.vacancies
      const count = value.currentOccupants + value.vacancies
      return {
        ...prev,
        basic: value,
        confirmed: false,
        costs:
          changed && Number.isInteger(count) && count > 0 && count <= 100
            ? { ...prev.costs, occupants: count }
            : prev.costs,
      }
    })
    setError('')
  }
  function pick(type: RoomType) {
    const first = !chosen
    setChosen(true)
    basic({
      ...data.basic,
      type,
      propertyType:
        first && !catalog.categories.includes(data.basic.propertyType)
          ? catalog.categories[0] || ''
          : data.basic.propertyType,
      currentOccupants: first && isRoomSeeker(type) ? 0 : data.basic.currentOccupants,
    })
  }
  function go(next: number) {
    setStep(next)
    setPreview(false)
    setError('')
    requestAnimationFrame(() => heading.current?.focus())
  }
  function validate(index: number) {
    const issue =
      (!chosen && index === 0 ? 'Select your room-sharing requirement.' : '') ||
      validateRoomStep(data, index)
    if (issue) {
      go(index)
      setError(issue)
      return false
    }
    return true
  }
  function viewPreview() {
    for (let i = 0; i < 5; i++) if (!validate(i)) return
    setPreview(true)
    setError('')
    requestAnimationFrame(() => heading.current?.focus())
  }
  async function save(draft: boolean) {
    if (lock.current || uploading) return
    if (!chosen) {
      setError('Select your room-sharing requirement.')
      return
    }
    if (!draft) {
      for (let i = 0; i < 6; i++) if (!validate(i)) return
      if (!preview) {
        viewPreview()
        return
      }
    }
    lock.current = true
    setSaving(true)
    setError('')
    try {
      const id = await roomAction('save_listing', {
        ...(listing ? { id: listing.id } : {}),
        data: { ...data, confirmed: !draft },
        intent: draft ? 'draft' : 'publish',
      })
      setSaved({ id, draft })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the listing. Please try again.')
    } finally {
      lock.current = false
      setSaving(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (uploading || saving) return
    if (step === 5) {
      if (preview) void save(false)
      else viewPreview()
      return
    }
    if (validate(step)) {
      setFurthest((n) => Math.max(n, step + 1))
      go(step + 1)
    }
  }
  if (saved)
    return (
      <main className="room-post">
        <section className="room-post-success">
          <CheckCircle2 size={42} />
          <h1>{saved.draft ? 'Draft saved' : 'Submitted for review'}</h1>
          <p>
            {saved.draft
              ? 'Your draft is available in My Room Listings.'
              : 'You can track the moderation status in your Room Sharing dashboard.'}
          </p>
          <div className="room-form-tools">
            <Link className="bt-btn primary" to="/dashboard/rooms">
              My Room Listings
            </Link>
            {saved.draft && (
              <Link className="bt-btn" to={'/rooms/' + saved.id + '/edit'}>
                Continue editing
              </Link>
            )}
          </div>
        </section>
      </main>
    )
  const amenityOptions = Array.from(new Set([...catalog.amenities, ...data.amenities]))
  const busy = saving || uploading
  return (
    <main className="room-post">
      <Link to="/dashboard/rooms" className="room-post-back">
        <ArrowLeft size={16} /> My Room Listings
      </Link>
      <header className="room-post-header">
        <h1>{listing ? 'Edit room listing' : 'Post a room requirement'}</h1>
      </header>
      <div className={'room-post-layout' + (preview ? ' showing-preview' : '')}>
        <nav aria-label="Listing steps" className="room-stepper">
          <ol>
            {steps.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  disabled={busy || i > furthest}
                  aria-current={step === i ? 'step' : undefined}
                  onClick={() => {
                    if (i <= step || validate(step)) go(i)
                  }}
                >
                  <span>{i < step ? <Check size={16} /> : i + 1}</span>
                  {label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <section className="room-post-card">
          <span className="room-step-count">
            Step {step + 1} of {steps.length}
          </span>
          <h2 tabIndex={-1} ref={heading}>
            {preview ? 'Public listing preview' : steps[step]}
          </h2>
          {preview && <RoomPreview data={data} />}
          <form onSubmit={submit}>
            <fieldset disabled={saving} className="room-reset-fieldset room-step-fields">
              {step === 0 && (
                <FormBasic
                  basic={data.basic}
                  chosen={chosen}
                  categories={catalog.categories}
                  onPick={pick}
                  onChange={basic}
                />
              )}
              {step === 1 && (
                <FormLocation location={data.location} onChange={(v) => update('location', v)} />
              )}
              {step === 2 && (
                <FormPreferences
                  preferences={data.preferences}
                  onChange={(v) => update('preferences', v)}
                />
              )}
              {step === 3 && (
                <FormCosts
                  costs={data.costs}
                  seeking={isRoomSeeker(data.basic.type)}
                  onChange={(v) => update('costs', v)}
                />
              )}
              {step === 4 && (
                <>
                  <p>
                    {isRoomSeeker(data.basic.type)
                      ? 'Select the amenities you want in your next home.'
                      : 'Select the amenities available to your incoming roommate.'}
                  </p>
                  <div className="room-amenities">
                    {amenityOptions.map((a) => (
                      <label key={a}>
                        <input
                          type="checkbox"
                          checked={data.amenities.includes(a)}
                          onChange={(e) =>
                            update(
                              'amenities',
                              e.target.checked
                                ? [
                                    ...data.amenities.filter(
                                      (v) =>
                                        !(
                                          furnishingOptions.includes(a) &&
                                          furnishingOptions.includes(v)
                                        ),
                                    ),
                                    a,
                                  ]
                                : data.amenities.filter((v) => v !== a),
                            )
                          }
                        />
                        {a}
                      </label>
                    ))}
                  </div>
                </>
              )}
              {step === 5 && !preview && (
                <FormPhotos
                  photos={data.photos}
                  onChange={(v) => update('photos', v)}
                  onBusyChange={setUploading}
                />
              )}
              {preview && (
                <label className="room-check room-consent">
                  <input
                    type="checkbox"
                    required
                    checked={data.confirmed}
                    onChange={(e) => setData({ ...data, confirmed: e.target.checked })}
                  />
                  I confirm the information is accurate and that I have permission to advertise any
                  accommodation shown in this listing.
                </label>
              )}
            </fieldset>
            {error && (
              <p role="alert" className="room-form-error">
                {error}
              </p>
            )}
            <div className="room-form-footer">
              {step > 0 && (
                <button
                  type="button"
                  className="bt-btn"
                  disabled={busy}
                  onClick={() => (preview ? setPreview(false) : go(step - 1))}
                >
                  <ArrowLeft size={16} />
                  Back
                </button>
              )}
              {(!listing || ['draft', 'rejected'].includes(listing.status)) && (
                <button
                  type="button"
                  className="bt-btn"
                  disabled={busy || !chosen}
                  onClick={() => void save(true)}
                >
                  <Save size={16} />
                  Save draft
                </button>
              )}
              <button type="submit" className="bt-btn primary" disabled={busy || !chosen}>
                {saving
                  ? 'Saving…'
                  : preview
                    ? 'Submit for review'
                    : step === 5
                      ? 'Preview listing'
                      : 'Continue'}
                {preview ? (
                  <Check size={16} />
                ) : step === 5 ? (
                  <Eye size={16} />
                ) : (
                  <ArrowRight size={16} />
                )}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  )
}
function LoadEditor({ listingId }: { listingId?: string }) {
  const { user } = useMarket()
  const [loaded, setLoaded] = useState<{ listing: RoomListing | null; catalog: Catalog } | null>(
      null,
    ),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0)
  useEffect(() => {
    let alive = true
    async function load() {
      setLoaded(null)
      setError('')
      try {
        const [catalog, listing] = await Promise.all([
          roomCatalog(),
          listingId ? roomGet(listingId) : Promise.resolve(null),
        ])
        if (listingId && (!listing || listing.owner_id !== user?.id))
          throw new Error('This listing is unavailable for editing with your account.')
        if (alive) setLoaded({ listing, catalog })
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Could not open the listing form.')
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [listingId, user?.id, retry])
  if (error)
    return (
      <section className="room-post">
        <h1>Unable to open room listing</h1>
        <p role="alert">{error}</p>
        <button type="button" className="bt-btn" onClick={() => setRetry((n) => n + 1)}>
          Try again
        </button>{' '}
        <Link to="/dashboard/rooms">My Room Listings</Link>
      </section>
    )
  if (!loaded)
    return (
      <main className="room-post" aria-busy="true">
        <p role="status">Opening your listing form…</p>
      </main>
    )
  return <Editor {...loaded} />
}
export default function RoomForm({ listingId }: { listingId?: string }) {
  return (
    <RequireAuth>
      <LoadEditor key={listingId || 'new'} listingId={listingId} />
    </RequireAuth>
  )
}
