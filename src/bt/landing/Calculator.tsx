import { useEffect, useRef, useState } from 'react'
import {
  Calculator as CalculatorIcon,
  ChevronUp,
  MailPlus,
  Plus,
  Trash2,
} from 'lucide-react'
import DealInvitation from './DealInvitation'
import { exactShares } from './split'
import { allocateItems, calculateSavings, money } from '../data/domain'
type Item = {
  id: number
  name: string
  owner: string
  original: string
  paid: string
}
const firstItems: Item[] = [
  {
    id: 1,
    name: 'Pair of shoes',
    owner: 'Buyer 1',
    original: '2500',
    paid: '2000',
  },
  {
    id: 2,
    name: 'Pair of shoes',
    owner: 'Buyer 2',
    original: '2500',
    paid: '2000',
  },
]
export default function Calculator() {
  const [v, setV] = useState(['2500', '2', '4000', '2']),
    [itemMode, setMode] = useState(false),
    [items, setItems] = useState(firstItems),
    [showInvite, setShowInvite] = useState(false)
  const preview = useRef<HTMLElement>(null)
  useEffect(() => {
    if (showInvite) preview.current?.scrollIntoView?.({ block: 'nearest' })
  }, [showInvite])

  const [price, quantity, offer, participants] = v.map(Number)
  const unitPaise = Math.round(price * 100),
    offerPaise = Math.round(offer * 100),
    originalPaise = unitPaise * quantity,
    valid =
      v.every((x) => x.trim() !== '') &&
      Number.isSafeInteger(originalPaise) &&
      unitPaise > 0 &&
      price === unitPaise / 100 &&
      offerPaise >= 0 &&
      offerPaise <= originalPaise &&
      offer === offerPaise / 100 &&
      Number.isSafeInteger(quantity) &&
      quantity >= 1 &&
      Number.isSafeInteger(participants) &&
      participants >= 1 &&
      participants <= quantity,
    divisible = valid && quantity % participants === 0
  const s = divisible
    ? calculateSavings(price, quantity, offer, participants)
    : null
  const shares = s ? exactShares(offer, participants) : null
  const itemsValid =
    items.length &&
    items.every(
      (i) =>
        i.name.trim() &&
        i.owner.trim() &&
        i.original !== '' &&
        i.paid !== '' &&
        Number(i.original) >= 0 &&
        Number(i.paid) >= 0 &&
        Number(i.paid) <= Number(i.original),
    )
  const alloc = itemsValid
    ? allocateItems(
        items.map((i) => ({
          original: Number(i.original),
          paid: Number(i.paid),
          participant: i.owner.trim(),
        })),
      )
    : {}
  function update(id: number, key: keyof Omit<Item, 'id'>, value: string) {
    setItems(items.map((i) => (i.id === id ? { ...i, [key]: value } : i)))
  }
  return (
    <section id="calculator" className="bt-home-wrap bt-section">
      <div className="bt-calc">
        <div className="bt-calc-copy">
          <p className="bt-home-kicker">
            <CalculatorIcon size={15} />
            Savings calculator
          </p>
          <h2>
            See your share
            <br />
            of the savings.
          </h2>
          <p>
            Compare the regular price with a shared offer before you agree to
            buy.
          </p>
          <div className="bt-home-tabs">
            {['Equal split', 'Item allocation'].map((m, i) => (
              <button
                key={m}
                aria-pressed={itemMode === !!i}
                className={itemMode === !!i ? 'selected' : ''}
                onClick={() => setMode(!!i)}
              >
                {m}
              </button>
            ))}
          </div>
          <small>
            Use item allocation when buyers take different products, quantities,
            or values.
          </small>
        </div>
        <div className="bt-calc-form">
          {!itemMode ? (
            <>
              <div className="bt-input-grid">
                {[
                  'Original unit price (₹)',
                  'Number of products',
                  'Total offer price (₹)',
                  'Number of participants',
                ].map((label, i) => (
                  <label key={label}>
                    {label}
                    <input
                      type="number"
                      min={i === 0 ? 0.01 : i === 2 ? 0 : 1}
                      step={i === 0 || i === 2 ? '.01' : '1'}
                      value={v[i]}
                      onChange={(e) =>
                        setV(v.map((a, j) => (i === j ? e.target.value : a)))
                      }
                    />
                  </label>
                ))}
              </div>
              {s ? (
                <div className="bt-results" aria-live="polite">
                  <div>
                    <span>
                      {shares?.higherCount
                        ? 'Average payment'
                        : 'Each participant pays'}
                    </span>
                    <strong>{money(s.paymentPerParticipant)}</strong>
                  </div>
                  <div>
                    <span>
                      {shares?.higherCount
                        ? 'Average savings'
                        : 'Each participant saves'}
                    </span>
                    <strong>{money(s.savingsPerParticipant)}</strong>
                  </div>
                  <p>
                    {money(s.unitPrice)} per unit · {s.percentage}% savings ·
                    Rounded to the nearest paise.
                  </p>
                  {shares && shares.higherCount > 0 && (
                    <p>
                      To settle exactly, {shares.lowerCount}{' '}
                      {shares.lowerCount === 1 ? 'buyer pays' : 'buyers pay'}{' '}
                      {money(shares.lower)} and {shares.higherCount}{' '}
                      {shares.higherCount === 1 ? 'buyer pays' : 'buyers pay'}{' '}
                      {money(shares.higher)}.
                    </p>
                  )}
                </div>
              ) : (
                <p className="bt-form-hint" role="status">
                  {valid
                    ? 'The quantities cannot be divided equally. Choose item allocation.'
                    : 'Use whole quantities and prices with up to two decimals. The offer cannot exceed the regular total.'}
                </p>
              )}
              <button
                type="button"
                className={
                  'bt-btn bt-invite-toggle' +
                  (showInvite && s ? ' outline' : '')
                }
                disabled={!s}
                aria-expanded={showInvite && !!s}
                aria-controls={showInvite && s ? 'deal-invitation' : undefined}
                onClick={() => setShowInvite(!showInvite)}
              >
                {showInvite && s ? (
                  <>
                    <ChevronUp aria-hidden />
                    Hide invite
                  </>
                ) : (
                  <>
                    <MailPlus aria-hidden />
                    Generate Invite
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <div className="bt-item-grid">
                {items.map((i) => (
                  <fieldset key={i.id}>
                    <legend>Item {items.indexOf(i) + 1}</legend>
                    {(
                      [
                        ['name', 'Product'],
                        ['owner', 'Participant'],
                        ['original', 'Regular price (₹)'],
                        ['paid', 'Allocated price (₹)'],
                      ] as const
                    ).map(([k, label]) => (
                      <label key={k}>
                        {label}
                        <input
                          type={
                            k === 'paid' || k === 'original' ? 'number' : 'text'
                          }
                          min="0"
                          step=".01"
                          value={i[k]}
                          onChange={(e) => update(i.id, k, e.target.value)}
                        />
                      </label>
                    ))}
                    {items.length > 1 && (
                      <button
                        aria-label={'Remove item ' + (items.indexOf(i) + 1)}
                        onClick={() =>
                          setItems(items.filter((x) => x.id !== i.id))
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </fieldset>
                ))}
              </div>
              <button
                className="bt-text-link"
                onClick={() =>
                  setItems([
                    ...items,
                    {
                      id: Math.max(...items.map((i) => i.id)) + 1,
                      name: '',
                      owner: '',
                      original: '',
                      paid: '',
                    },
                  ])
                }
              >
                <Plus size={15} />
                Add item
              </button>
              <div className="bt-allocation" aria-live="polite">
                {itemsValid ? (
                  Object.entries(alloc).map(([name, x]) => (
                    <p key={name}>
                      <b>{name}</b> pays {money(x.paid)} and saves{' '}
                      {money(x.saved)}
                    </p>
                  ))
                ) : (
                  <p>
                    Complete each item and assign a participant to calculate the
                    split.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
        {!itemMode && showInvite && s && shares && (
          <section
            id="deal-invitation"
            ref={preview}
            className="bt-invite"
            aria-label="Invitation preview"
          >
            <DealInvitation
              originalPaise={originalPaise}
              quantity={quantity}
              offer={offer}
              participants={participants}
              savings={s}
              shares={shares}
            />
          </section>
        )}
      </div>
    </section>
  )
}
