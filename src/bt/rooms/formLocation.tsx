import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPin } from 'lucide-react'
import { Field } from '../dashboard/ui'
import { cities, cityCoordinates, distanceKm, localities } from '../data/domain'
import { cityStates } from '../auth/validation'
import { lookupPublicArea } from '../services/geocoding'
import { approximateCoordinate, type RoomData } from './model'
const LocationMap = lazy(() => import('./formLocationMap'))
type Location = RoomData['location']

export default function FormLocation({
  location,
  onChange,
}: {
  location: Location
  onChange: (location: Location) => void
}) {
  const [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [map, setMap] = useState(false)
  const active = useRef(true),
    pointSelected = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  function detect() {
    if (!navigator.geolocation) {
      setNotice('Location is unavailable. Enter your city and locality below.')
      return
    }
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!active.current) return
        pointSelected.current = true
        const lat = approximateCoordinate(coords.latitude),
          lng = approximateCoordinate(coords.longitude)
        const [city, km] = Object.entries(cityCoordinates)
          .map(([name, [a, b]]) => [name, distanceKm(lat, lng, a, b)] as const)
          .sort((a, b) => a[1] - b[1])[0]
        setBusy(false)
        const nearby =
          city === 'Hyderabad' && km < 65
            ? [...localities].sort(
                (a, b) => distanceKm(lat, lng, a.lat, a.lng) - distanceKm(lat, lng, b.lat, b.lng),
              )[0]
            : null
        onChange({
          ...location,
          lat,
          lng,
          ...(km < 65
            ? {
                city,
                state: cityStates[city],
                locality:
                  nearby && distanceKm(lat, lng, nearby.lat, nearby.lng) < 2 ? nearby.name : '',
              }
            : {}),
        })
        setNotice('Approximate area selected. Check the locality name below.')
      },
      () => {
        if (active.current) {
          setBusy(false)
          setNotice(
            'Location could not be accessed. Enter the city and locality or choose a point on the map.',
          )
        }
      },
      { timeout: 12000, maximumAge: 60000, enableHighAccuracy: false },
    )
  }
  async function resolve() {
    if (!location.city.trim() || !location.locality.trim()) return
    setBusy(true)
    try {
      const point = await lookupPublicArea(location.city, location.locality)
      if (!active.current) return
      if (point) {
        onChange({
          ...location,
          lat: approximateCoordinate(point.lat),
          lng: approximateCoordinate(point.lng),
        })
        setNotice('Approximate locality found.')
      } else
        setNotice('Choose an approximate location on the map, or continue with your locality name.')
    } catch {
      setNotice(
        'Map lookup is unavailable. You can choose a point on the map or use your locality name.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <p>
        Only a neighbourhood-level map point is saved. Use public landmarks and keep your house
        number and street address private.
      </p>
      <div className="room-form-tools">
        <button className="bt-btn" type="button" onClick={detect} disabled={busy}>
          <LocateFixed size={16} />
          Use current location
        </button>
        <button type="button" className="bt-btn" aria-expanded={map} onClick={() => setMap(!map)}>
          <MapPin size={16} />
          {map ? 'Hide map' : 'Select on map'}
        </button>
      </div>
      {map && (
        <Suspense fallback={<p role="status">Opening map…</p>}>
          <LocationMap
            location={location}
            onPick={(lat, lng) => {
              pointSelected.current = true
              onChange({ ...location, lat, lng })
              setNotice('Approximate map point selected.')
            }}
          />
        </Suspense>
      )}
      <fieldset disabled={busy} className="room-form-grid room-reset-fieldset">
        <Field label="State">
          <input
            required
            maxLength={80}
            value={location.state}
            onChange={(e) => onChange({ ...location, state: e.target.value })}
          />
        </Field>
        <Field label="City">
          <input
            required
            maxLength={80}
            list="room-form-cities"
            value={location.city}
            onChange={(e) =>
              onChange({
                ...location,
                city: e.target.value,
                state: cityStates[e.target.value] || location.state,
                ...(pointSelected.current ? {} : { lat: null, lng: null }),
              })
            }
          />
        </Field>
        <datalist id="room-form-cities">
          {cities.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <Field label="Locality">
          <input
            required
            maxLength={120}
            list="room-form-localities"
            value={location.locality}
            onChange={(e) =>
              onChange({
                ...location,
                locality: e.target.value,
                ...(pointSelected.current ? {} : { lat: null, lng: null }),
              })
            }
          />
        </Field>
        <datalist id="room-form-localities">
          {location.city === 'Hyderabad' &&
            localities.map((p) => <option key={p.name} value={p.name} />)}
        </datalist>
        <Field label="PIN code (optional)">
          <input
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            value={location.pin}
            onChange={(e) => onChange({ ...location, pin: e.target.value })}
          />
        </Field>
        {(
          [
            ['landmark', 'Nearby public landmark'],
            ['metro', 'Nearby metro stations'],
            ['workplace', 'Nearby workplaces or colleges'],
          ] as const
        ).map(([key, label]) => (
          <Field label={label} key={key}>
            <input
              maxLength={160}
              value={location[key]}
              onChange={(e) => onChange({ ...location, [key]: e.target.value })}
            />
          </Field>
        ))}
      </fieldset>
      {location.lat === null && (
        <button
          type="button"
          className="bt-btn"
          onClick={resolve}
          disabled={busy || !location.city.trim() || !location.locality.trim()}
        >
          Find locality on map
        </button>
      )}
      {location.lat !== null && (
        <div className="room-form-tools">
          <span>An approximate map point is attached.</span>
          <button
            type="button"
            className="bt-btn"
            onClick={() => {
              pointSelected.current = false
              onChange({ ...location, lat: null, lng: null })
              setNotice('Map point removed.')
            }}
          >
            Remove map point
          </button>
        </div>
      )}
      <p role="status">{busy ? 'Finding your locality…' : notice}</p>
    </>
  )
}
