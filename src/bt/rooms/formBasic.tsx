import { BedDouble, Building2, KeyRound, UsersRound } from 'lucide-react'
import { Field } from '../dashboard/ui'
import { bhkOptions, isRoomSeeker, typeLabels, type RoomData, type RoomType } from './model'
type Basic = RoomData['basic']
const types = {
  have_room: [Building2, 'Find a roommate for an available place.'],
  need_room: [BedDouble, 'Look for a place in a shared home.'],
  rent_together: [UsersRound, 'Find people to rent a new home together.'],
  replacement: [KeyRound, 'Find someone to take over an existing place.'],
} as const
export default function FormBasic({
  basic: b,
  chosen,
  categories,
  onPick,
  onChange,
}: {
  basic: Basic
  chosen: boolean
  categories: string[]
  onPick: (v: RoomType) => void
  onChange: (v: Basic) => void
}) {
  const seeking = isRoomSeeker(b.type)
  const patch = (value: Partial<Basic>) => onChange({ ...b, ...value })
  function select(key: 'propertyType' | 'bhk' | 'roomType', label: string, options: string[]) {
    return (
      <Field label={label}>
        <select value={b[key]} required onChange={(e) => patch({ [key]: e.target.value })}>
          <option value="" disabled>
            Select an option
          </option>
          {Array.from(new Set([...options, ...(b[key] ? [b[key]] : [])])).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </Field>
    )
  }
  function count(
    key: 'vacancies' | 'currentOccupants' | 'roommatesRequired' | 'durationMonths',
    label: string,
    min: number,
    max: number,
  ) {
    return (
      <Field label={label}>
        <input
          type="number"
          min={min}
          max={max}
          required
          step="1"
          value={Number.isFinite(b[key]) ? b[key] : ''}
          onChange={(e) => patch({ [key]: e.target.value === '' ? NaN : e.target.valueAsNumber })}
        />
      </Field>
    )
  }
  return (
    <>
      <fieldset className="room-reset-fieldset">
        <legend>What are you looking for?</legend>
        <div className="room-type-choices">
          {(Object.keys(types) as RoomType[]).map((type) => {
            const [Icon, description] = types[type]
            return (
              <button
                type="button"
                key={type}
                aria-pressed={chosen && b.type === type}
                onClick={() => onPick(type)}
              >
                <Icon size={21} />
                <span>
                  <strong>{typeLabels[type]}</strong>
                  <small>{description}</small>
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>
      {chosen && (
        <>
          <Field label="Listing title">
            <input
              required
              maxLength={140}
              value={b.title}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder={
                seeking
                  ? 'Looking for a shared flat near Gachibowli'
                  : 'Private room in a 2BHK near Gachibowli'
              }
            />
          </Field>
          <Field
            label="Detailed description"
            hint="Keep contact details and the exact residential address for private messages."
          >
            <textarea
              required
              maxLength={4000}
              rows={5}
              value={b.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </Field>
          <div className="room-form-grid">
            {select(
              'propertyType',
              seeking ? 'Preferred accommodation type' : 'Accommodation type',
              categories,
            )}
            {select('bhk', 'Property configuration', bhkOptions)}
            {select('roomType', seeking ? 'Preferred room type' : 'Room type', [
              'Private',
              'Shared',
            ])}
            {count('vacancies', seeking ? 'Places needed' : 'Available places', 1, 100)}
            {count(
              'currentOccupants',
              seeking ? 'People already in your group' : 'Current occupants',
              0,
              100,
            )}
            {count('roommatesRequired', 'Roommates required', 1, 100)}
            <Field label={seeking ? 'Intended move-in date' : 'Available from'}>
              <input
                type="date"
                required
                value={b.availableFrom}
                onChange={(e) => patch({ availableFrom: e.target.value })}
              />
            </Field>
            {count('durationMonths', 'Preferred stay (months)', 1, 120)}
          </div>
          <Field label={seeking ? 'Preferred house rules (optional)' : 'House rules (optional)'}>
            <textarea
              rows={3}
              maxLength={2000}
              value={b.houseRules}
              onChange={(e) => patch({ houseRules: e.target.value })}
            />
          </Field>
        </>
      )}
    </>
  )
}
