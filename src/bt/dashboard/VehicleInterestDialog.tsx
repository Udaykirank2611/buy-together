import { useId, useRef, useState, type FormEvent } from 'react'
import { api } from '../data'
import type { Group } from '../data/types'
import { Busy, Dialog, Field, useNotice } from './ui'

export function VehicleInterestDialog({
  group,
  savedPhone,
  close,
}: {
  group: Group
  savedPhone: unknown
  close: () => void
}) {
  const [phone, setPhone] = useState(typeof savedPhone === 'string' ? savedPhone : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const descriptionId = useId()
  const errorId = useId()
  const notify = useNotice()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      await api.join('group', group.id, phone)
      close()
      notify('Your interest in ' + group.title + ' is confirmed.')
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not save your interest. Please try again.',
      )
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog
      title="Confirm your interest"
      close={() => {
        if (!submitting.current) close()
      }}
    >
      <form onSubmit={submit}>
        <p id={descriptionId}>
          Marketplace administrators can use this number to contact you about{' '}
          <strong>{group.title}</strong>.
        </p>
        <Field label="Phone number">
          <input
            type="tel"
            autoComplete="tel"
            autoFocus
            required
            maxLength={32}
            placeholder="e.g. +91 98765 43210"
            value={phone}
            disabled={busy}
            aria-describedby={
              error ? descriptionId + ' ' + errorId : descriptionId
            }
            onChange={(event) => {
              setPhone(event.target.value)
              setError('')
            }}
          />
        </Field>
        {error && (
          <p className="bt-error" id={errorId} role="alert">
            {error}
          </p>
        )}
        <div className="bt-row bt-wrap">
          <button type="submit" className="bt-btn bt-primary" disabled={busy}>
            <Busy busy={busy}>Confirm interest</Busy>
          </button>
          <button
            type="button"
            className="bt-btn"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  )
}
