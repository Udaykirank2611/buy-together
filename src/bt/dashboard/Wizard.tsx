import { useState, type FormEvent } from 'react'
import { ZoomImage } from '../components/ZoomImage'
import { Link, Navigate, useNavigate, useSearchParams } from '@/bt/router'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ImagePlus,
  Save,
} from 'lucide-react'
import {
  api,
  calculateSavings,
  categories,
  cities,
  defaultImage,
  localities,
  money,
  useMarket,
} from '../data'
import type { GroupInput, Kind, OfferInput } from '../data/types'
import { lookupPublicArea } from '../services/geocoding'
import { collection, detailLink } from './Marketplace'
import { Busy, Field, Heading, useNotice, useTask } from './ui'
import { pieceOfferTerms } from '../data/offerPieces'
import { ReviewImage } from '../components/ReviewImage'
import { groupQuestions, isVehicleCategory } from '../data/groupCategories'

const initial = {
  category: '',
  title: '',
  brand: '',
  description: '',
  image: '',
  city: 'Hyderabad',
  area: '',
  store: '',
  meetingArea: '',
  offerType: 'Buy 1 Get 1',
  originalPrice: '',
  totalPrice: '',
  pricePerPiece: '',
  ownerPieces: '1',
  quantity: '2',
  minParticipants: '2',
  capacity: '2',
  expiresAt: '',
  variant: '',
  fuel: 'Petrol',
  transmission: 'Automatic',
  color: '',
  budget: '',
  condition: 'New',
  spec: '',
  radius: '10',
  purchaseDate: '',
  targetDiscount: '',
  flexible: 'Flexible',
}
type Draft = typeof initial
type Name = keyof Draft
function setGroupCategory(draft: Draft, category: string): Draft {
  if (draft.category === category) return draft
  return {
    ...draft, category, variant: '', spec: '', color: '',
    fuel: initial.fuel, transmission: initial.transmission, condition: initial.condition,
  }
}
const today = () => {
  const d = new Date()
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
const expiry = (day: string) => new Date(day + 'T23:59:59').toISOString()
function readDraft(key: string, city: string) {
  try {
    const d = JSON.parse(localStorage.getItem(key) || 'null')
    if (d && typeof d === 'object') {
      const base = { ...initial, city }
      for (const k of Object.keys(base) as Name[])
        if (typeof d[k] === 'string') base[k] = d[k]
      return base
    }
  } catch {
    /* Draft can be discarded if storage was cleared. */
  }
  return { ...initial, city }
}
export function Wizard({ kind }: { kind: Kind }) {
  const m = useMarket(),
    notify = useNotice(),
    nav = useNavigate(),
    { busy, run } = useTask(),
    offer = kind === 'offer'
  const key = 'buytogether:draft:' + m.mode + ':' + m.user?.id + ':' + kind
  const allowedCategories = categories.filter((c) => offer || m.isAdmin || !isVehicleCategory(c))
  const [params] = useSearchParams()
  const [draft, setDraft] = useState<Draft>(() => {
      const stored = readDraft(key, m.user?.city || 'Hyderabad')
      let values = stored.category && !allowedCategories.includes(stored.category)
        ? { ...initial, city: stored.city }
        : stored
      const category = params.get('category'), city = params.get('city')
      if (category && allowedCategories.includes(category))
        values = offer ? { ...values, category } : setGroupCategory(values, category)
      if (city && cities.includes(city)) values.city = city
      if (offer && values.image.startsWith('/images/')) values.image = ''
      return values
    }),
    [step, setStep] = useState(0),
    [created, setCreated] = useState(''),
    [error, setError] = useState(''),
    [uploading, setUploading] = useState(false),
    [uploadError, setUploadError] = useState('')
  const stages = offer
    ? ['Category', 'Product', 'Offer terms', 'Location', 'Review']
    : [
        'Category',
        'Product',
        'Location',
        'Buying preferences',
        'Description',
        'Review',
      ]
  const last = stages.length - 1,
    isLast = step === last,
    isCar = draft.category === 'Cars',
    isBike = draft.category === 'Bikes and Scooters',
    questions = groupQuestions(draft.category)
  function set(name: Name, value: string) {
    setDraft((p) => name === 'category' && !offer
      ? setGroupCategory(p, value)
      : { ...p, [name]: value })
    setError('')
  }
  const options = (
    name: Name,
    label: string,
    choices: string[],
    required = true,
  ) => (
    <Field label={label}>
      <select
        value={draft[name]}
        required={required}
        onChange={(e) => set(name, e.target.value)}
      >
        {!choices.includes(draft[name]) && (
          <option value="">Choose an option</option>
        )}
        {choices.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </Field>
  )
  const input = (
    name: Name,
    label: string,
    props: {
      type?: string
      required?: boolean
      min?: number | string
      max?: number
      step?: number
      placeholder?: string
    } = {},
  ) => (
    <Field label={label}>
      <input
        {...props}
        type={props.type || 'text'}
        required={props.required ?? true}
        maxLength={180}
        value={draft[name]}
        onChange={(e) => set(name, e.target.value)}
      />
    </Field>
  )
  const area = (
    <Field
      label={offer ? 'Store locality' : 'Preferred seller locality'}
      hint="Use a public store area or neighborhood."
    >
      <input
        required
        maxLength={100}
        list="bt-localities"
        value={draft.area}
        onChange={(e) => set('area', e.target.value)}
      />
      <datalist id="bt-localities">
        {draft.city === 'Hyderabad' &&
          localities.map((x) => <option key={x.name}>{x.name}</option>)}
      </datalist>
    </Field>
  )
  const description = (
    <Field label={offer ? 'Offer description' : 'Group description'}>
      <textarea
        required
        minLength={5}
        maxLength={2000}
        rows={4}
        placeholder={
          offer
            ? 'What is included, and what should buyers know?'
            : 'Which product are you planning to buy? Share any important preferences.'
        }
        value={draft.description}
        onChange={(e) => set('description', e.target.value)}
      />
    </Field>
  )
  async function upload(file?: File) {
    if (!file) return
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setUploadError('Choose a JPEG, PNG or WebP image under 5 MB.')
      return
    }
    setUploading(true)
    try {
      setError('')
      set('image', await api.upload(file, 'listing-images', offer ? 'split-offer' : 'standard'))
      setUploadError('')
      notify('Image added')
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Image upload failed.')
    } finally {
      setUploading(false)
    }
  }
  const image = (
    <Field
      label="Product image (optional)"
      hint="JPEG, PNG or WebP. Maximum 5 MB."
    >
      {uploading && <p role="status">Processing image…</p>}
      {uploadError && <p className="bt-error" role="alert">{uploadError} Choose the photo again before continuing.</p>}
      {draft.image && (offer && draft.image.startsWith('/api/public/media/listing-images/') ? (
        <ReviewImage image={draft.image} alt="Selected product" className="bt-upload-thumb" />
      ) : (
        <ZoomImage
          className="bt-upload-thumb"
          src={draft.image}
          alt="Selected product"
        />
      ))}
      <span className="bt-file">
        <ImagePlus size={18} />
        <input
          aria-label="Upload product image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            void upload(file)
          }}
        />
      </span>
    </Field>
  )
  const matches =
    !offer && isLast
      ? m.groups
          .filter(
            (g) =>
              g.city === draft.city &&
              g.category === draft.category &&
              g.title.trim().toLowerCase() ===
                draft.title.trim().toLowerCase() &&
              ['Recruiting', 'Ready for Quotations'].includes(g.status),
          )
          .slice(0, 3)
      : []
  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (uploading || (uploadError && (step === 1 || isLast))) {
      setError(uploading ? 'Please wait for your photo to finish uploading.' : 'Your photo was not uploaded. Choose it again before continuing.')
      return
    }
    const d = draft,
      num = (k: Name) => Number(d[k])
    if (!allowedCategories.includes(d.category)) {
      setStep(0)
      setError('Choose an available category to continue.')
      return
    }
    if (step === 1 && !d.title.trim()) {
      setError('Enter a product name.')
      return
    }
    if (offer && step === 2) {
      try {
        pieceOfferTerms(num('originalPrice'), num('pricePerPiece'), num('quantity'), num('ownerPieces'))
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Check the offer terms.')
        return
      }
    }
    if (!offer && step === 3 && num('targetDiscount') > num('budget')) {
      setError('Target discount must be within the buyer budget.')
      return
    }
    if (!isLast) {
      setStep(step + 1)
      return
    }
    await run(async () => {
      const point = await lookupPublicArea(d.city, d.area)
      const base = {
        title: d.title.trim(),
        brand: d.brand.trim(),
        description: d.description.trim(),
        category: d.category,
        image: d.image || (offer ? '' : defaultImage(d.category)),
        city: d.city,
        area: d.area.trim(),
        capacity: num('capacity'),
        lat: point?.lat ?? null,
        lng: point?.lng ?? null,
      }
      let id: string
      if (offer) {
        const payload: OfferInput = {
          ...base,
          store: d.store.trim(),
          meetingArea: d.meetingArea.trim(),
          offerType: d.offerType,
          originalPrice: num('originalPrice'),
          ...pieceOfferTerms(num('originalPrice'), num('pricePerPiece'), num('quantity'), num('ownerPieces')),
          quantity: num('quantity'),
          expiresAt: expiry(d.expiresAt),
        }
        id = await api.createOffer(payload)
      } else {
        const payload: GroupInput = {
          ...base,
          variant: d.variant.trim(),
          budget: num('budget'),
          targetDiscount: num('targetDiscount'),
          windowDays: Math.max(
            1,
            Math.ceil(
              (Date.parse(expiry(d.purchaseDate)) - Date.now()) / 86400000,
            ),
          ),
          fuel: isCar || isBike ? d.fuel : '',
          transmission: isCar ? d.transmission : '',
          spec: d.spec.trim(),
          color: questions.colour ? d.color.trim() : '',
          condition: isCar || isBike ? d.condition : initial.condition,
          flexible: d.flexible === 'Flexible',
          radius: num('radius'),
        }
        id = await api.createGroup(payload)
      }
      try {
        localStorage.removeItem(key)
      } catch {
        /* The submission was saved even if local storage is unavailable. */
      }
      setCreated(id)
    })
  }
  const requestedCategory = params.get('category') || ''
  if (!offer && !m.isAdmin && isVehicleCategory(requestedCategory))
    return <Navigate replace to={'/dashboard/groups?category=' + encodeURIComponent(requestedCategory)} />

  if (created) {
    const status = offer ? m.offers.find((o) => o.id === created)?.status : undefined
    const live = !offer || status === 'Open' || status === 'Full'
    const processing = status === 'Processing'
    const title = !offer ? 'Your buying group is live'
      : live ? 'Your split offer is live'
      : processing ? 'Your split offer is processing'
      : 'Your split offer was submitted'
    return (
      <section className="bt-success">
        <span>
          <CheckCircle2 size={38} />
        </span>
        <h1>{title}</h1>
        <p>
          {!offer ? 'Other buyers can now find your group and express interest.'
            : live ? 'Nearby shoppers can now discover your offer.'
            : processing ? 'An administrator will review your photo before the offer appears in the marketplace.'
            : 'You can check its current status in My offers.'}
        </p>
        <Link className="bt-btn bt-primary" to={live || processing ? detailLink(kind, created) : '/dashboard/my-offers'}>
          {live || processing ? 'View ' + kind : 'My offers'} <ArrowRight size={16} />
        </Link>
      </section>
    )
  }
  return (
    <>
      <Link className="bt-back" to={'/dashboard/' + collection(kind)}>
        <ArrowLeft size={16} />
        Back to {collection(kind)}
      </Link>
      <Heading
        kicker={offer ? 'Share a deal' : 'Collective buying'}
        title={offer ? 'Create a split offer' : 'Start a buying group'}
        sub={
          offer
            ? 'Bring nearby buyers together around a deal you found.'
            : 'Find other buyers and negotiate a better price together.'
        }
      />
      <div className="bt-wizard">
        <aside className="bt-steps">
          <h3>Listing details</h3>
          {stages.map((name, i) => (
            <button
              type="button"
              aria-current={i === step ? 'step' : undefined}
              key={name}
              disabled={i >= step}
              className={i === step ? 'active' : i < step ? 'done' : ''}
              onClick={() => setStep(i)}
            >
              <span>{i < step ? <Check size={13} /> : i + 1}</span>
              {name}
            </button>
          ))}
        </aside>
        <form className="bt-panel bt-wizard-form" onSubmit={submit}>
          <span className="bt-kicker">
            Step {step + 1} of {stages.length}
          </span>
          <h2>{stages[step]}</h2>
          {step === 0 && (
            <fieldset className="bt-category-select">
              <legend>What are you buying?</legend>
              {allowedCategories.map((c) => (
                <label key={c} className={draft.category === c ? 'active' : ''}>
                  <input
                    type="radio"
                    name="category"
                    required
                    value={c}
                    checked={draft.category === c}
                    onChange={() => set('category', c)}
                  />
                  {c}
                </label>
              ))}
            </fieldset>
          )}
          {step === 1 && (
            <>
              <div className="bt-formgrid">
                {input(
                  'title',
                  offer ? 'Product name' : 'Product or model name',
                  {
                    placeholder: offer
                      ? 'e.g. Everyday running shoes'
                      : 'e.g. ' + questions.productExample,
                  },
                )}
                {input('brand', 'Brand', { required: false })}
                {!offer && (
                  <>
                    {input('variant', questions.variantLabel, {
                      required: false, placeholder: questions.variantExample,
                    })}
                    {input('budget', 'Budget per buyer (₹)', {
                      type: 'number',
                      min: 1,
                      step: 0.01,
                    })}
                    {(isCar || isBike) &&
                      options('fuel', 'Fuel / power', isBike
                        ? ['Petrol', 'Electric']
                        : ['Petrol', 'Diesel', 'Electric', 'Hybrid', 'CNG'])}
                    {isCar && options('transmission', 'Transmission', ['Automatic', 'Manual', 'Either'])}
                    {questions.colour && input('color', 'Preferred colour', { required: false })}
                    {(isCar || isBike) && options('condition', 'Condition', ['New', 'Used', 'Either'])}
                    {input('spec', questions.specLabel, {
                      required: false, placeholder: questions.specExample,
                    })}
                  </>
                )}
              </div>
              {offer && description}
              {image}
            </>
          )}
          {offer && step === 2 && (
            <div className="bt-formgrid">
              {input('store', 'Store name')}
              {options('offerType', 'Offer type', [
                'Buy 1 Get 1',
                'Buy 1 Get 2',
                'Multi-buy discount',
                'Family pack',
                'Bulk discount',
                'Combo deal',
                'Bundle offer',
                'Other',
              ])}
              {input('originalPrice', 'Original price per unit (₹)', {
                type: 'number',
                min: 0.01,
                step: 0.01,
              })}
              {input('pricePerPiece', 'Price for one piece after split (₹)', {
                type: 'number',
                min: 0.01,
                step: 0.01,
              })}
              {input('quantity', 'Total pieces in the offer', {
                type: 'number',
                min: 2,
                max: 1000,
              })}
              {input('ownerPieces', 'How many pieces do you need?', {
                type: 'number',
                min: 1,
                max: Number(draft.quantity),
              })}
              {input('expiresAt', 'Offer expiry', {
                type: 'date',
                min: today(),
              })}
              <p className="bt-info">{Math.max(0, Number(draft.quantity) - Number(draft.ownerPieces))} pieces available for other buyers · Your share {money(Number(draft.pricePerPiece) * Number(draft.ownerPieces))}</p>
            </div>
          )}
          {((offer && step === 3) || (!offer && step === 2)) && (
            <div className="bt-formgrid">
              {options('city', 'City', cities)}
              {area}
              {offer
                ? input('meetingArea', 'Preferred meeting area', {
                    required: false,
                  })
                : options('radius', 'Search radius (km)', [
                    '2',
                    '5',
                    '10',
                    '25',
                    '50',
                  ])}
            </div>
          )}
          {!offer && step === 3 && (
            <div className="bt-formgrid">
              {input('purchaseDate', 'Expected purchase date', {
                type: 'date',
                min: today(),
              })}
              {input('capacity', 'Target buyers', {
                type: 'number',
                min: 2,
                max: 1000,
              })}
              {input('targetDiscount', 'Target discount per buyer (₹)', {
                type: 'number',
                min: 0,
                step: 0.01,
              })}
              {options('flexible', 'Buying preferences', [
                'Flexible',
                'Strict',
              ])}
            </div>
          )}
          {!offer && step === 4 && description}
          {isLast && (
            <>
              {draft.image && image}
              <h3>{draft.title}</h3>
              <p>{draft.description}</p>
              <dl className="bt-facts">
                {[
                  ['Category', draft.category],
                  ['Location', [draft.area, draft.city].join(', ')],
                  ...(!offer ? [['Target buyers', draft.capacity]] : []),
                  ...(offer
                    ? [
                        ['Store', draft.store],
                        ['Price per piece', money(Number(draft.pricePerPiece))],
                        ['Your pieces', draft.ownerPieces],
                        ['Pieces for other buyers', String(Number(draft.quantity) - Number(draft.ownerPieces))],
                        [
                          'Savings per piece',
                          money(
                            Number(draft.originalPrice) - Number(draft.pricePerPiece),
                          ),
                        ],
                        ['Expiry', draft.expiresAt],
                      ]
                    : [
                        [questions.variantLabel, draft.variant],
                        [questions.specLabel, draft.spec],
                        ...(questions.colour ? [['Preferred colour', draft.color]] : []),
                        ['Budget', money(Number(draft.budget))],
                        [
                          'Target discount',
                          money(Number(draft.targetDiscount)),
                        ],
                        ['Expected purchase', draft.purchaseDate],
                      ]),
                ].filter(([, val]) => val).map(([key, val]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{val}</dd>
                  </div>
                ))}
              </dl>
              {matches.length > 0 && (
                <div className="bt-info">
                  <strong>Similar groups nearby</strong>
                  <p>Review an existing group before publishing your own.</p>
                  {matches.map((g) => (
                    <Link
                      key={g.id}
                      className="bt-text"
                      to={detailLink('group', g.id)}
                    >
                      {g.title} · {g.joined}/{g.capacity} interested{' '}
                      <ArrowRight size={14} />
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
          {error && (
            <p className="bt-error" role="alert">
              {error}
            </p>
          )}
          <div className="bt-wizard-actions">
            <button
              type="button"
              className="bt-text"
              disabled={busy || uploading}
              onClick={() => {
                try {
                  localStorage.setItem(key, JSON.stringify(draft))
                  notify('Draft saved on this device')
                } catch {
                  notify('Device storage is unavailable.', true)
                }
              }}
            >
              <Save size={15} />
              Save draft
            </button>
            <div className="bt-row">
              <button
                type="button"
                className="bt-btn"
                disabled={busy}
                onClick={() =>
                  step > 0
                    ? setStep(step - 1)
                    : nav('/dashboard/' + collection(kind))
                }
              >
                {step > 0 ? 'Back' : 'Cancel'}
              </button>
              <button
                className="bt-btn bt-primary"
                disabled={busy || uploading || (Boolean(uploadError) && (step === 1 || isLast))}
              >
                <Busy busy={busy || uploading}>
                  {isLast ? offer && draft.image ? 'Submit offer' : 'Publish ' + kind : 'Continue'}
                </Busy>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </form>
      </div>
    </>
  )
}
