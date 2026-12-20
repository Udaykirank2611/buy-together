import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from '@/bt/router'
import { ChevronDown, Map, MapPin, Store, UsersRound } from 'lucide-react'
import { availability, cityCoordinates, distanceKm, useMarket } from '../data'
import { catalog } from './common'
const StreetMap = lazy(() => import('./StreetMap'))
export type Place = {
  name: string
  lat: number
  lng: number
  offers: number
  groups: number
  stores: Set<string>
}
export default function DiscoveryMap({
  city,
  chooseCity,
}: {
  city: string
  chooseCity: () => void
}) {
  const { offers, groups, dealers, mode } = useMarket(),
    [place, setPlace] = useState(''),
    [streets, setStreets] = useState(false)
  const places = useMemo(() => {
    const result = new globalThis.Map<string, Place>()
    for (const row of [...offers, ...groups]) {
      if (
        ('expiresAt' in row && !availability(row)) ||
        row.city !== city ||
        row.lat == null ||
        row.lng == null ||
        ['Cancelled', 'Closed'].includes(row.status)
      )
        continue
      const name = row.area || row.city,
        p = result.get(name) || {
          name,
          lat: row.lat,
          lng: row.lng,
          offers: 0,
          groups: 0,
          stores: new Set<string>(),
        }
      if ('store' in row) {
        p.offers++
        p.stores.add(row.store)
      } else p.groups++
      result.set(name, p)
    }
    return [...result.values()]
  }, [city, offers, groups])
  const p = places.find((p) => p.name === place) || places[0],
    center = cityCoordinates[city]
  const bounds = (key: 'lat' | 'lng') => {
    const v = places.map((p) => p[key])
    return [Math.min(...v), Math.max(...v)]
  }
  const [l, r] = bounds('lng'),
    [b, t] = bounds('lat')
  const x = (lng: number) => (r > l ? 12 + ((lng - l) / (r - l)) * 75 : 50),
    y = (lat: number) => (t > b ? 17 + ((t - lat) / (t - b)) * 62 : 45)
  return (
    <section className="bt-map-section">
      <div className="bt-home-wrap bt-section bt-map-grid">
        <div className="bt-map-copy">
          <p className="bt-home-kicker">
            <MapPin size={15} />
            Local discovery
          </p>
          <h2>The best savings could be just around the corner.</h2>
          <p>
            Explore shared offers, buying groups and participating stores around
            public shopping areas.
          </p>
          <button className="bt-btn outline" onClick={chooseCity}>
            <MapPin />
            {city}
            <ChevronDown />
          </button>
          {p && (
            <div className="bt-place-info">
              <h3>{p.name}</h3>
              <span>
                {p.offers} offers · {p.groups} groups · {p.stores.size} stores
              </span>
              <small>
                {center
                  ? distanceKm(...center, p.lat, p.lng).toFixed(1) +
                    ' km from the city centre. '
                  : ''}
                {dealers.filter((d) => d.location === city).length}{' '}
                participating dealers city-wide.
              </small>
              <Link
                className="bt-text-link"
                to={
                  catalog('offers', city) +
                  '&area=' +
                  encodeURIComponent(p.name)
                }
              >
                Explore this locality →
              </Link>
            </div>
          )}
        </div>
        <div className="bt-map-panel">
          <div className="bt-map-top">
            <span>
              <span className="bt-dot" />
              {mode === 'demo' ? 'Demo locations' : 'Public locations'}
            </span>
            <button onClick={() => setStreets(!streets)}>
              <Map size={14} />
              {streets ? 'Area view' : 'Street map'}
            </button>
          </div>
          {streets ? (
            <Suspense
              fallback={
                <div className="bt-map-loading">Opening street map…</div>
              }
            >
              <StreetMap city={city} places={places} select={setPlace} />
            </Suspense>
          ) : (
            <div
              className="bt-map-plot"
              aria-label={'Approximate shopping areas in ' + city}
            >
              <div className="bt-map-water" aria-hidden="true" />
              <span className="bt-map-city">{city}</span>
              {places.map((point, i) => (
                <button
                  key={point.name}
                  aria-label={'Show ' + point.name}
                  title={point.name}
                  aria-pressed={p?.name === point.name}
                  style={{ left: x(point.lng) + '%', top: y(point.lat) + '%' }}
                  onClick={() => setPlace(point.name)}
                  className={
                    'bt-map-marker ' +
                    (p?.name === point.name ? 'selected' : '')
                  }
                >
                  {i % 2 ? <UsersRound size={16} /> : <Store size={16} />}
                </button>
              ))}
              <small>Area diagram · approximate public locations</small>
            </div>
          )}
          <div className="bt-map-localities">
            {places.length ? (
              places.map((point) => (
                <button
                  key={point.name}
                  aria-pressed={p?.name === point.name}
                  onClick={() => setPlace(point.name)}
                >
                  {point.name}
                </button>
              ))
            ) : (
              <span>No public locations in this city yet.</span>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
