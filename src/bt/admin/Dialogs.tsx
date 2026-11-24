import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { adminMutation } from '../data/core'
import type { Market } from '../data/types'

type Field = {
  name: string
  label: string
  type?: 'text' | 'number' | 'date' | 'long' | 'select'
  options?: { value: string; label: string }[]
  min?: string | number
  max?: number
  step?: string
}
export type Task = {
  action: string
  title: string
  description: string
  id?: string
  danger?: boolean
  fields?: Field[]
  initialValues?: Record<string, string>
  button?: string
}
const localDate = () => {
  const d = new Date()
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function dealerTask(): Task {
  return {
    action: 'addDealer',
    title: 'Add a dealership',
    description:
      'Create a profile for review. Verification requires supporting documentation.',
    button: 'Add dealership',
    fields: [
      { name: 'name', label: 'Trading name' },
      { name: 'location', label: 'City or dealership area' },
    ],
  }
}
export function quoteTask(market: Market, groupId?: string): Task {
  const groups = market.groups.filter(
    (g) =>
      (!groupId || g.id === groupId) &&
      ['Negotiating', 'Quotes Received'].includes(g.status),
  )
  return {
    action: 'addQuote',
    title: 'Record a dealer quotation',
    description:
      'Enter the written quotation provided by a verified dealership. Buyers can compare the terms before contacting the seller.',
    button: 'Save quotation',
    initialValues: groupId && groups.length ? { groupId } : undefined,
    fields: [
      {
        name: 'dealerId',
        label: 'Verified dealership',
        type: 'select',
        options: market.dealers
          .filter((d) => d.status === 'verified')
          .map((d) => ({ value: d.id, label: d.name })),
      },
      {
        name: 'groupId',
        label: 'Buying group accepting quotations',
        type: 'select',
        options: groups.map((g) => ({
          value: g.id,
          label: g.title + ' · ' + g.city,
        })),
      },
      {
        name: 'basePrice',
        label: 'Base price (₹)',
        type: 'number',
        min: 0.01,
        step: '0.01',
      },
      {
        name: 'discount',
        label: 'Discount (₹)',
        type: 'number',
        min: 0,
        step: '0.01',
      },
      {
        name: 'charges',
        label: 'Additional charges (₹)',
        type: 'number',
        min: 0,
        step: '0.01',
      },
      {
        name: 'taxes',
        label: 'Taxes (₹)',
        type: 'number',
        min: 0,
        step: '0.01',
      },
      {
        name: 'insurance',
        label: 'Insurance (₹)',
        type: 'number',
        min: 0,
        step: '0.01',
      },
      {
        name: 'validUntil',
        label: 'Valid until',
        type: 'date',
        min: localDate(),
      },
      {
        name: 'minimumBuyers',
        label: 'Minimum buyers',
        type: 'number',
        min: 1,
        step: '1',
      },
      { name: 'terms', label: 'Terms and insurance assumptions', type: 'long' },
    ],
  }
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="ad-dialog"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <div className="ad-card-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="ad-icon-btn"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function MutationDialog({
  task,
  market,
  onClose,
  onDone,
}: {
  task: Task
  market: Market
  onClose: () => void
  onDone: (value: string) => void
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [form, setForm] = useState<Record<string, string>>(task.initialValues ?? {})
  const q = task.action === 'addQuote',
    total =
      (Number(form.basePrice) || 0) -
      (Number(form.discount) || 0) +
      (Number(form.charges) || 0) +
      (Number(form.taxes) || 0) +
      (Number(form.insurance) || 0)
  return (
    <Dialog
      title={task.title}
      close={() => {
        if (!busy) onClose()
      }}
    >
      <p>{task.description}</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          setBusy(true)
          setError('')
          try {
            const data: Record<string, unknown> = {
              ...(task.id ? { id: task.id } : {}),
            }
            for (const field of task.fields || []) {
              const value = (form[field.name] || '').trim()
              if (!value)
                throw new Error(
                  'Complete the ' + field.label.toLowerCase() + ' field.',
                )
              data[field.name] = field.type === 'number' ? Number(value) : value
            }
            if (q) {
              const g = market.groups.find((x) => x.id === form.groupId),
                d = market.dealers.find((x) => x.id === form.dealerId)
              if (!g || !d || d.status !== 'verified')
                throw new Error(
                  'Choose an eligible group and verified dealership.',
                )
              if (Number(data.discount) > Number(data.basePrice))
                throw new Error('Discount cannot exceed the base price.')
              if (Number(data.minimumBuyers) > g.capacity)
                throw new Error(
                  'The commitment exceeds the number of buyers in this group.',
                )
              Object.assign(data, {
                dealerName: d.name,
                product: g.title + (g.variant ? ' · ' + g.variant : ''),
                location: d.location,
                finalAmount: Math.round(total * 100) / 100,
              })
            }
            await adminMutation(task.action, data)
            onDone(task.title + ' · saved')
          } catch (e) {
            setError(
              e instanceof Error ? e.message : 'The change could not be saved.',
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className={'ad-form ' + (q ? 'ad-quote-form' : '')}>
          {task.fields?.map((f) => (
            <label key={f.name} className={f.type === 'long' ? 'ad-wide' : ''}>
              {f.label}
              {f.type === 'long' ? (
                <textarea
                  required
                  maxLength={2000}
                  rows={3}
                  value={form[f.name] || ''}
                  onChange={(e) =>
                    setForm({ ...form, [f.name]: e.target.value })
                  }
                />
              ) : f.type === 'select' ? (
                <select
                  required
                  value={form[f.name] || ''}
                  onChange={(e) =>
                    setForm({ ...form, [f.name]: e.target.value })
                  }
                >
                  <option value="">Choose {f.label.toLowerCase()}</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type || 'text'}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  required
                  maxLength={240}
                  value={form[f.name] || ''}
                  onChange={(e) =>
                    setForm({ ...form, [f.name]: e.target.value })
                  }
                />
              )}
            </label>
          ))}
        </div>
        {q && (
          <div className="ad-quote-total">
            <span>Final quoted amount</span>
            <strong>
              ₹{total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </strong>
          </div>
        )}
        {error && (
          <div className="ad-error" role="alert">
            {error}
          </div>
        )}
        <div className="ad-dialog-actions">
          <button
            type="button"
            className="ad-btn"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={'ad-btn ' + (task.danger ? 'ad-danger' : 'ad-primary')}
            disabled={busy}
          >
            {busy ? 'Saving…' : task.button || 'Confirm change'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
