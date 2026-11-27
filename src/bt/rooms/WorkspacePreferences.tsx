import { useState, type FormEvent } from 'react'
import { Field } from '../dashboard/ui'
import { lifestyleLabels, lifestyleOptions, occupationOptions, roommateOptions } from './model'

export default function WorkspacePreferences({
  initial,
  save,
  busy,
}: {
  initial: Record<string, unknown>
  save: (p: Record<string, unknown>) => Promise<boolean>
  busy: boolean
}) {
  const [values, setValues] = useState(initial)
  const field = (key: string) => (typeof values[key] === 'string' ? (values[key] as string) : '')
  const patch = (key: string, value: unknown) => setValues((v) => ({ ...v, [key]: value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    const prefs = {
      ...values,
      city: field('city').trim(),
      localities: field('localities')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .join(', '),
      share: values.share === true,
      alerts: values.alerts === true,
    }
    await save(prefs)
  }
  function select(key: string, label: string, options: readonly string[]) {
    return (
      <Field key={key} label={label}>
        <select value={field(key)} onChange={(e) => patch(key, e.target.value)}>
          <option value="">No preference</option>
          {options
            .filter((v) => v !== 'Any')
            .map((v) => (
              <option key={v}>{v}</option>
            ))}
        </select>
      </Field>
    )
  }
  return (
    <form className="rw-profile" onSubmit={submit}>
      <p>Choose what to use for room recommendations. All fields are optional.</p>
      <fieldset className="room-reset-fieldset room-form-grid" disabled={busy}>
        <Field label="Preferred city">
          <input
            value={field('city')}
            maxLength={80}
            onChange={(e) => patch('city', e.target.value)}
          />
        </Field>
        <Field label="Preferred localities" hint="Separate localities with commas.">
          <input
            maxLength={500}
            value={field('localities')}
            onChange={(e) => patch('localities', e.target.value)}
          />
        </Field>
        <Field label="Monthly accommodation budget (₹)">
          <input
            type="number"
            min="0"
            step=".01"
            max="1000000000"
            defaultValue={
              typeof values.budgetPaise === 'number' && values.budgetPaise > 0
                ? values.budgetPaise / 100
                : ''
            }
            onChange={(e) => patch('budgetPaise', Math.round((e.target.valueAsNumber || 0) * 100))}
          />
        </Field>
        <Field label="Preferred move-in date">
          <input
            type="date"
            value={field('moveIn')}
            onChange={(e) => patch('moveIn', e.target.value)}
          />
        </Field>
        <Field label="Preferred stay (months)">
          <input
            type="number"
            min="1"
            max="120"
            value={String(values.duration ?? '')}
            onChange={(e) => patch('duration', e.target.value ? e.target.valueAsNumber : null)}
          />
        </Field>
        {select('roomType', 'Preferred room type', ['Private', 'Shared'])}
        {select('occupation', 'Your occupation', occupationOptions)}
        {select('roommate', 'Roommate preference for shared accommodation', roommateOptions)}
        {(Object.keys(lifestyleOptions) as (keyof typeof lifestyleOptions)[]).map((k) =>
          select(k, lifestyleLabels[k], lifestyleOptions[k]),
        )}
      </fieldset>
      <label className="room-check">
        <input
          type="checkbox"
          checked={values.share === true}
          onChange={(e) => patch('share', e.target.checked)}
        />
        Share my accommodation preferences with posters when I send an interest request.
      </label>
      <label className="room-check">
        <input
          type="checkbox"
          checked={values.alerts === true}
          onChange={(e) => patch('alerts', e.target.checked)}
        />
        Notify me about matching room listings.
      </label>
      <button className="bt-btn bt-primary" disabled={busy}>
        Save roommate preferences
      </button>
    </form>
  )
}
