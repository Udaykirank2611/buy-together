import { Field } from '../dashboard/ui'
import {
  lifestyleLabels,
  lifestyleOptions,
  occupationOptions,
  roommateOptions,
  type RoomPreferences,
} from './model'

export default function FormPreferences({
  preferences: p,
  onChange,
}: {
  preferences: RoomPreferences
  onChange: (v: RoomPreferences) => void
}) {
  function requiredControl(key: string, label: string, active: boolean) {
    if (!active) return null
    return (
      <label className="room-check room-required">
        <input
          type="checkbox"
          checked={p.required.includes(key)}
          onChange={(e) =>
            onChange({
              ...p,
              required: e.target.checked
                ? [...p.required, key]
                : p.required.filter((k) => k !== key),
            })
          }
        />
        Require this preference<span className="sr-only"> for {label}</span>
      </label>
    )
  }
  function select(
    key: 'roommate' | 'occupation' | keyof typeof lifestyleLabels,
    label: string,
    options: readonly string[],
  ) {
    const any = key === 'roommate' || key === 'occupation' ? 'Any' : ''
    return (
      <div key={key}>
        <Field label={label}>
          <select
            value={p[key]}
            onChange={(e) => {
              const next = e.target.value
              onChange({
                ...p,
                [key]: next,
                required: next === any ? p.required.filter((v) => v !== key) : p.required,
              })
            }}
          >
            <option value={any}>Any / No preference</option>
            {options
              .filter((v) => v !== 'Any')
              .map((value) => (
                <option key={value}>{value}</option>
              ))}
          </select>
        </Field>
        {requiredControl(key, label, p[key] !== any)}
      </div>
    )
  }
  function setAge(key: 'minAge' | 'maxAge', value: string) {
    const next = { ...p, [key]: value ? Number(value) : null }
    if (next.minAge === null && next.maxAge === null)
      next.required = p.required.filter((k) => k !== 'age')
    onChange(next)
  }
  return (
    <>
      <p>
        Set the preferences you want to share publicly. Each selection is flexible unless you mark
        it as required.
      </p>
      <label className="room-check room-consent">
        <input
          type="checkbox"
          checked={p.sharedAccommodation}
          onChange={(e) =>
            onChange(
              e.target.checked
                ? { ...p, sharedAccommodation: true }
                : {
                    ...p,
                    sharedAccommodation: false,
                    roommate: 'Any',
                    minAge: null,
                    maxAge: null,
                    required: p.required.filter((k) => k !== 'roommate' && k !== 'age'),
                  },
            )
          }
        />
        This requirement is for shared living space. I want to specify optional roommate gender or
        adult age preferences.
      </label>
      <div className="room-form-grid">
        {p.sharedAccommodation && (
          <>
            {select('roommate', 'Preferred roommate', roommateOptions)}
            <div>
              <span className="room-field-label">Preferred adult age range</span>
              <div className="room-age">
                <Field label="Minimum age">
                  <input
                    type="number"
                    min="18"
                    max="120"
                    value={p.minAge ?? ''}
                    onChange={(e) => setAge('minAge', e.target.value)}
                  />
                </Field>
                <Field label="Maximum age">
                  <input
                    type="number"
                    min="18"
                    max="120"
                    value={p.maxAge ?? ''}
                    onChange={(e) => setAge('maxAge', e.target.value)}
                  />
                </Field>
              </div>
              {requiredControl('age', 'age', p.minAge !== null || p.maxAge !== null)}
            </div>
          </>
        )}
        {select('occupation', 'Preferred occupation', occupationOptions)}
        {(Object.keys(lifestyleLabels) as (keyof typeof lifestyleLabels)[]).map((key) =>
          select(key, lifestyleLabels[key], lifestyleOptions[key]),
        )}
      </div>
    </>
  )
}
