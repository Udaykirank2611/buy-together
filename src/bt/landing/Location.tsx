import { useState } from 'react'
import { Check, LocateFixed, MapPin } from 'lucide-react'
import { cities, cityCoordinates, distanceKm } from '../data/domain'
import { Dialog } from '../components/ui/Dialog'
export function initialCity() {
  try {
    const v = localStorage.getItem('buytogether.discovery.city')
    return v && cities.includes(v) ? v : 'Hyderabad'
  } catch {
    return 'Hyderabad'
  }
}
export function CityDialog({
  open,
  close,
  city,
  select,
}: {
  open: boolean
  close: () => void
  city: string
  select: (v: string) => void
}) {
  const [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false)
  function pick(v: string) {
    select(v)
    setStatus('')
    close()
  }
  function locate() {
    if (!navigator.geolocation) {
      setStatus('Location is unavailable in this browser. Choose a city below.')
      return
    }
    setBusy(true)
    setStatus('Finding the nearest supported city…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false)
        const [name, km] = Object.entries(cityCoordinates)
          .map(
            ([c, [a, b]]) =>
              [c, distanceKm(coords.latitude, coords.longitude, a, b)] as const,
          )
          .sort((a, b) => a[1] - b[1])[0]
        if (km <= 65) pick(name)
        else
          setStatus(
            'Your location is outside our six supported cities. Select a city to explore.',
          )
      },
      () => {
        setBusy(false)
        setStatus('Location access was unavailable. Choose a city below.')
      },
      { timeout: 10000, maximumAge: 60000 },
    )
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !v && close()}
      title="Discover near you"
      description="Choose the city where you want to find offers and buying groups."
    >
      <div className="bt-cities">
        {cities.map((c) => (
          <button key={c} aria-pressed={city === c} onClick={() => pick(c)}>
            <MapPin size={16} />
            {c}
            {city === c && <Check size={15} />}
          </button>
        ))}
      </div>
      <button className="bt-text-link" disabled={busy} onClick={locate}>
        <LocateFixed size={17} />
        Use my current location
      </button>
      <p role="status">{status}</p>
    </Dialog>
  )
}
